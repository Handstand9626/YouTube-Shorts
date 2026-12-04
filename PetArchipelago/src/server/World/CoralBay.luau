--!strict
-- Platzhalter-Modell der Korallenbucht: halbmondförmige Tropeninsel mit Lagune,
-- Holzsteg (Angelplatz 1) und Felszunge (Angelplatz 2).
-- Nur Optik – alle Funktionspunkte kommen aus WorldLayout.luau.

local Build = require(script.Parent.Build)

local SAND = Color3.fromRGB(240, 218, 166)
local WET_SAND = Color3.fromRGB(214, 190, 140)
local GRASS = Color3.fromRGB(104, 186, 82)
local WOOD = Color3.fromRGB(156, 112, 72)
local DARK_WOOD = Color3.fromRGB(104, 72, 46)
local ROCK = Color3.fromRGB(122, 124, 130)
local DARK_ROCK = Color3.fromRGB(96, 98, 106)

-- Halbmond: Ring zwischen INNER und OUTER, offen nach Osten (+X)
local INNER = 44
local OUTER = 70
local MIDDLE = (INNER + OUTER) / 2
local WIDTH = OUTER - INNER
local START_DEG = 50
local STOP_DEG = 310
local STEP_DEG = 10

local function polar(radius: number, degrees: number): Vector3
	local theta = math.rad(degrees)
	return Vector3.new(radius * math.cos(theta), 0, radius * math.sin(theta))
end

