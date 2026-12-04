--!strict
-- Angeln auf dem Client: Auswerfen-Knopf, Schwimmer mit Schnur, Schnurspannungs-Anzeige und Ergebnis.
--
-- Bedienung: Maustaste, Leertaste, Gamepad (R2/A) oder Touch halten = Spannung steigt,
-- loslassen = Spannung sinkt. Auf Touch-Geräten gibt es zusätzlich den großen HALTEN-Knopf.
--
-- Der Client meldet dem Server nur "Start", "Hold", "Release" und "Cancel". Die lokale Simulation
-- sorgt nur für eine flüssige Anzeige; Fang oder Fehlschlag entscheidet der Server.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local Format = require(Shared.Logic.Format)
local TensionMinigame = require(Shared.Logic.TensionMinigame)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)
local ZoneConfig = require(Shared.Config.ZoneConfig)
local FishingConfig = require(Shared.Config.FishingConfig)
local WorldLayout = require(Shared.Config.WorldLayout)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)
local State = require(script.Parent.State)
local Notifications = require(script.Parent.Notifications)
local Spots = require(script.Parent.Spots)
local TravelMenu = require(script.Parent.TravelMenu)

type Phase = "Idle" | "Casting" | "Waiting" | "Reeling"

local player = Players.LocalPlayer

local CAST_DISTANCE = 14 -- Studs vom Angelplatz bis zum Schwimmer
local FLIGHT_TIME = 0.6
local METER_WIDTH = 600
local SAFETY_TIMEOUT = 8 -- Sekunden Puffer, falls eine Server-Antwort verloren geht

local Fishing = {}

local phase: Phase = "Idle"
local phaseStartedAt = 0
local attemptId: number? = nil
local params: Types.MinigameParams? = nil
local sim: TensionMinigame.State? = nil
local sentHolding = false
local holdInputs: { [any]: boolean } = {}
local earlyEvent: Types.FishingEventPayload? = nil
local controls: any = nil
local connectedTools: { [Tool]: boolean } = setmetatable({}, { __mode = "k" }) :: any
local bannerToken = 0

-- UI
local castButton: TextButton? = nil
local statusFrame: Frame? = nil
local statusLabel: TextLabel? = nil
local meter: Frame? = nil
local greenZone: Frame? = nil
local needle: Frame? = nil
local progressFill: Frame? = nil
local timeLabel: TextLabel? = nil
local hintLabel: TextLabel? = nil
local holdButton: TextButton? = nil
local banner: Frame? = nil
local bannerTitle: TextLabel? = nil
local bannerBody: TextLabel? = nil
local bannerPrimary: TextButton? = nil
local bannerPrimaryAction: (() -> ())? = nil

-- Schwimmer und Schnur (nur lokal sichtbar)
local bobber: Part? = nil
local line: Beam? = nil
local bobberStart = Vector3.zero
local bobberTarget = Vector3.zero
local castStartedAt = 0

---------------------------------------------------------------------------------------------------
-- Hilfsfunktionen

local function rootPart(): BasePart?
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if root and root:IsA("BasePart") then
		return root
	end
	return nil
end

local function currentSpot(): Spots.SpotView?
	local root = rootPart()
	return if root then Spots.at(root.Position) else nil
end

local function isTouchOnly(): boolean
	return UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
end

local function setControlsEnabled(enabled: boolean)
	if controls == nil then
		local playerScripts = player:FindFirstChild("PlayerScripts")
		local module = playerScripts and playerScripts:FindFirstChild("PlayerModule")
		if module and module:IsA("ModuleScript") then
			pcall(function()
				local playerModule = (require :: any)(module)
				controls = playerModule:GetControls()
			end)
		end
	end
	local current = controls
	if current then
		pcall(function()
			if enabled then
				current:Enable()
			else
				current:Disable()
			end
		end)
	end
end

local function send(action: Types.FishingAction)
	local id = attemptId
	if id then
		Net.event("FishingInput"):FireServer(id, action)
	end
end

local function isHolding(): boolean
	return next(holdInputs) ~= nil
end

---------------------------------------------------------------------------------------------------
-- Schwimmer und Schnur

