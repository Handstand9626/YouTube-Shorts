--!strict
-- SHOPS UND PREISE
-- Der Server prüft jeden Kauf gegen diese Tabelle (Preis, Münzstand, schon gekauft, Nähe zur Theke).

local Types = require(script.Parent.Parent.Types)

local shops: { [string]: Types.ShopDef } = {
	Harbor = {
		id = "Harbor",
		displayName = "Hafen-Shop",
		locationId = "Harbor",
		items = {
			{ id = "BetterRod", kind = "Tool", toolId = "BetterRod", price = 15 },
		},
	},
}

local ShopConfig = {
	shops = table.freeze(shops),
	-- Maximaler Abstand (Studs) zwischen Spieler und Ladentheke, damit ein Kauf angenommen wird.
	interactRadius = 30,
}

return table.freeze(ShopConfig)
