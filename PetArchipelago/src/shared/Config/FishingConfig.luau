--!strict
-- ANGELN: Wartezeit bis zum Biss und Schnurspannungs-Anzeige.
-- Zonen können einzelne Werte der Anzeige überschreiben (ZoneConfig → minigame).

local Types = require(script.Parent.Parent.Types)

local defaultMinigame: Types.MinigameParams = {
	startTension = 0,
	riseRate = 0.55, -- Halten: +0,55 Spannung pro Sekunde
	fallRate = 0.45, -- Loslassen: −0,45 Spannung pro Sekunde
	greenMin = 0.45, -- grüner Bereich von 45 %
	greenMax = 0.75, -- bis 75 %
	requiredGreenTime = 1.5, -- so lange (aufsummiert) im Grünen halten
	timeLimit = 12, -- danach entwischt das Pet
}

local FishingConfig = {
	biteDelayMin = 2.0, -- Sekunden bis etwas anbeißt (zufällig zwischen min und max)
	biteDelayMax = 4.0,
	-- So lange wartet der Server nach dem Biss auf den Start der Anzeige (Netzwerk-Puffer).
	startGraceSeconds = 4,
	castCooldown = 0.75,
	-- Zusätzlicher Spielraum (Studs) zum Platz-Radius, bevor ein laufender Versuch abbricht.
	leaveTolerance = 5,
	-- Maximaler Höhenunterschied zwischen Spieler und Angelplatz
	maxHeightDifference = 10,
	defaultMinigame = defaultMinigame,
}

return table.freeze(FishingConfig)
