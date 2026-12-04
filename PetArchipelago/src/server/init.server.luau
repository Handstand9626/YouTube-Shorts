--!strict
-- Server-Einstieg (das einzige Script auf dem Server).
-- 1. Remotes anlegen.  2. Alle Systeme in fester Reihenfolge initialisieren (init: Handler und
-- Verbindungen).  3. Danach ihre Schleifen starten (start). So ist jedes System bereit, bevor
-- ein anderes es benutzt.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)

Net.setupServer()

local Systems = script.Systems

type System = {
	init: (() -> ...any)?,
	start: (() -> ())?,
}

-- Reihenfolge = Abhängigkeiten: weiter unten stehende Systeme nutzen die weiter oben stehenden.
local systems: { { name: string, module: System } } = {
	{ name = "PlayerData", module = require(Systems.PlayerData) :: System },
	{ name = "StateSync", module = require(Systems.StateSync) :: System },
	{ name = "Locations", module = require(Systems.Locations) :: System },
	{ name = "HomeIslands", module = require(Systems.HomeIslands) :: System },
	{ name = "Economy", module = require(Systems.Economy) :: System },
	{ name = "Rods", module = require(Systems.Rods) :: System },
	{ name = "Pets", module = require(Systems.Pets) :: System },
	{ name = "Fishing", module = require(Systems.Fishing) :: System },
	{ name = "Shop", module = require(Systems.Shop) :: System },
	{ name = "Travel", module = require(Systems.Travel) :: System },
	{ name = "DevCommands", module = require(Systems.DevCommands) :: System },
}

for _, entry in systems do
	local init = entry.module.init
	if init then
		local ok, err = pcall(init)
		if not ok then
			warn(`[Server] {entry.name}.init fehlgeschlagen: {err}`)
		end
	end
end

for _, entry in systems do
	local start = entry.module.start
	if start then
		task.spawn(start)
	end
end
