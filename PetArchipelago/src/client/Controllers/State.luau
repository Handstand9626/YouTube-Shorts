--!strict
-- Zustand des Spielers auf dem Client. Der Server ist die Quelle: Er schickt Snapshots
-- (StateUpdate) und setzt die Attribute "Coins" und "Location" am Spieler.
-- Der Client rechnet hier nichts aus, was zählt.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local Signal = require(Shared.Util.Signal)
local WorldLayout = require(Shared.Config.WorldLayout)

local player = Players.LocalPlayer

local State = {}

State.changed = Signal.new() :: Signal.Signal<Types.Snapshot>
State.coinsChanged = Signal.new() :: Signal.Signal<number>
State.locationChanged = Signal.new() :: Signal.Signal<string>

local current: Types.Snapshot? = nil

local function isSnapshot(value: unknown): boolean
	if typeof(value) ~= "table" then
		return false
	end
	local candidate = value :: any
	return typeof(candidate.loaded) == "boolean"
		and typeof(candidate.coins) == "number"
		and typeof(candidate.pets) == "table"
		and typeof(candidate.ownedTools) == "table"
end

local function apply(snapshot: Types.Snapshot)
	current = snapshot
	State.changed.fire(snapshot)
	State.coinsChanged.fire(State.coins())
end

function State.get(): Types.Snapshot?
	return current
end

function State.isLoaded(): boolean
	local snapshot = current
	return snapshot ~= nil and snapshot.loaded
end

function State.coins(): number
	local value = player:GetAttribute("Coins")
	if typeof(value) == "number" then
		return value
	end
	local snapshot = current
	return if snapshot then snapshot.coins else 0
end

function State.location(): string
	local value = player:GetAttribute("Location")
	return if typeof(value) == "string" then value else WorldLayout.startLocationId
end

function State.ownsTool(toolId: string): boolean
	local snapshot = current
	return snapshot ~= nil and table.find(snapshot.ownedTools, toolId) ~= nil
end

function State.init()
	Net.event("StateUpdate").OnClientEvent:Connect(function(payload: unknown)
		if isSnapshot(payload) then
			apply(payload :: any)
		end
	end)
	player:GetAttributeChangedSignal("Coins"):Connect(function()
		State.coinsChanged.fire(State.coins())
	end)
	player:GetAttributeChangedSignal("Location"):Connect(function()
		State.locationChanged.fire(State.location())
	end)
end

function State.start()
	-- Erster Zustand (wartet auf dem Server, bis der Spielstand geladen ist)
	local ok, result = pcall(function(): unknown
		return Net.func("GetSnapshot"):InvokeServer()
	end)
	local snapshot = current
	if ok and isSnapshot(result) and (snapshot == nil or not snapshot.loaded) then
		apply(result :: any)
	end
end

return State
