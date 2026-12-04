--!strict
-- Platzhalter-Modell des Hafens mit Shop-Stand, Steg, Boot und Leuchtturm.
-- Nur Optik – die Ladentheke als Funktionspunkt kommt aus WorldLayout.luau.

local Build = require(script.Parent.Build)

local SAND = Color3.fromRGB(240, 218, 166)
local WET_SAND = Color3.fromRGB(214, 190, 140)
local GRASS = Color3.fromRGB(104, 186, 82)
local STONE = Color3.fromRGB(176, 170, 160)
local WOOD = Color3.fromRGB(156, 112, 72)
local DARK_WOOD = Color3.fromRGB(104, 72, 46)
local RED = Color3.fromRGB(222, 72, 72)
local WHITE = Color3.fromRGB(246, 246, 240)

return function(origin: CFrame): Model
	local model = Build.model(nil, "Harbor")
	local ground = Build.model(model, "Ground")
	local shop = Build.model(model, "ShopStall")
	local decor = Build.model(model, "Decor")

	local function at(x: number, y: number, z: number): CFrame
		return origin * CFrame.new(x, y, z)
	end
	local function point(x: number, y: number, z: number): Vector3
		return origin * Vector3.new(x, y, z)
	end

	-- Insel
	Build.disc(ground, "Shore", at(0, -3.4, 0), 46, 8, WET_SAND, Enum.Material.Sand)
	Build.disc(ground, "Sand", at(0, -3, 0), 42, 10, SAND, Enum.Material.Sand)
	Build.disc(ground, "Grass", at(0, 1.8, 6), 30, 1.2, GRASS, Enum.Material.Grass)
	Build.part(ground, {
		name = "Plaza",
		size = Vector3.new(26, 1, 22),
		cframe = at(0, 1.92, -4),
		color = STONE,
		material = Enum.Material.Cobblestone,
	})

	-- Shop-Stand (Theke zeigt nach Süden zum Spawn)
	Build.part(shop, {
		name = "BackWall",
		size = Vector3.new(16, 8, 1),
		cframe = at(0, 6.4, -12),
		color = WOOD,
		material = Enum.Material.WoodPlanks,
	})
	for _, x in { -7.5, 7.5 } do
		Build.part(shop, {
			name = "SideWall",
			size = Vector3.new(1, 8, 7),
			cframe = at(x, 6.4, -8.5),
			color = WOOD,
			material = Enum.Material.WoodPlanks,
		})
	end
	Build.part(shop, {
		name = "Counter",
		size = Vector3.new(14, 3.2, 2.5),
		cframe = at(0, 4.0, -5.5),
		color = Color3.fromRGB(196, 150, 100),
		material = Enum.Material.Wood,
	})
	Build.part(shop, {
		name = "CounterTop",
		size = Vector3.new(14.6, 0.4, 3),
		cframe = at(0, 5.8, -5.5),
		color = DARK_WOOD,
		material = Enum.Material.Wood,
	})
	-- Markise mit roten und weißen Streifen
	for stripe = 0, 7 do
		Build.part(shop, {
			name = "Awning",
			size = Vector3.new(2.1, 0.3, 9.5),
			cframe = at(-7.35 + stripe * 2.1, 11.2, -7.6) * CFrame.Angles(math.rad(-14), 0, 0),
			color = if stripe % 2 == 0 then RED else WHITE,
			material = Enum.Material.Fabric,
			canCollide = false,
		})
	end
	Build.sign(
		shop,
		"ShopSign",
		at(0, 9.3, -11.4) * CFrame.Angles(0, math.rad(180), 0),
		Vector3.new(10, 2.2, 0.4),
		"Hafen-Shop"
	)
	-- Angeln an der Rückwand (Deko)
	for rodIndex = 0, 3 do
		local x = -5 + rodIndex * 3.2
		Build.cylinderBetween(
			shop,
			"DisplayRod",
			point(x, 2.6, -11.2),
			point(x + 0.8, 9.5, -11.4),
			0.25,
			if rodIndex % 2 == 0 then Color3.fromRGB(255, 120, 140) else WOOD,
			Enum.Material.Wood,
			false
		)
	end
	-- Verkäufer (einfache Figur hinter der Theke)
	local keeper = Build.model(shop, "Shopkeeper")
	Build.part(keeper, {
		name = "Body",
		size = Vector3.new(2.2, 3, 1.4),
		cframe = at(0, 5.4, -8.6),
		color = Color3.fromRGB(60, 120, 200),
		material = Enum.Material.SmoothPlastic,
	})
	Build.ball(keeper, "Head", at(0, 7.7, -8.6), 1.7, Color3.fromRGB(255, 214, 170))
	Build.disc(keeper, "Hat", at(0, 8.6, -8.6), 1.3, 0.6, WHITE)
	Build.disc(keeper, "HatBrim", at(0, 8.3, -8.6), 1.8, 0.15, Color3.fromRGB(30, 60, 120))

	-- Steg nach Norden mit Boot
	Build.part(ground, {
		name = "Pier",
		size = Vector3.new(10, 0.6, 46),
		cframe = at(0, 2.3, -60),
		color = WOOD,
		material = Enum.Material.WoodPlanks,
	})
	for z = -40, -82, -7 do
		for _, x in { -4.6, 4.6 } do
			Build.cylinderBetween(
				decor,
				"PierPost",
				point(x, -7, z),
				point(x, 3.2, z),
				0.9,
				DARK_WOOD,
				Enum.Material.Wood
			)
		end
	end
	local boat = Build.model(decor, "Boat")
	Build.part(boat, {
		name = "Hull",
		size = Vector3.new(5, 2, 12),
		cframe = at(10, 0.4, -72),
		color = Color3.fromRGB(70, 130, 200),
		material = Enum.Material.WoodPlanks,
	})
	Build.wedge(boat, {
		name = "Bow",
		size = Vector3.new(5, 2, 4),
		cframe = at(10, 0.4, -80),
		color = Color3.fromRGB(70, 130, 200),
		material = Enum.Material.WoodPlanks,
	})
	Build.part(boat, {
		name = "Deck",
		size = Vector3.new(4.4, 0.3, 11.4),
		cframe = at(10, 1.45, -72),
		color = WOOD,
		material = Enum.Material.WoodPlanks,
	})
	Build.cylinderBetween(
		boat,
		"Mast",
		point(10, 1.5, -73),
		point(10, 12, -73),
		0.4,
		DARK_WOOD,
		Enum.Material.Wood
	)
	Build.part(boat, {
		name = "Sail",
		size = Vector3.new(0.2, 7, 5),
		cframe = at(10, 7.5, -71),
		color = WHITE,
		material = Enum.Material.Fabric,
		canCollide = false,
	})

	-- Leuchtturm
	local lighthouse = Build.model(decor, "Lighthouse")
	for level = 0, 4 do
		local radius = 4 - level * 0.4
		Build.disc(
			lighthouse,
			"Tower",
			at(26, 2.0 + level * 3.6 + 1.8, 18),
			radius,
			3.6,
			if level % 2 == 0 then WHITE else RED
		)
	end
	local lamp = Build.ball(
		lighthouse,
		"Lamp",
		at(26, 21.3, 18),
		2.6,
		Color3.fromRGB(255, 230, 140),
		Enum.Material.Neon,
		false
	)
	local lampLight = Instance.new("PointLight")
	lampLight.Range = 30
	lampLight.Brightness = 1.5
	lampLight.Color = Color3.fromRGB(255, 230, 160)
	lampLight.Parent = lamp
	Build.disc(lighthouse, "Roof", at(26, 23, 18), 2.2, 0.8, RED)

	-- Kisten und Fässer
	local crates: { { number } } = { { -9, -36 }, { -12, -33 }, { -9, -30.5 }, { 13, -24 } }
	for _, crate in crates do
		Build.part(decor, {
			name = "Crate",
			size = Vector3.new(3, 3, 3),
			cframe = at(crate[1], 3.5, crate[2]) * CFrame.Angles(0, math.rad(crate[1] * 7), 0),
			color = Color3.fromRGB(176, 128, 78),
			material = Enum.Material.WoodPlanks,
		})
	end
	local barrels: { { number } } = { { 12, -8 }, { 13.5, -5.5 }, { -13, -9 } }
	for _, barrel in barrels do
		Build.disc(
			decor,
			"Barrel",
			at(barrel[1], 3.8, barrel[2]),
			1.3,
			3.2,
			Color3.fromRGB(130, 90, 56),
			Enum.Material.Wood
		)
	end

	-- Palmen
	Build.palm(decor, point(-24, 2.4, 16), 12, Vector3.new(-1, 0, 0.4))
	Build.palm(decor, point(18, 2.4, 28), 11, Vector3.new(0.5, 0, 1))

	model.WorldPivot = origin
	return model
end
