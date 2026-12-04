--!strict
-- Spielstand-Schema: Standardwerte, Versionierung und Bereinigung geladener Daten.
-- Reine Funktionen (testbar mit Lune). Unbekannte Felder bleiben erhalten, damit ein älterer
-- Server beim Speichern keine Felder einer neueren Version löscht.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)

export type Context = {
	starterToolId: string,
	startingCoins: number,
	maxCoins: number,
	slotCount: number,
	tools: { [string]: Types.ToolDef },
}

local CURRENT_VERSION = 1

-- MIGRATIONS[n] hebt einen Spielstand von Version n auf n + 1 (synchron, ohne yield).
local MIGRATIONS: { [number]: (any) -> any } = {}

local Schema = {}
Schema.CURRENT_VERSION = CURRENT_VERSION

function Schema.default(ctx: Context): Types.PlayerData
	return {
		version = CURRENT_VERSION,
		coins = ctx.startingCoins,
		nextPetSerial = 1,
		pets = {},
		ownedTools = { [ctx.starterToolId] = true },
		equippedTool = ctx.starterToolId,
		stats = {
			totalCatches = 0,
			totalCoinsEarned = 0,
		},
	}
end

local function deepCopy(value: any): any
	if type(value) ~= "table" then
		return value
	end
	local copy = {}
	for key, child in value do
		copy[deepCopy(key)] = deepCopy(child)
	end
	return copy
end
Schema.deepCopy = deepCopy

local function isFiniteNumber(value: any): boolean
	return type(value) == "number" and value == value and value ~= math.huge and value ~= -math.huge
end

local function toCount(value: any, max: number): number
	if not isFiniteNumber(value) then
		return 0
	end
	return math.clamp(math.floor(value), 0, max)
end

function Schema.bestOwnedTool(owned: { [string]: boolean }, ctx: Context): string
	local bestId = ctx.starterToolId
	local bestTier = -math.huge
	for toolId in owned do
		local def = ctx.tools[toolId]
		if def and def.tier > bestTier then
			bestId = toolId
			bestTier = def.tier
		end
	end
	return bestId
end

-- Macht aus beliebigen geladenen Daten einen gültigen Spielstand.
function Schema.reconcile(raw: any, ctx: Context): Types.PlayerData
	if type(raw) ~= "table" then
		return Schema.default(ctx)
	end
	local data = deepCopy(raw)

	local version = if isFiniteNumber(data.version) then math.floor(data.version) else 1
	while version < CURRENT_VERSION do
		local migrate = MIGRATIONS[version]
		if migrate then
			data = migrate(data)
		end
		version += 1
	end
	data.version = version

	data.coins = toCount(data.coins, ctx.maxCoins)

	-- Pets: Felder prüfen, doppelte Plätze auflösen
	local pets: { [any]: any } = if type(data.pets) == "table" then data.pets else {}
	local valid: { [string]: any } = {}
	local maxSerial = 0
	for uid, pet in pets do
		if type(uid) == "string" and type(pet) == "table" and type(pet.petId) == "string" then
			local serial = if isFiniteNumber(pet.serial) then math.floor(pet.serial) else 0
			if serial < 1 then
				serial = tonumber(string.match(uid, "^P(%d+)$")) or 0
			end
			if serial >= 1 then
				pet.serial = serial
				local slot = pet.slot
				if
					not (
						isFiniteNumber(slot)
						and slot >= 1
						and slot <= ctx.slotCount
						and slot == math.floor(slot)
					)
				then
					pet.slot = nil
				end
				if not isFiniteNumber(pet.caughtAt) then
					pet.caughtAt = 0
				end
				if type(pet.zoneId) ~= "string" then
					pet.zoneId = "Unknown"
				end
				valid[uid] = pet
				maxSerial = math.max(maxSerial, serial)
			end
		end
	end
	local uids: { string } = {}
	for uid in valid do
		table.insert(uids, uid)
	end
	table.sort(uids, function(a: string, b: string): boolean
		if valid[a].serial == valid[b].serial then
			return a < b
		end
		return valid[a].serial < valid[b].serial
	end)
	local usedSlots: { [number]: boolean } = {}
	for _, uid in uids do
		local slot = valid[uid].slot
		if slot ~= nil then
			if usedSlots[slot] then
				valid[uid].slot = nil
			else
				usedSlots[slot] = true
			end
		end
	end
	data.pets = valid

	local nextSerial = if isFiniteNumber(data.nextPetSerial) then math.floor(data.nextPetSerial) else 1
	data.nextPetSerial = math.max(nextSerial, maxSerial + 1, 1)

	-- Werkzeuge: Startangel ist immer vorhanden, ausgerüstet wird nur Bekanntes und Gekauftes
	local owned: { [string]: boolean } = {}
	if type(data.ownedTools) == "table" then
		for toolId, value in data.ownedTools do
			if type(toolId) == "string" and value == true then
				owned[toolId] = true
			end
		end
	end
	owned[ctx.starterToolId] = true
	data.ownedTools = owned
	local equipped = data.equippedTool
	if not (type(equipped) == "string" and owned[equipped] and ctx.tools[equipped] ~= nil) then
		data.equippedTool = Schema.bestOwnedTool(owned, ctx)
	end

	local stats: { [string]: any } = if type(data.stats) == "table" then data.stats else {}
	stats.totalCatches = toCount(stats.totalCatches, 1e12)
	stats.totalCoinsEarned = toCount(stats.totalCoinsEarned, 1e15)
	data.stats = stats

	return data :: Types.PlayerData
end

return Schema
