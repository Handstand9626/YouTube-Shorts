--!strict
-- Bewegt die Pets auf den Heimatinseln – nur Darstellung, jeder Client für sich.
-- Der Server stellt die Modelle verankert in die Mitte ihres Platzes (Tag "Pet", Attribute
-- SlotCenter, SlotRadius, PetKind). Hier laufen, gleiten oder wippen sie innerhalb ihres Platzes.
-- Dazu: Namensschild über jedem Pet und "+N"-Anzeige bei jeder Auszahlung der eigenen Pets.

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local Format = require(Shared.Logic.Format)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)
local EconomyConfig = require(Shared.Config.EconomyConfig)

local Theme = require(script.Parent.Parent.UI.Theme)

local TAG = "Pet"
local ANIMATE_DISTANCE = 320 -- weiter entfernte Pets werden nicht bewegt
local TWO_PI = math.pi * 2

type PetState = {
	model: Model,
	center: Vector3,
	radius: number,
	def: Types.PetDef?,
	position: Vector3,
	heading: number,
	target: Vector3,
	waitUntil: number,
	phase: number,
	adornee: BasePart?,
	labelHeight: number,
	slot: number?,
	ownerUserId: number?,
}

local player = Players.LocalPlayer
local random = Random.new()
local pets: { [Model]: PetState } = {}

local PetAnimator = {}

local function pickTarget(state: PetState)
	local angle = random:NextNumber(0, TWO_PI)
	local distance = math.sqrt(random:NextNumber()) * state.radius * 0.75
	state.target = state.center + Vector3.new(math.cos(angle) * distance, 0, math.sin(angle) * distance)
end

local function lerpAngle(from: number, to: number, alpha: number): number
	local difference = (to - from + math.pi) % TWO_PI - math.pi
	return from + difference * alpha
end

local function findAdornee(model: Model): BasePart?
	local primary = model.PrimaryPart
	if primary then
		return primary
	end
	return model:FindFirstChildWhichIsA("BasePart", true)
end

local function createNameTag(state: PetState)
	local adornee = state.adornee
	if adornee == nil then
		return
	end
	local def = state.def
	local rarity = if def then RarityConfig[def.rarity] else nil
	local billboard = Instance.new("BillboardGui")
	billboard.Name = "PetNameTag"
	billboard.Size = UDim2.fromScale(7, 1.9)
	billboard.StudsOffsetWorldSpace = Vector3.new(0, state.labelHeight, 0)
	billboard.MaxDistance = 140
	billboard.LightInfluence = 0
	billboard.Adornee = adornee
	billboard.Parent = adornee

	local nameLabel = Instance.new("TextLabel")
	nameLabel.Size = UDim2.fromScale(1, 0.6)
	nameLabel.BackgroundTransparency = 1
	nameLabel.Text = if def then `{def.icon} {def.displayName}` else "Pet"
	nameLabel.TextColor3 = if rarity then rarity.color else Theme.colors.text
	nameLabel.TextScaled = true
	nameLabel.Font = Theme.headingFont
	nameLabel.Parent = billboard
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 2
	stroke.Color = Color3.new(0, 0, 0)
	stroke.Transparency = 0.3
	stroke.Parent = nameLabel

	local infoLabel = Instance.new("TextLabel")
	infoLabel.Size = UDim2.fromScale(1, 0.4)
	infoLabel.Position = UDim2.fromScale(0, 0.6)
	infoLabel.BackgroundTransparency = 1
	infoLabel.Text = if def and rarity
		then `{rarity.displayName} · +{Format.coins(def.coinsPerInterval)} / {EconomyConfig.incomeIntervalSeconds} s`
		else ""
	infoLabel.TextColor3 = Theme.colors.text
	infoLabel.TextScaled = true
	infoLabel.Font = Theme.boldFont
	infoLabel.Parent = billboard
	local infoStroke = stroke:Clone()
	infoStroke.Parent = infoLabel
end

local function attach(instance: Instance)
	if not instance:IsA("Model") or pets[instance] then
		return
	end
	local center = instance:GetAttribute("SlotCenter")
	local radius = instance:GetAttribute("SlotRadius")
	local kind = instance:GetAttribute("PetKind")
	if typeof(center) ~= "Vector3" or typeof(radius) ~= "number" then
		return
	end
	local slot = instance:GetAttribute("Slot")
	local owner = instance:GetAttribute("OwnerUserId")
	local adornee = findAdornee(instance)
	local labelHeight = 3
	if adornee then
		local boxCFrame, boxSize = instance:GetBoundingBox()
		labelHeight = boxCFrame.Position.Y + boxSize.Y / 2 - adornee.Position.Y + 1.6
	end
	local state: PetState = {
		model = instance,
		center = center,
		radius = radius,
		def = if typeof(kind) == "string" then PetConfig[kind] else nil,
		position = center,
		heading = random:NextNumber(0, TWO_PI),
		target = center,
		waitUntil = os.clock() + random:NextNumber(0, 1.5),
		phase = random:NextNumber(0, 10),
		adornee = adornee,
		labelHeight = labelHeight,
		slot = if typeof(slot) == "number" then slot else nil,
		ownerUserId = if typeof(owner) == "number" then owner else nil,
	}
	pickTarget(state)
	createNameTag(state)
	pets[instance] = state
