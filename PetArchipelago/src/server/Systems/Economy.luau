--!strict
-- Münzen: Auszahlung der aktiven Pets und Gutschriften.
--
-- Jeder Spieler hat einen eigenen Takt (EconomyConfig.incomeIntervalSeconds). Er startet, sobald
-- das erste Pet auf einem Platz steht, und läuft weiter, solange der Spieler im Spiel ist –
-- auch während er angelt oder woanders unterwegs ist. Pets im Inventar verdienen nichts.
--
-- Attribute am Spieler (für die Fortschrittsanzeige im HUD):
--   IncomePerTick  Münzen pro Auszahlung
--   NextIncomeAt   Serverzeit (workspace:GetServerTimeNow()) der nächsten Auszahlung, 0 = keine

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local PetConfig = require(Shared.Config.PetConfig)
local EconomyConfig = require(Shared.Config.EconomyConfig)

local PetInventory = require(script.Parent.Parent.Logic.PetInventory)
local PlayerData = require(script.Parent.PlayerData)
local StateSync = require(script.Parent.StateSync)

local CHECK_INTERVAL = 0.25

type IncomeState = {
	income: number,
	nextAt: number?,
}

local Economy = {}

local states: { [Player]: IncomeState } = {}

local function serverNow(): number
	return Workspace:GetServerTimeNow()
end

local function publish(player: Player, state: IncomeState)
	player:SetAttribute("IncomePerTick", state.income)
	player:SetAttribute("NextIncomeAt", state.nextAt or 0)
end

-- Schreibt Münzen gut (nur ganze, positive Beträge). earned = true zählt sie als verdient (Statistik).
function Economy.addCoins(player: Player, amount: number, earned: boolean): boolean
	local data = PlayerData.getData(player)
	if data == nil then
		return false
	end
	if amount ~= amount or amount < 1 or amount == math.huge then
		return false
	end
	local whole = math.floor(amount)
	data.coins = math.min(EconomyConfig.maxCoins, data.coins + whole)
	if earned then
		data.stats.totalCoinsEarned += whole
	end
	StateSync.coinsChanged(player)
	return true
end

-- Nach jeder Änderung an den Pet-Plätzen aufrufen: berechnet das Einkommen neu und startet
-- bzw. stoppt den Auszahlungstakt.
function Economy.onPetsChanged(player: Player)
	local data = PlayerData.getData(player)
	if data == nil then
		return
	end
	local state: IncomeState = states[player] or { income = 0, nextAt = nil }
	states[player] = state
	state.income = PetInventory.incomePerInterval(data, PetConfig, PlayerData.slotCount())
	if state.income <= 0 then
		state.nextAt = nil
	elseif state.nextAt == nil then
		state.nextAt = serverNow() + EconomyConfig.incomeIntervalSeconds
	end
	publish(player, state)
end

local function payout(player: Player, state: IncomeState, now: number)
	local data = PlayerData.getData(player)
	if data == nil then
		return
	end
	local perSlotRaw = PetInventory.incomeBySlot(data, PetConfig, PlayerData.slotCount())
	local perSlot: { [string]: number } = {}
	local total = 0
	for slot, amount in perSlotRaw do
		perSlot[tostring(slot)] = amount
		total += amount
	end
	state.income = total
	if total > 0 then
		Economy.addCoins(player, total, true)
		local payload: Types.CoinsEarnedPayload = { amount = total, perSlot = perSlot }
		Net.event("CoinsEarned"):FireClient(player, payload)
		local nextAt = (state.nextAt or now) + EconomyConfig.incomeIntervalSeconds
		-- Nach einer Serverpause nicht mehrfach nachzahlen
		state.nextAt = if nextAt <= now then now + EconomyConfig.incomeIntervalSeconds else nextAt
	else
		state.nextAt = nil
	end
	publish(player, state)
end

function Economy.init()
	PlayerData.onLoaded(function(player: Player)
		Economy.onPetsChanged(player)
	end)
	Players.PlayerRemoving:Connect(function(player: Player)
		states[player] = nil
	end)
end

function Economy.start()
	local elapsed = 0
	RunService.Heartbeat:Connect(function(dt: number)
		elapsed += dt
		if elapsed < CHECK_INTERVAL then
			return
		end
		elapsed = 0
		local now = serverNow()
		for player, state in states do
			local nextAt = state.nextAt
			if nextAt ~= nil and now >= nextAt and PlayerData.get(player) ~= nil then
				payout(player, state, now)
			end
		end
	end)
end

return Economy
