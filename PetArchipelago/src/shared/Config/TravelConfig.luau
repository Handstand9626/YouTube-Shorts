--!strict
-- TELEPORT-MENÜ: Ziele und Reihenfolge.
-- kind = "Location": fester Ort aus WorldLayout.locations
-- kind = "Home":     die eigene Heimatinsel des Spielers

local Types = require(script.Parent.Parent.Types)

local destinations: { Types.DestinationDef } = {
	{
		id = "CoralBay",
		displayName = "Korallenbucht",
		subtitle = "Angeln am Steg und an der Felszunge",
		icon = "🏝️",
		order = 1,
		kind = "Location",
		locationId = "CoralBay",
	},
	{
		id = "Harbor",
		displayName = "Hafen-Shop",
		subtitle = "Bessere Angel kaufen",
		icon = "⚓",
		order = 2,
		kind = "Location",
		locationId = "Harbor",
	},
	{
		id = "Home",
		displayName = "Heimatinsel",
		subtitle = "Deine Pets verdienen hier Münzen",
		icon = "🏠",
		order = 3,
		kind = "Home",
	},
}

local TravelConfig = {
	destinations = table.freeze(destinations),
	cooldownSeconds = 1.5,
}

return table.freeze(TravelConfig)
