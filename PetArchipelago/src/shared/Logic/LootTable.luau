--!strict
-- Gewichtete Pet-Auswahl (reine Funktionen, ohne Roblox-Dienste – testbar mit Lune).
--
-- Regel: Nur Pets, deren Seltenheit boostedByMultipliers = true hat (Selten, Episch),
-- werden mit Zonen- UND Angelmultiplikator multipliziert. Häufige Pets behalten ihr Gewicht.
-- Chance = neues Gewicht / Summe aller neuen Gewichte.

local Types = require(script.Parent.Parent.Types)

export type WeightedEntry = {
	petId: string,
	baseWeight: number,
	weight: number,
	chance: number,
	boosted: boolean,
}

local LootTable = {}

function LootTable.adjustedEntries(
	loot: { Types.LootEntry },
	zoneMultiplier: number,
	toolMultiplier: number,
	petConfig: { [string]: Types.PetDef },
	rarityConfig: { [Types.Rarity]: Types.RarityDef }
): { WeightedEntry }
	local entries: { WeightedEntry } = {}
	local total = 0
	for _, entry in loot do
		local pet = petConfig[entry.petId]
		assert(pet ~= nil, `Unbekanntes Pet in der Loot-Tabelle: {entry.petId}`)
		local rarity = rarityConfig[pet.rarity]
		assert(rarity ~= nil, `Unbekannte Seltenheit: {pet.rarity}`)
		local boosted = rarity.boostedByMultipliers
		local weight = if boosted then entry.weight * zoneMultiplier * toolMultiplier else entry.weight
		total += weight
		table.insert(entries, {
			petId = entry.petId,
			baseWeight = entry.weight,
			weight = weight,
			chance = 0,
			boosted = boosted,
		})
	end
	for _, entry in entries do
		entry.chance = if total > 0 then entry.weight / total else 0
	end
	return entries
end

-- randomUnit: Zufallszahl im Bereich [0, 1). Der Server übergibt Random:NextNumber(),
-- Tests übergeben feste Werte.
function LootTable.roll(entries: { WeightedEntry }, randomUnit: number): string
	assert(#entries > 0, "Leere Loot-Tabelle")
	local total = 0
	for _, entry in entries do
		total += entry.weight
	end
	local target = math.clamp(randomUnit, 0, 1) * total
	local accumulated = 0
	for _, entry in entries do
		accumulated += entry.weight
		if target < accumulated then
			return entry.petId
		end
	end
	return entries[#entries].petId
end

function LootTable.chanceOf(entries: { WeightedEntry }, petId: string): number
	for _, entry in entries do
		if entry.petId == petId then
			return entry.chance
		end
	end
	return 0
end

-- Prüft die Konfiguration beim Serverstart. Gibt eine Liste mit Fehlertexten zurück (leer = alles gut).
function LootTable.validateZones(
	zoneConfig: { [string]: Types.ZoneDef },
	petConfig: { [string]: Types.PetDef },
	rarityConfig: { [Types.Rarity]: Types.RarityDef }
): { string }
	local problems: { string } = {}
	for zoneId, zone in zoneConfig do
		if zone.id ~= zoneId then
			table.insert(problems, `Zone {zoneId}: id-Feld ist "{zone.id}"`)
		end
		if not (zone.rarityMultiplier > 0) then
			table.insert(problems, `Zone {zoneId}: rarityMultiplier muss > 0 sein`)
		end
		if #zone.loot == 0 then
			table.insert(problems, `Zone {zoneId}: leere Loot-Tabelle`)
		end
		for _, entry in zone.loot do
			local pet = petConfig[entry.petId]
			if not pet then
				table.insert(problems, `Zone {zoneId}: unbekanntes Pet {entry.petId}`)
			elseif not rarityConfig[pet.rarity] then
				table.insert(problems, `Pet {entry.petId}: unbekannte Seltenheit {pet.rarity}`)
			end
			if not (entry.weight > 0) then
				table.insert(problems, `Zone {zoneId}: Gewicht von {entry.petId} muss > 0 sein`)
			end
		end
	end
	return problems
end

return LootTable
