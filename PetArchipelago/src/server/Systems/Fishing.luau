--!strict
-- Angeln (serverseitig): Fangversuche prüfen, Biss auslösen, Schnurspannung simulieren, Pet auswählen.
--
-- Ablauf eines Versuchs:
--   1. Client ruft RequestCast auf. Der Server prüft Spielstand, Angelplatz, Abstand, Angel und
--      ob schon ein Versuch läuft, und nimmt die Angel in die Hand.
--   2. Nach zufälliger Wartezeit meldet der Server den Biss (FishingEvent "Bite").
--   3. Der Client schickt "Start" und danach nur "Hold"/"Release". Der Server rechnet die Spannung
--      selbst nach (FishingSession/TensionMinigame) und entscheidet über Fang oder Fehlschlag.
--   4. Bei Erfolg würfelt der Server das Pet (LootTable) und vergibt es. Ein Versuch kann höchstens
--      ein Pet vergeben (FishingSession.claimReward).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local ZoneConfig = require(Shared.Config.ZoneConfig)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)
local ToolConfig = require(Shared.Config.ToolConfig)
local FishingConfig = require(Shared.Config.FishingConfig)
local LootTable = require(Shared.Logic.LootTable)
local TensionMinigame = require(Shared.Logic.TensionMinigame)

local Logic = script.Parent.Parent.Logic
local FishingSession = require(Logic.FishingSession)
local Guard = require(Logic.Guard)
local RateLimiter = require(Logic.RateLimiter)
local PlayerData = require(script.Parent.PlayerData)
local Locations = require(script.Parent.Locations)
local Rods = require(script.Parent.Rods)
local Pets = require(script.Parent.Pets)

-- So oft (Sekunden) prüft der Server während eines Versuchs Abstand, Angel und Gesundheit.
local CHECK_INTERVAL = 0.2
local MAX_ATTEMPT_ID = 2 ^ 31

type Attempt = {
	player: Player,
	session: FishingSession.Session,
	spot: Locations.SpotInfo,
	rod: Tool,
	nextCheck: number,
}

local OUTCOME_MESSAGES: { [Types.FishingOutcome]: string } = {
	Caught = "Gefangen!",
	Snapped = "Die Schnur ist gerissen – zu viel Spannung!",
	Escaped = "Entwischt! Halte die Anzeige länger im grünen Bereich.",
	NoReaction = "Zu langsam – das Pet ist weggeschwommen.",
	Cancelled = "Angeln abgebrochen.",
}

local VALID_ACTIONS: { [string]: Types.FishingAction } = {
	Start = "Start",
	Hold = "Hold",
	Release = "Release",
	Cancel = "Cancel",
}

local Fishing = {}

local attempts: { [Player]: Attempt } = {}
local lastAttemptEnd: { [Player]: number } = {}
local nextAttemptId = 0
local random = Random.new()
local castLimiter = RateLimiter.new(2, 4)
local inputLimiter = RateLimiter.new(30, 45)

local function clock(): number
	return os.clock()
end

local function castFail(reason: string): Types.CastResult
	return { ok = false, reason = reason }
end

local function aliveRoot(player: Player): BasePart?
	local character = player.Character
	if character == nil then
		return nil
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid == nil or humanoid.Health <= 0 then
		return nil
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root and root:IsA("BasePart") then
		return root
	end
	return nil
end

-- Beendet einen Versuch: Belohnung vergeben (höchstens einmal) und dem Client das Ergebnis melden.
local function finish(attempt: Attempt, message: string?)
	local player = attempt.player
	local session = attempt.session
	if attempts[player] == attempt then
		attempts[player] = nil
	end
	lastAttemptEnd[player] = clock()
	player:SetAttribute("FishingSpot", nil)

	local outcome: Types.FishingOutcome = session.outcome or "Cancelled"
	local payload: Types.FishingEventPayload = {
		kind = "Result",
		attemptId = session.id,
		success = false,
		outcome = outcome,
		message = message or OUTCOME_MESSAGES[outcome],
	}

	if FishingSession.claimReward(session) then
		local zone = ZoneConfig[session.zoneId]
		local tool = ToolConfig.tools[session.toolId]
		if zone and tool then
			local entries = LootTable.adjustedEntries(
				zone.loot,
				zone.rarityMultiplier,
				tool.rarityMultiplier,
				PetConfig,
				RarityConfig
			)
			local petId = LootTable.roll(entries, random:NextNumber())
			local uid, slot = Pets.grantPet(player, petId, zone.id)
			if uid then
				local def = PetConfig[petId]
				payload.success = true
				payload.petId = petId
				payload.petUid = uid
				payload.slot = slot
				payload.chance = LootTable.chanceOf(entries, petId)
				payload.message = `Gefangen: {if def then def.displayName else petId}!`
			else
				payload.message = "Der Fang konnte nicht gespeichert werden."
			end
		end
	end

	if player.Parent == Players then
		Net.event("FishingEvent"):FireClient(player, payload)
	end
end

-- Laufenden Versuch abbrechen (Teleport, Testbefehl …)
function Fishing.cancel(player: Player, message: string?)
	local attempt = attempts[player]
	if attempt == nil then
		return
	end
	FishingSession.cancel(attempt.session)
	finish(attempt, message)
end

function Fishing.isFishing(player: Player): boolean
	return attempts[player] ~= nil
