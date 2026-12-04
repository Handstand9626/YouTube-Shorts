--!strict
-- ANGELN (und später weitere Fangwerkzeuge wie Fangbogen oder Fangblasen-Blaster)
--
-- rarityMultiplier wirkt wie der Zonenmultiplikator nur auf seltene und epische Pets.
-- Der Preis steht im Shop (ShopConfig.luau).
--
-- Modelle: Ein eigenes Tool (mit Part "Handle") als ServerStorage/Assets/Rods/<id> ersetzt
-- das Platzhalter-Modell, z. B. Assets/Rods/BetterRod.

local Types = require(script.Parent.Parent.Types)

local tools: { [string]: Types.ToolDef } = {
	BasicRod = {
		id = "BasicRod",
		displayName = "Einfache Angel",
		catchMethod = "Rod",
		rarityMultiplier = 1.0,
		tier = 1,
		description = "Deine erste Angel. Solide, aber ohne Bonus.",
		color = Color3.fromRGB(124, 86, 52),
		accentColor = Color3.fromRGB(200, 200, 205),
	},
	BetterRod = {
		id = "BetterRod",
		displayName = "Korallen-Angel",
		catchMethod = "Rod",
		rarityMultiplier = 1.25,
		tier = 2,
		description = "Seltene und epische Pets beißen häufiger an.",
		color = Color3.fromRGB(255, 120, 140),
		accentColor = Color3.fromRGB(255, 214, 90),
	},
}

local ToolConfig = {
	tools = table.freeze(tools),
	-- Mit dieser Angel startet jeder Spieler.
	starterToolId = "BasicRod",
}

return table.freeze(ToolConfig)