end

local function detach(instance: Instance)
	if instance:IsA("Model") then
		pets[instance] = nil
	end
end

local function step(state: PetState, dt: number, now: number)
	local def = state.def
	local speed = if def then def.moveSpeed else 3
	local style: Types.MoveStyle = if def then def.moveStyle else "Walk"
	local hover = if def then def.hoverHeight else 0

	local moving = false
	if now >= state.waitUntil then
		local offset = state.target - state.position
		local flat = Vector3.new(offset.X, 0, offset.Z)
		local distance = flat.Magnitude
		if distance < 0.3 then
			state.waitUntil = now + random:NextNumber(1, 3.5)
			pickTarget(state)
		else
			local direction = flat / distance
			state.position += direction * math.min(distance, speed * dt)
			local desired = math.atan2(-direction.X, -direction.Z)
			state.heading = lerpAngle(state.heading, desired, math.min(1, dt * 6))
			moving = true
		end
	end

	local t = now + state.phase
	local height = hover
	local roll = 0
	if style == "Walk" then
		if moving then
			height += math.abs(math.sin(t * 10)) * 0.35
		end
	elseif style == "Glide" then
		height += math.sin(t * 1.6) * 0.5
		roll = math.sin(t * 2.2) * 0.25
	elseif style == "Bob" then
		height += math.abs(math.sin(t * 3)) * 0.8
	end

	state.model:PivotTo(
		CFrame.new(state.position + Vector3.new(0, height, 0))
			* CFrame.Angles(0, state.heading, 0)
			* CFrame.Angles(0, 0, roll)
	)
end

-- "+N 🪙" über einem Pet, das gerade Münzen verdient hat
local function showGain(state: PetState, amount: number)
	local adornee = state.adornee
	if adornee == nil then
		return
	end
	local billboard = Instance.new("BillboardGui")
	billboard.Name = "CoinGain"
	billboard.Size = UDim2.fromScale(4, 1.4)
	billboard.StudsOffsetWorldSpace = Vector3.new(0, state.labelHeight + 1.2, 0)
	billboard.AlwaysOnTop = true
	billboard.MaxDistance = 140
	billboard.LightInfluence = 0
	billboard.Adornee = adornee
	billboard.Parent = adornee
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Text = `+{Format.integer(amount)} 🪙`
	label.TextColor3 = Theme.colors.gold
	label.TextScaled = true
	label.Font = Theme.headingFont
	label.Parent = billboard
	local info = TweenInfo.new(1.3, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	TweenService:Create(billboard, info, {
		StudsOffsetWorldSpace = Vector3.new(0, state.labelHeight + 4, 0),
	}):Play()
	TweenService:Create(label, info, { TextTransparency = 1 }):Play()
	task.delay(1.35, function()
		billboard:Destroy()
	end)
end

local function onCoinsEarned(value: unknown)
	if typeof(value) ~= "table" then
		return
	end
	local payload = value :: Types.CoinsEarnedPayload
	if typeof(payload.perSlot) ~= "table" then
		return
	end
	for _, state in pets do
		local slot = state.slot
		if state.ownerUserId == player.UserId and slot ~= nil then
			local amount = payload.perSlot[tostring(slot)]
			if typeof(amount) == "number" and amount > 0 then
				showGain(state, amount)
			end
		end
	end
end

function PetAnimator.init()
	CollectionService:GetInstanceAddedSignal(TAG):Connect(attach)
	CollectionService:GetInstanceRemovedSignal(TAG):Connect(detach)
	Net.event("CoinsEarned").OnClientEvent:Connect(onCoinsEarned)
end

function PetAnimator.start()
	for _, instance in CollectionService:GetTagged(TAG) do
		attach(instance)
	end
	RunService.Heartbeat:Connect(function(dt: number)
		local now = os.clock()
		local camera = Workspace.CurrentCamera
		local cameraPosition = if camera then camera.CFrame.Position else nil
		for model, state in pets do
			if model.Parent == nil then
				pets[model] = nil
			elseif cameraPosition == nil or (state.center - cameraPosition).Magnitude <= ANIMATE_DISTANCE then
				step(state, dt, now)
			end
		end
	end)
end

return PetAnimator
