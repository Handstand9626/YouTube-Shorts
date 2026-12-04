--!strict
-- FANGZONEN UND FANGCHANCEN
--
-- Jede Zone hat:
--   rarityMultiplier  Zonenmultiplikator (wirkt nur auf seltene und epische Pets)
--   loot              eigene Pet-Liste mit eigenen Gewichten
--   catchMethod       womit hier gefangen wird ("Rod" = Angel)
--   minigame          optional: eigene Werte für die Schnurspannung (siehe FishingConfig)
--
-- Berechnung der Fangchance (LootTable.luau):
--   neues Gewicht = Gewicht × Zonenmultiplikator × Angelmultiplikator   (nur Selten/Episch)
--   neues Gewicht = Gewicht                                             (Häufig)
--   Chance        = neues Gewicht / Summe aller neuen Gewichte
--
-- Die Position der Angelplätze steht in WorldLayout.luau (fishingSpots → zoneId).

local Types = require(script.Parent.Parent.Types)

-- Startwerte der Korallenbucht. Beide Angelplätze nutzen dieselbe Liste,
-- unterscheiden sich aber im Zonenmultiplikator.
local CORAL_BAY_LOOT: { Types.LootEntry } = {
	{ petId = "BubbleCrab", weight = 75 },
	{ petId = "CoralRay", weight = 22 },
	{ petId = "CrownOctopus", weight = 3 },
}

local ZoneConfig: { [string]: Types.ZoneDef } = {
	CoralBay_Dock = {
		id = "CoralBay_Dock",
		displayName = "Holzsteg",
		locationId = "CoralBay",
		catchMethod = "Rod",
		rarityMultiplier = 1.0,
		loot = CORAL_BAY_LOOT,
	},
	CoralBay_Rock = {
		id = "CoralBay_Rock",
		displayName = "Felszunge",
		locationId = "CoralBay",
		catchMethod = "Rod",
		rarityMultiplier = 1.3,
		loot = CORAL_BAY_LOOT,
		-- Beispiel für eine schwierigere Anzeige an diesem Platz:
		-- minigame = { greenMin = 0.5, greenMax = 0.72 },
	},

	-- Beispiel für eine spätere Zone (Pilzwald mit Fangbogen). Dafür braucht es zusätzlich
	-- catchMethod "Bow" in Types.luau, ein Werkzeug in ToolConfig und einen eigenen Fang-Ablauf.
	-- MushroomForest_Glade = {
	-- 	id = "MushroomForest_Glade",
	-- 	displayName = "Pilzlichtung",
	-- 	locationId = "MushroomForest",
	-- 	catchMethod = "Bow",
	-- 	rarityMultiplier = 1.0,
	-- 	loot = {
	-- 		{ petId = "SporeFox", weight = 70 },
	-- 		{ petId = "GlowBeetle", weight = 27 },
	-- 		{ petId = "MossDragon", weight = 3 },
	-- 	},
	-- },
}

return table.freeze(ZoneConfig)