return function(origin: CFrame): Model
	local model = Build.model(nil, "CoralBay")
	local ground = Build.model(model, "Ground")
	local decor = Build.model(model, "Decor")

	-- Halbmond aus Segmenten (lokale X-Achse zeigt jeweils radial nach außen)
	local index = 0
	for degrees = START_DEG, STOP_DEG, STEP_DEG do
		index += 1
		local offset = (index % 2) * 0.02 -- verhindert Flackern überlappender Flächen
		local segment = origin * CFrame.new(polar(MIDDLE, degrees)) * CFrame.Angles(0, -math.rad(degrees), 0)
		Build.part(ground, {
			name = "Sand",
			size = Vector3.new(WIDTH, 16, 13),
			cframe = segment * CFrame.new(0, -6 + offset, 0),
			color = SAND,
			material = Enum.Material.Sand,
		})
		Build.part(ground, {
			name = "Grass",
			size = Vector3.new(14, 1.2, 13),
			cframe = segment * CFrame.new(6, 2.0 + offset, 0),
			color = GRASS,
			material = Enum.Material.Grass,
		})
		Build.part(ground, {
			name = "Shore",
			size = Vector3.new(6, 8, 13),
			cframe = segment * CFrame.new(-15.5, -3.4 + offset, 0),
			color = WET_SAND,
			material = Enum.Material.Sand,
		})
	end

	-- Abgerundete Enden des Halbmonds
	for _, degrees in { START_DEG, STOP_DEG } do
		local center = origin * CFrame.new(polar(MIDDLE, degrees))
		Build.disc(ground, "TipSand", center * CFrame.new(0, -6.01, 0), 13, 16, SAND, Enum.Material.Sand)
		Build.disc(ground, "TipShore", center * CFrame.new(0, -6.41, 0), 16, 14, WET_SAND, Enum.Material.Sand)
	end

	-- Holzsteg vom Strand in die Lagune (Ende = Angelplatz "Dock")
	local dock = Build.model(model, "Dock")
	Build.part(dock, {
		name = "Deck",
		size = Vector3.new(31, 0.6, 8),
		cframe = origin * CFrame.new(-32.5, 2.3, 0),
		color = WOOD,
		material = Enum.Material.WoodPlanks,
	})
	for _, x in { -44, -38, -32, -26, -20, -17.4 } do
		for _, z in { -3.6, 3.6 } do
			Build.cylinderBetween(
				dock,
				"Post",
				origin:PointToWorldSpace(Vector3.new(x, -7, z)),
				origin:PointToWorldSpace(Vector3.new(x, 3.4, z)),
				0.9,
				DARK_WOOD,
				Enum.Material.Wood
			)
		end
	end
	for _, z in { -3.9, 3.9 } do
		Build.part(dock, {
			name = "Rail",
			size = Vector3.new(24, 0.35, 0.35),
			cframe = origin * CFrame.new(-34, 3.6, z),
			color = DARK_WOOD,
			material = Enum.Material.Wood,
		})
	end
	-- Laterne am Stegende
	Build.cylinderBetween(
		dock,
		"LanternPole",
		origin:PointToWorldSpace(Vector3.new(-17.6, 2.6, 3.2)),
		origin:PointToWorldSpace(Vector3.new(-17.6, 7.4, 3.2)),
		0.35,
		DARK_WOOD,
		Enum.Material.Wood
	)
	local lantern = Build.ball(
		dock,
		"Lantern",
		origin * CFrame.new(-17.6, 7.8, 3.2),
		0.9,
		Color3.fromRGB(255, 214, 120),
		Enum.Material.Neon,
		false
	)
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 214, 140)
	light.Range = 14
	light.Brightness = 1.2
	light.Parent = lantern

	-- Felszunge an der Südspitze (Ende = Angelplatz "Rock")
	local rock = Build.model(model, "RockTongue")
	Build.part(rock, {
		name = "Ridge",
		size = Vector3.new(34, 15.2, 10),
		cframe = origin * CFrame.new(56, -5.4, 47),
		color = ROCK,
		material = Enum.Material.Slate,
	})
	Build.part(rock, {
		name = "TipStone",
		size = Vector3.new(9, 1, 9),
		cframe = origin * CFrame.new(70, 1.9, 47) * CFrame.Angles(0, math.rad(12), 0),
		color = DARK_ROCK,
		material = Enum.Material.Slate,
	})
	local boulders: { { number } } = {
		{ 44, 1.0, 53, 6 },
		{ 50, 0.2, 41, 5 },
		{ 57, 0.8, 53.5, 5.5 },
		{ 63, 0.0, 40.5, 4.5 },
		{ 73, 0.2, 53, 4 },
		{ 76, -0.4, 42, 4.5 },
		{ 78, -1.0, 48, 3.5 },
	}
	for _, boulder in boulders do
		Build.ball(
			rock,
			"Boulder",
			origin * CFrame.new(boulder[1], boulder[2], boulder[3]),
			boulder[4],
			if boulder[4] > 5 then ROCK else DARK_ROCK,
			Enum.Material.Slate
		)
	end

	-- Korallen auf dem Lagunenboden (y = -6)
	local corals = Build.model(model, "Corals")
	local coralColors = {
		Color3.fromRGB(255, 105, 140),
		Color3.fromRGB(255, 150, 70),
		Color3.fromRGB(170, 104, 226),
		Color3.fromRGB(255, 220, 92),
	}
	local coralSpots: { { number } } = {
		{ -6, 10 },
		{ 8, -14 },
		{ -14, -20 },
		{ 15, 18 },
		{ 2, -4 },
		{ 24, 2 },
		{ -22, 15 },
		{ -8, 27 },
		{ 12, -28 },
		{ 28, -16 },
		{ -26, -6 },
	}
	for spotIndex, spot in coralSpots do
		local color = coralColors[(spotIndex - 1) % #coralColors + 1]
		local base = origin:PointToWorldSpace(Vector3.new(spot[1], -6, spot[2]))
		for branch = 0, 3 do
			local angle = math.rad(branch * 90 + spotIndex * 17)
			local tip = base
				+ Vector3.new(math.cos(angle) * 1.4, 2.4 + (branch % 2) * 1.2, math.sin(angle) * 1.4)
			Build.cylinderBetween(corals, "Coral", base, tip, 0.7, color, Enum.Material.SmoothPlastic, false)
			Build.ball(corals, "CoralTip", CFrame.new(tip), 0.9, color, Enum.Material.SmoothPlastic, false)
		end
	end

	-- Palmen auf dem Grasstreifen (neigen sich zur Lagune)
	for _, degrees in { 115, 155, 200, 240, 285 } do
		local base = origin:PointToWorldSpace(polar(64, degrees) + Vector3.new(0, 2.6, 0))
		local inward = -polar(1, degrees)
		Build.palm(decor, base, 13 + (degrees % 3), inward)
	end

	-- Ortsschild vor dem Spawn, Schrift zeigt zum Spawn
	local signBase = origin:PointToWorldSpace(Vector3.new(-51, 2, -8))
	local spawnPoint = origin:PointToWorldSpace(Vector3.new(-60, 2, 0))
	Build.cylinderBetween(
		decor,
		"SignPost",
		signBase,
		signBase + Vector3.new(0, 5, 0),
		0.5,
		DARK_WOOD,
		Enum.Material.Wood
	)
	Build.sign(
		decor,
		"PlaceSign",
		CFrame.lookAt(signBase + Vector3.new(0, 5.6, 0), spawnPoint + Vector3.new(0, 5.6, 0)),
		Vector3.new(8, 2.4, 0.4),
		"Korallenbucht"
	)

	-- Muscheln und Seesterne am Strand
	local shells: { { number } } =
		{ { -50, -14 }, { -47, 12 }, { -30, 38 }, { -28, -40 }, { 10, 50 }, { 12, -50 } }
	for shellIndex, shell in shells do
		Build.ball(
			decor,
			"Shell",
			origin * CFrame.new(shell[1], 2.1, shell[2]),
			0.8,
			if shellIndex % 2 == 0 then Color3.fromRGB(255, 190, 200) else Color3.fromRGB(255, 160, 90),
			Enum.Material.SmoothPlastic,
			false
		)
	end

	model.WorldPivot = origin
	return model
end