local function rodTip(): Attachment?
	local character = player.Character
	local tool = character and character:FindFirstChildOfClass("Tool")
	local handle = tool and tool:FindFirstChild("Handle")
	if handle == nil or not handle:IsA("BasePart") then
		return nil
	end
	local tip = handle:FindFirstChild("RodTip")
	if tip and tip:IsA("Attachment") then
		return tip
	end
	-- Eigene Angel ohne "RodTip": Hilfspunkt am vorderen Ende des Handles anlegen (nur lokal)
	local created = Instance.new("Attachment")
	created.Name = "RodTip"
	created.Position = Vector3.new(0, 0, -handle.Size.Z / 2)
	created.Parent = handle
	return created
end

local function stopBobber()
	local part = bobber
	bobber = nil
	line = nil
	if part then
		part:Destroy()
	end
end

local function startBobber(spot: Spots.SpotView)
	stopBobber()
	local root = rootPart()
	local tip = rodTip()
	local start = if tip then tip.WorldPosition elseif root then root.Position else spot.position
	local target = spot.position + spot.castDirection * CAST_DISTANCE
	bobberStart = start
	bobberTarget = Vector3.new(target.X, WorldLayout.waterLevel + 0.2, target.Z)
	castStartedAt = os.clock()

	local part = Instance.new("Part")
	part.Name = "LocalBobber"
	part.Shape = Enum.PartType.Ball
	part.Size = Vector3.new(0.9, 0.9, 0.9)
	part.Color = Color3.fromRGB(235, 60, 60)
	part.Material = Enum.Material.SmoothPlastic
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.CFrame = CFrame.new(start)
	local attachment = Instance.new("Attachment")
	attachment.Parent = part
	local beam = Instance.new("Beam")
	beam.Attachment0 = tip
	beam.Attachment1 = attachment
	beam.Width0 = 0.06
	beam.Width1 = 0.06
	beam.FaceCamera = true
	beam.Segments = 12
	beam.LightInfluence = 0
	beam.Color = ColorSequence.new(Color3.fromRGB(245, 245, 245))
	beam.Transparency = NumberSequence.new(0.1)
	beam.Parent = part
	part.Parent = Workspace
	bobber = part
	line = beam
end

