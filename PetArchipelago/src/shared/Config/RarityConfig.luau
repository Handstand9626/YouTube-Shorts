--!strict
-- SELTENHEITEN
-- boostedByMultipliers = true: Zonen- und Angel-Multiplikator wirken auf das Gewicht dieser Stufe.
-- Laut Spielregel gilt das nur für seltene und epische Pets.

local Types = require(script.Parent.Parent.Types)

local RarityConfig: { [Types.Rarity]: Types.RarityDef } = {
	Common = {
		displayName = "Häufig",
		order = 1,
		color = Color3.fromRGB(170, 184, 194),
		boostedByMultipliers = false,
	},
	Rare = {
		displayName = "Selten",
		order = 2,
		color = Color3.fromRGB(64, 160, 255),
		boostedByMultipliers = true,
	},
	Epic = {
		displayName = "Episch",
		order = 3,
		color = Color3.fromRGB(190, 92, 255),
		boostedByMultipliers = true,
	},
}

return table.freeze(RarityConfig)
