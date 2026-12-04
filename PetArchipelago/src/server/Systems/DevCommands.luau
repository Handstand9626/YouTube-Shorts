--!strict
-- Testbefehle für Studio (Münzen geben, Pet geben, Fortschritt zurücksetzen).
-- Sie laufen über dieselben Funktionen wie das echte Spiel (Economy, Pets, Rods).
-- Erlaubt nur in Studio oder für UserIds in DEV_USER_IDS – die Prüfung passiert hier auf dem Server.
-- Das Attribut "IsDev" am Spieler blendet im Client das Test-Panel ein.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local PetConfig = require(Shared.Config.PetConfig)

local Logic = script.Parent.Parent.Logic
local Guard = require(Logic.Guard)
local RateLimiter = require(Logic.RateLimiter)
local PlayerData = require(script.Parent.PlayerData)
local StateSync = require(script.Parent.StateSync)
local Economy = require(script.Parent.Economy)
local Pets = require(script.Parent.Pets)
local Rods = require(script.Parent.Rods)
local Fishing = require(script.Parent.Fishing)
local Notify = require(script.Parent.Notify)

-- Eigene UserId eintragen, um die Testbefehle auch auf einem veröffentlichten Server zu nutzen.
local DEV_USER_IDS: { [number]: boolean } = {
	-- [123456789] = true,
}

local DEFAULT_COINS = 50
local MAX_COINS_PER_COMMAND = 100000

local DevCommands = {}

local commandLimiter = RateLimiter.new(4, 8)

local function isAuthorized(player: Player): boolean
	return RunService:IsStudio() or DEV_USER_IDS[player.UserId] == true
end

local function fail(reason: string): Types.ActionResult
	return { ok = false, reason = reason }
end

local function onDevCommand(player: Player, commandArg: unknown, argument: unknown): Types.ActionResult
	if not isAuthorized(player) then
		return fail("Nicht erlaubt.")
	end
	if not commandLimiter.allow(player) then
		return fail("Bitte etwas langsamer.")
	end
	if PlayerData.get(player) == nil then
		return fail("Dein Spielstand lädt noch …")
	end
	local command = Guard.shortString(commandArg, 32)

	if command == "AddCoins" then
		local amount = Guard.integerInRange(argument, 1, MAX_COINS_PER_COMMAND) or DEFAULT_COINS
		if Economy.addCoins(player, amount, false) then
			Notify.send(player, `Test: +{amount} Münzen`, "Info")
			return { ok = true }
		end
		return fail("Münzen konnten nicht gutgeschrieben werden.")
	elseif command == "GivePet" then
		local petId = Guard.shortString(argument, 32)
		if petId == nil or PetConfig[petId] == nil then
			return fail("Unbekanntes Pet.")
		end
		local uid = Pets.grantPet(player, petId, "Dev")
		if uid == nil then
			return fail("Pet konnte nicht vergeben werden.")
		end
		Notify.send(player, `Test: {PetConfig[petId].displayName} erhalten`, "Info")
		return { ok = true }
	elseif command == "ResetProgress" then
		Fishing.cancel(player, "Angeln abgebrochen.")
		PlayerData.resetToDefault(player)
		Rods.refresh(player, false)
		Pets.rebuild(player)
		StateSync.coinsChanged(player)
		Notify.send(player, "Test: Fortschritt zurückgesetzt", "Warning")
		return { ok = true }
	end
	return fail("Unbekannter Befehl.")
end

function DevCommands.init()
	Net.func("DevCommand").OnServerInvoke = onDevCommand

	local function mark(player: Player)
		if isAuthorized(player) then
			player:SetAttribute("IsDev", true)
		end
	end
	Players.PlayerAdded:Connect(mark)
	for _, player in Players:GetPlayers() do
		mark(player)
	end
	Players.PlayerRemoving:Connect(function(player: Player)
		commandLimiter.remove(player)
	end)
end

return DevCommands