local function splash(position: Vector3)
	local ring = Instance.new("Part")
	ring.Name = "LocalSplash"
	ring.Shape = Enum.PartType.Cylinder
	ring.Size = Vector3.new(0.2, 1, 1)
	ring.CFrame = CFrame.new(position) * CFrame.Angles(0, 0, math.rad(90))
	ring.Color = Color3.fromRGB(220, 250, 255)
	ring.Material = Enum.Material.Neon
	ring.Transparency = 0.3
	ring.Anchored = true
	ring.CanCollide = false
	ring.CanQuery = false
	ring.CanTouch = false
	ring.CastShadow = false
	ring.Parent = Workspace
	local info = TweenInfo.new(0.6, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	TweenService:Create(ring, info, { Size = Vector3.new(0.2, 6, 6), Transparency = 1 }):Play()
	task.delay(0.65, function()
		ring:Destroy()
	end)
end

local function updateBobber()
	local part = bobber
	if part == nil then
		return
	end
	local beam = line
	if beam and beam.Attachment0 == nil then
		beam.Attachment0 = rodTip()
	end
	local t = os.clock() - castStartedAt
	local position: Vector3
	if t < FLIGHT_TIME then
		local alpha = t / FLIGHT_TIME
		position = bobberStart:Lerp(bobberTarget, alpha) + Vector3.new(0, math.sin(alpha * math.pi) * 6, 0)
	elseif phase == "Reeling" then
		local state = sim
		local tension = if state then state.tension else 0
		local shake = 0.15 + tension * 0.6
		position = bobberTarget
			+ Vector3.new(
				math.noise(t * 6, 1.3) * shake,
				-0.3 - tension * 0.3 + math.sin(t * 18) * 0.06,
				math.noise(t * 6, 7.1) * shake
			)
	else
		position = bobberTarget + Vector3.new(0, math.sin(t * 3) * 0.12, 0)
	end
	part.CFrame = CFrame.new(position)
	if beam then
		-- Lockere Schnur beim Warten, straffe Schnur beim Einholen
		beam.CurveSize0 = if phase == "Reeling" then 0 else -1.5
	end
end

local function faceWater(spot: Spots.SpotView)
	local root = rootPart()
	if root == nil then
		return
	end
	local direction = Vector3.new(spot.castDirection.X, 0, spot.castDirection.Z)
	if direction.Magnitude > 0.01 then
		root.CFrame = CFrame.lookAt(root.Position, root.Position + direction)
	end
end

---------------------------------------------------------------------------------------------------
-- Anzeige

local function setVisible(object: GuiObject?, visible: boolean)
	if object then
		object.Visible = visible
	end
end

local function setStatus(text: string?)
	local frame = statusFrame
	local label = statusLabel
	if frame == nil or label == nil then
		return
	end
	frame.Visible = text ~= nil
	if text then
		label.Text = text
	end
end

local function setPhase(newPhase: Phase)
	phase = newPhase
	phaseStartedAt = os.clock()
	setVisible(castButton, false)
	setVisible(meter, newPhase == "Reeling")
	setVisible(holdButton, newPhase == "Reeling")
	if newPhase == "Casting" then
		setStatus("Wirft aus …")
	elseif newPhase == "Waiting" then
		setStatus("Warte auf einen Biss …")
	else
		setStatus(nil)
	end
	setControlsEnabled(newPhase ~= "Reeling")
end

local function layoutGreenZone(p: Types.MinigameParams)
	local zone = greenZone
	if zone then
		zone.Position = UDim2.fromScale(p.greenMin, 0)
		zone.Size = UDim2.fromScale(p.greenMax - p.greenMin, 1)
	end
end

local function updateMeter(state: TensionMinigame.State, p: Types.MinigameParams)
	local marker = needle
	if marker then
		marker.Position = UDim2.fromScale(math.clamp(state.tension, 0, 1), 0.5)
		local inGreen = TensionMinigame.isGreen(state, p)
		marker.BackgroundColor3 = if inGreen
			then Theme.colors.green
			elseif state.tension >= 0.85 then Theme.colors.red
			else Theme.colors.text
	end
	local fill = progressFill
	if fill then
		fill.Size = UDim2.fromScale(math.clamp(TensionMinigame.progress(state, p), 0, 1), 1)
	end
	local timer = timeLabel
	if timer then
		local remaining = math.max(0, p.timeLimit - state.elapsed)
		timer.Text = `⏱ {math.ceil(remaining)} s`
		timer.TextColor3 = if remaining <= 3 then Theme.colors.red else Theme.colors.text
	end
	local hint = hintLabel
	if hint then
		if state.outcome ~= "Running" then
			hint.Text = "…"
		elseif state.tension >= 0.85 then
			hint.Text = "Vorsicht – die Schnur reißt gleich! Loslassen!"
		elseif TensionMinigame.isGreen(state, p) then
			hint.Text = "Perfekt – halte die Spannung im grünen Bereich!"
		elseif isTouchOnly() then
			hint.Text = "HALTEN drücken = Spannung hoch · loslassen = Spannung runter"
		else
			hint.Text = "Maustaste oder Leertaste halten = Spannung hoch · loslassen = runter"
		end
	end
end

local OUTCOME_TITLES: { [Types.FishingOutcome]: string } = {
	Caught = "🎉 Gefangen!",
	Snapped = "💥 Schnur gerissen",
	Escaped = "🐟 Entwischt",
	NoReaction = "⌛ Zu langsam",
	Cancelled = "Abgebrochen",
}

local function hideBanner()
	setVisible(banner, false)
end

local function showBanner(payload: Types.FishingEventPayload)
	local frame = banner
	local title = bannerTitle
	local body = bannerBody
	local primary = bannerPrimary
	if frame == nil or title == nil or body == nil or primary == nil then
		return
	end
	local outcome: Types.FishingOutcome = payload.outcome or "Cancelled"
	local success = payload.success == true
	title.Text = OUTCOME_TITLES[outcome] or "Angeln"
	title.TextColor3 = if success then Theme.colors.gold else Theme.colors.text

	local petId = payload.petId
	local def = if petId then PetConfig[petId] else nil
	if success and def then
		local rarity = RarityConfig[def.rarity]
		local lines = {
			`<font size="34" color="#{rarity.color:ToHex()}"><b>{def.icon} {def.displayName}</b></font>`,
			`{rarity.displayName} · verdient {Format.coins(def.coinsPerInterval)} alle 10 s`,
		}
		local chance = payload.chance
		if typeof(chance) == "number" then
			table.insert(lines, `Fangchance hier: {Format.percent(chance)}`)
		end
		local slot = payload.slot
		if typeof(slot) == "number" then
			table.insert(lines, `Steht jetzt auf Platz {slot} deiner Heimatinsel.`)
		else
			table.insert(lines, "Alle Plätze sind belegt – das Pet liegt im Inventar (🐾 Pets).")
		end
		body.Text = table.concat(lines, "\n")
		primary.Text = "🏠 Zur Heimatinsel"
		bannerPrimaryAction = function()
			TravelMenu.travel("Home")
		end
	else
		body.Text = payload.message or "Versuch es noch einmal."
		primary.Text = "🎣 Nochmal"
		bannerPrimaryAction = function()
			Fishing.cast()
		end
		-- "Nochmal" nur anbieten, wenn man noch am Angelplatz steht
		primary.Visible = currentSpot() ~= nil
	end
	if success then
		primary.Visible = true
	end

	frame.Visible = true
	Kit.pop(frame)
	bannerToken += 1
	local token = bannerToken
	task.delay(if success then 8 else 4, function()
		if bannerToken == token then
			hideBanner()
		end
	end)
end

---------------------------------------------------------------------------------------------------
-- Ablauf

local function resetAttempt()
	attemptId = nil
	params = nil
	sim = nil
	sentHolding = false
	earlyEvent = nil
	stopBobber()
	setPhase("Idle")
end

local function finishAttempt(payload: Types.FishingEventPayload)
	resetAttempt()
	if payload.outcome == "Cancelled" then
		-- Abbruch (selbst, durch Weglaufen oder Reisen): nur ein kurzer Hinweis
		Notifications.show(payload.message or "Angeln abgebrochen.", "Info")
	else
		showBanner(payload)
	end
end

local handleEvent: (payload: Types.FishingEventPayload) -> ()

local function onBite(payload: Types.FishingEventPayload)
	if phase ~= "Waiting" then
		return
	end
	local p = payload.params
	if p == nil or not TensionMinigame.isValid(p) then
		return
	end
	params = p
	local state = TensionMinigame.new(p)
	sim = state
	layoutGreenZone(p)
	setPhase("Reeling")
	send("Start")
	local holding = isHolding()
	TensionMinigame.setHolding(state, holding)
	sentHolding = holding
	if holding then
		send("Hold")
	end
	local part = bobber
	if part then
		splash(part.Position)
	end
	local meterFrame = meter
	if meterFrame then
		Kit.pop(meterFrame)
	end
end

handleEvent = function(payload: Types.FishingEventPayload)
	if payload.attemptId ~= attemptId then
		if phase == "Casting" then
			-- Kam vor der Antwort auf RequestCast an: merken und gleich verarbeiten
			earlyEvent = payload
		end
		return
	end
	if payload.kind == "Bite" then
		onBite(payload)
	elseif payload.kind == "Result" then
		finishAttempt(payload)
	end
end

local function readPayload(value: unknown): Types.FishingEventPayload?
	if typeof(value) ~= "table" then
		return nil
	end
	local payload = value :: any
	if (payload.kind ~= "Bite" and payload.kind ~= "Result") or typeof(payload.attemptId) ~= "number" then
		return nil
	end
	return payload :: Types.FishingEventPayload
end

function Fishing.cast()
	if phase ~= "Idle" then
		return
	end
	if not State.isLoaded() then
		Notifications.show("Dein Spielstand lädt noch …", "Info")
		return
	end
	local spot = currentSpot()
	if spot == nil then
		Notifications.show("Geh zu einem Angelplatz (🎣), um die Angel auszuwerfen.", "Info")
		return
	end
	hideBanner()
	setPhase("Casting")
	task.spawn(function()
		local ok, result = pcall(function(): unknown
			return Net.func("RequestCast"):InvokeServer()
		end)
		if (phase :: Phase) ~= "Casting" then
			return
		end
		if not ok or typeof(result) ~= "table" then
			resetAttempt()
			Notifications.show("Auswerfen hat nicht geklappt. Versuch es noch einmal.", "Error")
			return
		end
		local response = result :: Types.CastResult
		local id = response.attemptId
		if not response.ok or typeof(id) ~= "number" then
			resetAttempt()
			Notifications.show(response.reason or "Hier kannst du gerade nicht angeln.", "Warning")
			return
		end
		attemptId = id
		setPhase("Waiting")
		faceWater(spot)
		startBobber(spot)
		local early = earlyEvent
		earlyEvent = nil
		if early then
			handleEvent(early)
		end
	end)
end

function Fishing.cancel()
	if phase == "Waiting" or phase == "Reeling" then
		send("Cancel")
	end
end

---------------------------------------------------------------------------------------------------
-- Eingabe (Halten / Loslassen)

local function updateHolding()
	if phase ~= "Reeling" then
		return
	end
	local state = sim
	local holding = isHolding()
	if state and state.outcome == "Running" and holding ~= sentHolding then
		sentHolding = holding
		TensionMinigame.setHolding(state, holding)
		send(if holding then "Hold" else "Release")
	end
	local button = holdButton
	if button then
		button.BackgroundColor3 = if holding then Theme.colors.green else Theme.colors.accent
	end
end

local function press(key: any)
	holdInputs[key] = true
	updateHolding()
end

local function release(key: any)
	if holdInputs[key] then
		holdInputs[key] = nil
		updateHolding()
	end
end

local HOLD_KEYS: { [Enum.KeyCode]: boolean } = {
	[Enum.KeyCode.Space] = true,
	[Enum.KeyCode.ButtonR2] = true,
	[Enum.KeyCode.ButtonA] = true,
}

local function onInputBegan(input: InputObject, gameProcessed: boolean)
	if
		input.UserInputType == Enum.UserInputType.Keyboard
		and input.KeyCode == Enum.KeyCode.F
		and not gameProcessed
	then
		if phase == "Idle" then
			Fishing.cast()
		end
		return
	end
	if gameProcessed then
		return
	end
	if input.UserInputType == Enum.UserInputType.MouseButton1 then
		press("Mouse")
	elseif input.UserInputType == Enum.UserInputType.Touch then
		press(input)
	elseif HOLD_KEYS[input.KeyCode] then
		press(input.KeyCode)
	end
end

local function onInputEnded(input: InputObject)
	if input.UserInputType == Enum.UserInputType.MouseButton1 then
		release("Mouse")
	elseif input.UserInputType == Enum.UserInputType.Touch then
		release(input)
	elseif HOLD_KEYS[input.KeyCode] then
		release(input.KeyCode)
	end
end

local function watchTool(tool: Instance)
	if not tool:IsA("Tool") or tool:GetAttribute("ToolId") == nil or connectedTools[tool] then
		return
	end
	connectedTools[tool] = true
	tool.Activated:Connect(function()
		if phase == "Idle" and currentSpot() ~= nil then
			Fishing.cast()
		end
	end)
end

local function watchCharacter(character: Model)
	for _, child in character:GetChildren() do
		watchTool(child)
	end
	character.ChildAdded:Connect(watchTool)
end

---------------------------------------------------------------------------------------------------
-- Aufbau der UI

local function buildUI()
	local gui = Screen.create("Fishing", 15)

	local cast = Kit.button(gui, "Cast", "🎣 Auswerfen", UDim2.fromOffset(300, 84), Theme.colors.accent, 30)
	cast.RichText = true
	cast.AnchorPoint = Vector2.new(0.5, 1)
	cast.Position = UDim2.new(0.5, 0, 1, -150)
	cast.Visible = false
	cast.Activated:Connect(Fishing.cast)
	castButton = cast

	local status = Kit.frame(
		gui,
		"Status",
		UDim2.fromOffset(520, 64),
		UDim2.new(0.5, 0, 1, -150),
		Theme.colors.dark,
		0.15
	)
	status.AnchorPoint = Vector2.new(0.5, 1)
	status.Visible = false
	Kit.corner(status, 16)
	statusLabel = Kit.text(status, "Text", "", UDim2.new(1, -150, 1, 0), 26, {
		position = UDim2.fromOffset(20, 0),
		font = Theme.headingFont,
	})
	local cancel = Kit.button(status, "Cancel", "Abbrechen", UDim2.fromOffset(124, 44), Theme.colors.red, 20)
	cancel.AnchorPoint = Vector2.new(1, 0.5)
	cancel.Position = UDim2.new(1, -10, 0.5, 0)
	cancel.Activated:Connect(Fishing.cancel)
	statusFrame = status

	-- Schnurspannungs-Anzeige
	local meterFrame = Kit.frame(
		gui,
		"Meter",
		UDim2.fromOffset(METER_WIDTH + 40, 178),
		UDim2.new(0.5, 0, 1, -120),
		Theme.colors.dark,
		0.15
	)
	meterFrame.AnchorPoint = Vector2.new(0.5, 1)
	meterFrame.Visible = false
	Kit.corner(meterFrame, 18)
	Kit.stroke(meterFrame, Theme.colors.accent, 3)
	Kit.text(meterFrame, "Title", "Es beißt! Schnurspannung halten", UDim2.new(1, -150, 0, 34), 26, {
		position = UDim2.fromOffset(20, 8),
		font = Theme.headingFont,
		color = Theme.colors.gold,
	})
	timeLabel = Kit.text(meterFrame, "Time", "", UDim2.fromOffset(110, 34), 24, {
		position = UDim2.new(1, -130, 0, 8),
		font = Theme.headingFont,
		alignX = Enum.TextXAlignment.Right,
	})

	local bar = Kit.frame(
		meterFrame,
		"Bar",
		UDim2.fromOffset(METER_WIDTH, 40),
		UDim2.fromOffset(20, 50),
		Theme.colors.panelLight
	)
	Kit.corner(bar, 10)
	local zone =
		Kit.frame(bar, "Green", UDim2.fromScale(0.3, 1), UDim2.fromScale(0.45, 0), Theme.colors.green, 0.15)
	Kit.corner(zone, 8)
	greenZone = zone
	local danger =
		Kit.frame(bar, "Danger", UDim2.fromScale(0.12, 1), UDim2.fromScale(0.88, 0), Theme.colors.red, 0.45)
	Kit.corner(danger, 8)
	local marker =
		Kit.frame(bar, "Needle", UDim2.new(0, 8, 1, 14), UDim2.fromScale(0, 0.5), Theme.colors.text)
	marker.AnchorPoint = Vector2.new(0.5, 0.5)
	marker.ZIndex = 3
	Kit.corner(marker, 4)
	Kit.stroke(marker, Color3.new(0, 0, 0), 2, 0.3)
	needle = marker
	Kit.text(bar, "Loose", "locker", UDim2.fromOffset(80, 40), 15, {
		position = UDim2.fromOffset(8, 0),
		color = Theme.colors.muted,
		font = Theme.boldFont,
	})

	Kit.text(meterFrame, "ProgressLabel", "Fang-Fortschritt", UDim2.fromOffset(200, 20), 16, {
		position = UDim2.fromOffset(20, 98),
		color = Theme.colors.muted,
		font = Theme.boldFont,
	})
	local progress = Kit.frame(
		meterFrame,
		"Progress",
		UDim2.fromOffset(METER_WIDTH, 14),
		UDim2.fromOffset(20, 120),
		Theme.colors.panelLight
	)
	Kit.corner(progress, 7)
	local fill = Kit.frame(progress, "Fill", UDim2.fromScale(0, 1), nil, Theme.colors.gold)
	Kit.corner(fill, 7)
	progressFill = fill
	hintLabel = Kit.text(meterFrame, "Hint", "", UDim2.fromOffset(METER_WIDTH, 26), 18, {
		position = UDim2.fromOffset(20, 140),
		font = Theme.boldFont,
	})
	meter = meterFrame

	-- Großer HALTEN-Knopf (vor allem für Touch)
	local hold = Kit.button(gui, "Hold", "HALTEN", UDim2.fromOffset(180, 180), Theme.colors.accent, 34)
	hold.AnchorPoint = Vector2.new(1, 1)
	hold.Position = UDim2.new(1, -36, 1, -36)
	hold.Visible = false
	Kit.corner(hold, 90)
	hold.InputBegan:Connect(function(input: InputObject)
		if input.UserInputType == Enum.UserInputType.Touch then
			press(input)
		elseif input.UserInputType == Enum.UserInputType.MouseButton1 then
			press("Mouse")
		end
	end)
	holdButton = hold

	-- Ergebnis-Banner
	local resultFrame = Kit.frame(
		gui,
		"Result",
		UDim2.fromOffset(560, 0),
		UDim2.fromScale(0.5, 0.2),
		Theme.colors.panel,
		0.05
	)
	resultFrame.AnchorPoint = Vector2.new(0.5, 0)
	resultFrame.AutomaticSize = Enum.AutomaticSize.Y
	resultFrame.Visible = false
	Kit.corner(resultFrame, 18)
	Kit.stroke(resultFrame, Theme.colors.gold, 3)
	Kit.padding(resultFrame, 16)
	Kit.list(resultFrame, Enum.FillDirection.Vertical, 8, Enum.HorizontalAlignment.Center)
	local title = Kit.text(resultFrame, "Title", "", UDim2.new(1, 0, 0, 44), 38, {
		font = Theme.headingFont,
		alignX = Enum.TextXAlignment.Center,
	})
	title.LayoutOrder = 1
	local body = Kit.text(resultFrame, "Body", "", UDim2.fromScale(1, 0), 22, {
		wrap = true,
		rich = true,
		alignX = Enum.TextXAlignment.Center,
		font = Theme.boldFont,
	})
	body.AutomaticSize = Enum.AutomaticSize.Y
	body.LayoutOrder = 2
	local buttons = Kit.group(resultFrame, "Buttons", UDim2.new(1, 0, 0, 56))
	buttons.LayoutOrder = 3
	Kit.list(buttons, Enum.FillDirection.Horizontal, 12, Enum.HorizontalAlignment.Center)
	local primary = Kit.button(buttons, "Primary", "", UDim2.fromOffset(250, 56), Theme.colors.accent, 24)
	primary.LayoutOrder = 1
	primary.Activated:Connect(function()
		hideBanner()
		local action = bannerPrimaryAction
		if action then
			action()
		end
	end)
	local close = Kit.button(buttons, "Close", "OK", UDim2.fromOffset(120, 56), Theme.colors.panelLight, 24)
	close.LayoutOrder = 2
	close.Activated:Connect(hideBanner)
	banner = resultFrame
	bannerTitle = title
	bannerBody = body
	bannerPrimary = primary
end

---------------------------------------------------------------------------------------------------

function Fishing.init()
	buildUI()

	Net.event("FishingEvent").OnClientEvent:Connect(function(value: unknown)
		local payload = readPayload(value)
		if payload then
			handleEvent(payload)
		end
	end)

	UserInputService.InputBegan:Connect(onInputBegan)
	UserInputService.InputEnded:Connect(onInputEnded)
	UserInputService.WindowFocusReleased:Connect(function()
		table.clear(holdInputs)
		updateHolding()
	end)

	player.CharacterAdded:Connect(watchCharacter)
	local character = player.Character
	if character then
		watchCharacter(character)
	end
end

function Fishing.start()
	local sinceCheck = 0
	RunService.RenderStepped:Connect(function(dt: number)
		if phase == "Reeling" then
			local state = sim
			local p = params
			if state and p then
				if state.outcome == "Running" then
					TensionMinigame.step(state, p, dt)
				end
				updateMeter(state, p)
			end
		end
		updateBobber()

		sinceCheck += dt
		if sinceCheck < 0.15 then
			return
		end
		sinceCheck = 0

		-- Auswerfen-Knopf nur am Angelplatz zeigen
		local button = castButton
		if button then
			local spot = if phase == "Idle" and State.isLoaded() then currentSpot() else nil
			button.Visible = spot ~= nil
			if spot then
				local zone = ZoneConfig[spot.zoneId]
				local zoneName = if zone then zone.displayName else "Angelplatz"
				local key = if isTouchOnly() then "" else " [F]"
				button.Text = `🎣 Auswerfen{key}\n<font size="18">{zoneName}</font>`
			end
		end

		-- Sicherheitsnetz, falls eine Antwort des Servers verloren geht
		local elapsed = os.clock() - phaseStartedAt
		local limit = if phase == "Waiting"
			then FishingConfig.biteDelayMax + FishingConfig.startGraceSeconds + SAFETY_TIMEOUT
			elseif phase == "Reeling" then (if params then params.timeLimit else 12) + SAFETY_TIMEOUT
			elseif phase == "Casting" then 15
			else math.huge
		if elapsed > limit then
			resetAttempt()
			Notifications.show("Der Fangversuch wurde beendet.", "Warning")
		end
	end)
end

return Fishing
