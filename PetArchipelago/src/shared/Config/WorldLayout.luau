--!strict
-- WELT-LAYOUT: Ursprung jedes Ortes und alle Funktionspunkte.
--
-- Funktionspunkte (Spawn, Angelplätze, Ladentheke, Pet-Plätze) sind von den sichtbaren Modellen
-- getrennt. Der Server legt sie als unsichtbare Parts unter Workspace/World/<Ort>/Points an.
-- Alle Positionen hier sind RELATIV zum Ursprung (origin) des jeweiligen Ortes.
--
-- Wenn du ein Insel-Modell aus Blender einsetzt (ServerStorage/Assets/Locations/<Ort>),
-- wird dessen Pivot auf origin gesetzt. Passe danach nur die Punkte hier an.
-- Tipp: showDebugPoints = true zeigt alle Funktionspunkte halbtransparent an.

export type SpawnDef = {
	position: Vector3,
	lookAt: Vector3,
}

export type FishingSpotDef = {
	id: string,
	zoneId: string,
	position: Vector3,
	radius: number,
	-- Richtung, in die der Schwimmer fliegt (nur Darstellung)
	castDirection: Vector3,
}

export type ShopCounterDef = {
	shopId: string,
	position: Vector3,
}

export type LocationDef = {
	id: string,
	displayName: string,
	origin: CFrame,
	-- Halbe Kantenlänge der Wasserfläche um den Ursprung (Studs)
	waterHalfSize: number,
	spawn: SpawnDef,
	fishingSpots: { FishingSpotDef },
	shopCounters: { ShopCounterDef },
}

export type PetSlotDef = {
	position: Vector3,
	radius: number,
}

export type HomeIslandLayout = {
	-- Ursprung der ersten Parzelle; weitere Parzellen folgen im Raster.
	firstPlotOrigin: Vector3,
	columns: number,
	spacing: number,
	waterHalfSize: number,
	spawn: SpawnDef,
	sign: Vector3,
	-- Anzahl der Einträge = Anzahl aktiver Pet-Plätze
	petSlots: { PetSlotDef },
}

local locations: { [string]: LocationDef } = {
	CoralBay = {
		id = "CoralBay",
		displayName = "Korallenbucht",
		origin = CFrame.new(0, 0, 0),
		waterHalfSize = 260,
		spawn = { position = Vector3.new(-60, 2.6, 0), lookAt = Vector3.new(0, 2.6, 0) },
		fishingSpots = {
			-- Angelplatz 1: Ende des Holzstegs
			{
				id = "Dock",
				zoneId = "CoralBay_Dock",
				position = Vector3.new(-20.5, 2.6, 0),
				radius = 6.5,
				castDirection = Vector3.new(1, 0, 0),
			},
			-- Angelplatz 2: Spitze der Felszunge
			{
				id = "Rock",
				zoneId = "CoralBay_Rock",
				position = Vector3.new(70, 2.4, 47),
				radius = 6.5,
				castDirection = Vector3.new(1, 0, 0.35),
			},
		},
		shopCounters = {},
	},
	Harbor = {
		id = "Harbor",
		displayName = "Hafen",
		origin = CFrame.new(0, 0, -620),
		waterHalfSize = 150,
		spawn = { position = Vector3.new(0, 2.4, 20), lookAt = Vector3.new(0, 2.4, 0) },
		fishingSpots = {},
		shopCounters = {
			{ shopId = "Harbor", position = Vector3.new(0, 2.4, -1) },
		},
	},
}

local homeIslands: HomeIslandLayout = {
	firstPlotOrigin = Vector3.new(-240, 0, 560),
	columns = 4,
	spacing = 160,
	waterHalfSize = 80,
	spawn = { position = Vector3.new(0, 2.6, 24), lookAt = Vector3.new(0, 2.6, 0) },
	sign = Vector3.new(9, 2.6, 19),
	petSlots = {
		{ position = Vector3.new(-14, 2.6, -2), radius = 6 },
		{ position = Vector3.new(14, 2.6, -2), radius = 6 },
		{ position = Vector3.new(0, 2.6, -16), radius = 6 },
	},
}

local WorldLayout = {
	waterLevel = 0,
	-- true: alle Funktionspunkte halbtransparent anzeigen (zum Ausrichten eigener Modelle)
	showDebugPoints = false,
	-- true: Licht, Atmosphäre und Wasserfarbe beim Start setzen (false, wenn du sie selbst in Studio einstellst)
	applyEnvironment = true,
	locations = locations,
	homeIslands = homeIslands,
	-- Ort, an dem Spieler beim Betreten und nach dem Respawn starten
	startLocationId = "CoralBay",
}

-- Ursprung der Parzelle mit dem Index plotIndex (1, 2, 3, …)
function WorldLayout.plotOrigin(plotIndex: number): CFrame
	local zeroBased = plotIndex - 1
	local column = zeroBased % homeIslands.columns
	local row = zeroBased // homeIslands.columns
	local base = homeIslands.firstPlotOrigin
	return CFrame.new(base.X + column * homeIslands.spacing, base.Y, base.Z + row * homeIslands.spacing)
end

-- Weltposition eines relativen Punktes
function WorldLayout.toWorld(origin: CFrame, offset: Vector3): Vector3
	return origin * offset
end

-- Weltposition + Blickrichtung eines Spawnpunktes
function WorldLayout.spawnCFrame(origin: CFrame, spawn: SpawnDef): CFrame
	local position = origin:PointToWorldSpace(spawn.position)
	local lookAt = origin:PointToWorldSpace(spawn.lookAt)
	return CFrame.lookAt(position, Vector3.new(lookAt.X, position.Y, lookAt.Z))
end

return WorldLayout
