--!strict
-- Hält die UI der Spieler aktuell.
--   * Snapshot (Pets, Angeln, Einkommen …): beim Laden und nach jeder Änderung. Mehrere Änderungen
--     im selben Frame werden zu einem Versand zusammengefasst.
--   * Münzen: zusätzlich als Attribut "Coins" am Spieler und in der Bestenliste (leaderstats),
--     damit die häufige Auszahlung nicht jedes Mal den ganzen Snapshot schickt.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local PetConfig = require(Shared.Config.PetConfig)
local EconomyConfig = require(Shared.Config.EconomyConfig)

local PetInventory = require(script.Parent.Parent.Logic.PetInventory)
local RateLimiter = require(script.Parent.Parent.Logic.RateLimiter)
local PlayerData = require(script.Parent.PlayerData)

local COINS_STAT_NAME = "Münzen"

local StateSync = {}

local pending: { [Player]: boolean } = {}
local snapshotLimiter = RateLimiter.new(2, 6)

function StateSync.build(player: Player): Types.Snapshot
	local slotCount = PlayerData.slotCount()
	local profile = PlayerData.get(player)
	if profile == nil then
		return {
			loaded = false,
			coins = 0,
			pets = {},
			slotCount = slotCount,
			ownedTools = {},
			equippedTool = "",
			incomePerInterval = 0,
			incomeInterval = EconomyConfig.incomeIntervalSeconds,
			dataMode = "Loading",
			totalCatches = 0,
		}
	end

	local data = profile.data
	local pets: { Types.PetView } = {}
	for _, uid in PetInventory.sortedUids(data) do
		local pet = data.pets[uid]
		table.insert(pets, {
			uid = uid,
			petId = pet.petId,
			serial = pet.serial,
			slot = pet.slot,
			caughtAt = pet.caughtAt,
			zoneId = pet.zoneId,
		})
	end
	local ownedTools: { string } = {}
	for toolId, owned in data.ownedTools do
		if owned then
			table.insert(ownedTools, toolId)
		end
	end
	table.sort(ownedTools)

	return {
		loaded = true,
		coins = data.coins,
		pets = pets,
		slotCount = slotCount,
		ownedTools = ownedTools,
		equippedTool = data.equippedTool,
		incomePerInterval = PetInventory.incomePerInterval(data, PetConfig, slotCount),
		incomeInterval = EconomyConfig.incomeIntervalSeconds,
		dataMode = profile.mode,
		totalCatches = data.stats.totalCatches,
	}
end

local function showCoins(player: Player, coins: number)
	player:SetAttribute("Coins", coins)
	local leaderstats = player:FindFirstChild("leaderstats")
	local stat = leaderstats and leaderstats:FindFirstChild(COINS_STAT_NAME)
	if stat and stat:IsA("IntValue") then
		stat.Value = coins
	end
end

local function flush(player: Player)
	pending[player] = nil
	if player.Parent ~= Players then
		return
	end
	local snapshot = StateSync.build(player)
	if snapshot.loaded then
		showCoins(player, snapshot.coins)
	end
	Net.event("StateUpdate"):FireClient(player, snapshot)
end

-- Nach jeder Änderung am Spielstand aufrufen. Der Versand erfolgt gesammelt am Ende des Frames.
function StateSync.markDirty(player: Player)
	if pending[player] then
		return
	end
	pending[player] = true
	task.defer(flush, player)
end

-- Nur der Münzstand hat sich geändert (Auszahlung, Kauf, Testbefehl).
function StateSync.coinsChanged(player: Player)
	local data = PlayerData.getData(player)
	if data then
		showCoins(player, data.coins)
	end
end

local function setupLeaderstats(player: Player)
	if player:FindFirstChild("leaderstats") then
		return
	end
	local folder = Instance.new("Folder")
	folder.Name = "leaderstats"
	local coins = Instance.new("IntValue")
	coins.Name = COINS_STAT_NAME
	coins.Parent = folder
	folder.Parent = player
end

function StateSync.init()
	Net.func("GetSnapshot").OnServerInvoke = function(player: Player): Types.Snapshot
		if snapshotLimiter.allow(player) then
			-- Beim Spielstart wartet der Client hier, bis sein Spielstand geladen ist.
			PlayerData.waitFor(player, 20)
		end
		return StateSync.build(player)
	end

	PlayerData.onLoaded(function(player: Player)
		setupLeaderstats(player)
		StateSync.markDirty(player)
	end)

	Players.PlayerRemoving:Connect(function(player: Player)
		pending[player] = nil
		snapshotLimiter.remove(player)
	end)
end

return StateSync
