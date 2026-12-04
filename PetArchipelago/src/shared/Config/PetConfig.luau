--!strict
-- PETS: Anzeigename, Seltenheit und Münzertrag.
--
-- Die Fanggewichte stehen NICHT hier, sondern pro Zone in ZoneConfig.luau.
-- So kann jede spätere Zone eine eigene Pet-Liste mit eigenen Gewichten bekommen.
--
-- Modelle: Lege ein eigenes Modell (z. B. aus Blender) als ServerStorage/Assets/Pets/<id> ab,
-- z. B. Assets/Pets/BubbleCrab. Ohne eigenes Modell baut der Server ein Platzhalter-Modell aus Parts.

local Types = require(script.Parent.Parent.Types)

local PetConfig: { [string]: Types.PetDef } = {
	BubbleCrab = {
		id = "BubbleCrab",
		displayName = "Blasenkrabbe",
		rarity = "Common",
		coinsPerInterval = 1,
		icon = "🦀",
		moveStyle = "Walk",
		moveSpeed = 4,
		hoverHeight = 0,
	},
	CoralRay = {
		id = "CoralRay",
		displayName = "Korallenrochen",
		rarity = "Rare",
		coinsPerInterval = 3,
		icon = "🐠",
		moveStyle = "Glide",
		moveSpeed = 6,
		hoverHeight = 2.5,
	},
	CrownOctopus = {
		id = "CrownOctopus",
		displayName = "Kronen-Oktopus",
		rarity = "Epic",
		coinsPerInterval = 8,
		icon = "🐙",
		moveStyle = "Bob",
		moveSpeed = 3,
		hoverHeight = 0.6,
	},
}

return table.freeze(PetConfig)