end

local function onRequestCast(player: Player): Types.CastResult
	if not castLimiter.allow(player) then
		return castFail("Nicht so schnell!")
	end
	local profile = PlayerData.get(player)
	if profile == nil then
		return castFail("Dein Spielstand lädt noch …")
	end
	if attempts[player] ~= nil then
		return castFail("Du angelst bereits.")
	end
	local now = clock()
	local last = lastAttemptEnd[player]
	if last ~= nil and now - last < FishingConfig.castCooldown then
		return castFail("Einen Moment …")
	end
	local root = aliveRoot(player)
	if root == nil then
		return castFail("Du kannst gerade nicht angeln.")
	end
	local spot = Locations.findSpotAt(root.Position)
	if spot == nil then
		return castFail("Hier kannst du nicht angeln. Geh zu einem Angelplatz.")
	end
	local zone = ZoneConfig[spot.zoneId]
	if zone == nil then
		return castFail("Dieser Angelplatz ist noch nicht eingerichtet.")
	end
	local toolId = profile.data.equippedTool
	local tool = ToolConfig.tools[toolId]
	if tool == nil or profile.data.ownedTools[toolId] ~= true then
		return castFail("Du hast keine Angel ausgerüstet.")
	end
	if tool.catchMethod ~= zone.catchMethod then
		return castFail("Hier brauchst du ein anderes Fangwerkzeug.")
	end
	local params = TensionMinigame.merge(FishingConfig.defaultMinigame, zone.minigame)
	if not TensionMinigame.isValid(params) then
		warn(`[Fishing] Ungültige Schnurspannungs-Werte in Zone {zone.id}`)
		return castFail("Dieser Angelplatz ist falsch eingestellt.")
	end
	local rod = Rods.equip(player)
	if rod == nil then
		return castFail("Nimm deine Angel in die Hand.")
	end

	nextAttemptId = nextAttemptId % MAX_ATTEMPT_ID + 1
	local biteDelay = random:NextNumber(FishingConfig.biteDelayMin, FishingConfig.biteDelayMax)
	local session = FishingSession.new(nextAttemptId, zone.id, spot.id, toolId, now, biteDelay, params)
	attempts[player] = {
		player = player,
		session = session,
		spot = spot,
		rod = rod,
		nextCheck = now + CHECK_INTERVAL,
	}
	-- Für andere Clients (z. B. Anzeige "angelt gerade")
	player:SetAttribute("FishingSpot", spot.id)
	return { ok = true, attemptId = session.id, zoneId = zone.id }
end

-- Darf der Versuch weiterlaufen? Gibt sonst den Abbruchgrund zurück.
local function interruption(attempt: Attempt): string?
	local player = attempt.player
	if PlayerData.get(player) == nil then
		return "Angeln abgebrochen."
	end
	local root = aliveRoot(player)
	if root == nil then
		return "Angeln abgebrochen."
	end
	if attempt.rod.Parent ~= player.Character then
		return "Angeln abgebrochen: Du hast die Angel weggesteckt."
	end
	local spot = attempt.spot
	local tolerance = FishingConfig.leaveTolerance
	if
		not Guard.withinHorizontal(
			root.Position,
			spot.position,
			spot.radius + tolerance,
			FishingConfig.maxHeightDifference + tolerance
		)
	then
		return "Angeln abgebrochen: Du hast den Angelplatz verlassen."
	end
	return nil
end

local function onHeartbeat()
	local now = clock()
	for player, attempt in attempts do
		if now >= attempt.nextCheck then
			attempt.nextCheck = now + CHECK_INTERVAL
			local reason = interruption(attempt)
			if reason then
				FishingSession.cancel(attempt.session)
				finish(attempt, reason)
				continue
			end
		end
		local event = FishingSession.update(attempt.session, now, FishingConfig.startGraceSeconds)
		if event == "Bite" then
			local payload: Types.FishingEventPayload = {
				kind = "Bite",
				attemptId = attempt.session.id,
				params = attempt.session.params,
			}
			Net.event("FishingEvent"):FireClient(player, payload)
		elseif event == "Finished" then
			finish(attempt, nil)
		end
	end
end

local function onFishingInput(player: Player, idArg: unknown, actionArg: unknown)
	if not inputLimiter.allow(player) then
		return
	end
	local attempt = attempts[player]
	if attempt == nil then
		return
	end
	local attemptId = Guard.integerInRange(idArg, 1, MAX_ATTEMPT_ID)
	if attemptId == nil or attemptId ~= attempt.session.id then
		return
	end
	if typeof(actionArg) ~= "string" then
		return
	end
	local action: Types.FishingAction? = VALID_ACTIONS[actionArg :: string]
	if not action then
		return
	end
	local event = FishingSession.input(attempt.session, action, clock())
	if event == "Finished" then
		finish(attempt, nil)
	end
end

function Fishing.init()
	Net.func("RequestCast").OnServerInvoke = onRequestCast
	Net.event("FishingInput").OnServerEvent:Connect(onFishingInput)
	Players.PlayerRemoving:Connect(function(player: Player)
		attempts[player] = nil
		lastAttemptEnd[player] = nil
		castLimiter.remove(player)
		inputLimiter.remove(player)
	end)
end

function Fishing.start()
	RunService.Heartbeat:Connect(onHeartbeat)
end

return Fishing
