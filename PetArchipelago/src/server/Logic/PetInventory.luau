--!strict
-- Inventar und Pet-Plätze als reine Funktionen auf dem Spielstand (testbar mit Lune).
-- Ein Pet ist aktiv, wenn pet.slot gesetzt ist (1..slotCount). Sonst liegt es im Inventar.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)

local PetInventory = {}

-- Pet-IDs sortiert nach Fangreihenfolge
function PetInventory.sortedUids(data: Types.PlayerData): { string }
	local uids: { string } = {}
	for uid in data.pets do
		table.insert(uids, uid)
	end
	table.sort(uids, function(a: string, b: string): boolean
		return data.pets[a].serial < data.pets[b].serial
	end)
	return uids
end

function PetInventory.slotOccupant(data: Types.PlayerData, slot: number): string?
	for uid, pet in data.pets do
		if pet.slot == slot then
			return uid
		end
	end
	return nil
end

function PetInventory.firstFreeSlot(data: Types.PlayerData, slotCount: number): number?
	for slot = 1, slotCount do
		if PetInventory.slotOccupant(data, slot) == nil then
			return slot
		end
	end
	return nil
end

-- Fügt ein gefangenes Pet hinzu. Jeder Fang bekommt eine eigene ID ("P1", "P2", …).
-- Ist ein Platz frei, wird das Pet dort automatisch aktiv. Rückgabe: Pet-ID, belegter Platz (oder nil).
function PetInventory.addPet(
	data: Types.PlayerData,
	petId: string,
	zoneId: string,
	now: number,
	slotCount: number
): (string, number?)
	local serial = data.nextPetSerial
	-- Schutz gegen beschädigte Spielstände: niemals ein vorhandenes Pet überschreiben
	while data.pets["P" .. tostring(serial)] ~= nil do
		serial += 1
	end
	data.nextPetSerial = serial + 1
	local uid = "P" .. tostring(serial)
	local slot = PetInventory.firstFreeSlot(data, slotCount)
	data.pets[uid] = {
		petId = petId,
		serial = serial,
		slot = slot,
		caughtAt = now,
		zoneId = zoneId,
	}
	data.stats.totalCatches += 1
	return uid, slot
end

-- Setzt ein Pet auf einen Platz (1..slotCount) oder zurück ins Inventar (slot = 0).
-- Ist der Zielplatz belegt, tauschen die beiden Pets: das bisherige Pet übernimmt den alten
-- Platz des verschobenen Pets oder geht ins Inventar.
function PetInventory.setSlot(
	data: Types.PlayerData,
	uid: string,
	slot: number,
	slotCount: number
): (boolean, string?)
	local pet = data.pets[uid]
	if pet == nil then
		return false, "Dieses Pet gibt es nicht."
	end
	if slot == 0 then
		if pet.slot == nil then
			return false, "Das Pet ist schon im Inventar."
		end
		pet.slot = nil
		return true, nil
	end
	if slot < 1 or slot > slotCount or slot ~= math.floor(slot) then
		return false, "Ungültiger Platz."
	end
	if pet.slot == slot then
		return false, "Das Pet steht schon auf diesem Platz."
	end
	local occupantUid = PetInventory.slotOccupant(data, slot)
	local previousSlot = pet.slot
	if occupantUid ~= nil then
		data.pets[occupantUid].slot = previousSlot
	end
	pet.slot = slot
	return true, nil
end

-- Platz -> Pet-ID der aktiven Pets
function PetInventory.activeBySlot(data: Types.PlayerData, slotCount: number): { [number]: string }
	local result: { [number]: string } = {}
	for uid, pet in data.pets do
		local slot = pet.slot
		if slot ~= nil and slot >= 1 and slot <= slotCount then
			result[slot] = uid
		end
	end
	return result
end

-- Münzen je Platz pro Auszahlungsintervall. Unbekannte Pets (z. B. aus alten Spielständen) zahlen nichts.
function PetInventory.incomeBySlot(
	data: Types.PlayerData,
	petConfig: { [string]: Types.PetDef },
	slotCount: number
): { [number]: number }
	local result: { [number]: number } = {}
	for slot, uid in PetInventory.activeBySlot(data, slotCount) do
		local def = petConfig[data.pets[uid].petId]
		if def then
			result[slot] = def.coinsPerInterval
		end
	end
	return result
end

function PetInventory.incomePerInterval(
	data: Types.PlayerData,
	petConfig: { [string]: Types.PetDef },
	slotCount: number
): number
	local total = 0
	for _, amount in PetInventory.incomeBySlot(data, petConfig, slotCount) do
		total += amount
	end
	return total
end

return PetInventory
