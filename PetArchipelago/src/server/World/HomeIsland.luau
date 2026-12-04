--!strict
-- Platzhalter-Modell einer Heimatinsel (eine pro Spieler).
-- Die Gehege liegen auf den Pet-Plätzen aus WorldLayout.homeIslands.petSlots.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local WorldLayout = require(Shared.Config.WorldLayout)
local Build = require(script.Parent.Build)

local SAND = Color3.fromRGB(240, 218, 166)
local WET_SAND = Color3.fromRGB(214, 190, 140)
local GRASS = Color3.fromRGB(104, 186, 82)
local PEN_FLOOR = Color3.fromRGB(250, 236, 196)
local WOOD = Color3.fromRGB(156, 112, 72)
local DARK_WOOD = Color3.fromRGB(104, 72, 46)
local ROOF = Color3.fromRGB(64, 150, 190)

return function(origin: CFrame): Model
	local layout = WorldLayout.homeIslands
	local model = Build.model(nil, "HomeIsland")
	local ground = Build.model(model, "Ground")
	local pens = Build.model(model, "Pens")
	local decor = Build.model(model, "Decor")

	local function at(x: number, y: number, z: number): CFrame
		return origin * CFrame.new(x, y, z)
	end
	local function point(x: number, y: number, z: number): Vector3
		return origin * Vector3.new(x, y, z)
	end

	Build.disc(ground, "Shore", at(0, -3.4, 0), 39, 8, WET_SAND, Enum.Material.Sand)
	Build.disc(ground, "Sand", at(0, -3, 0), 35, 10, SAND, Enum.Material.Sand)
	Build.disc(ground, "Grass", at(0, 2.0, 0), 31, 1.2, GRASS, Enum.Material.Grass)

	-- Gehege je Pet-Platz: heller Boden, Zaunpfosten, Nummernschild
	for slotIndex, slot in layout.petSlots do
		local center = slot.position
		Build.disc(
			pens,
			`PenFloor{slotIndex}`,
			at(center.X, 2.62, center.Z),
			slot.radius + 0.6,
			0.1,
			PEN_FLOOR,
			Enum.Material.Sand
		)
		local postCount = 12
		for postIndex = 0, postCount - 1 do
			local angle = math.rad(postIndex * 360 / postCount)
			-- Lücke vorne als Eingang
			if postIndex ~= 3 then
				local x = center.X + math.cos(angle) * (slot.radius + 1)
				local z = center.Z + math.sin(angle) * (slot.radius + 1)
				Build.cylinderBetween(
					pens,
					"FencePost",
					point(x, 2.6, z),
					point(x, 4.4, z),
					0.35,
					WOOD,
					Enum.Material.Wood
				)
			end
		end
		local signBase = point(center.X + slot.radius + 1.6, 2.6, center.Z + 1.5)
		Build.cylinderBetween(
			pens,
			"SlotSignPost",
			signBase,
			signBase + Vector3.new(0, 3, 0),
			0.3,
			DARK_WOOD,
			Enum.Material.Wood
		)
		Build.sign(
			pens,
			`SlotSign{slotIndex}`,
			CFrame.lookAt(signBase + Vector3.new(0, 3.4, 0), point(0, 6, layout.spawn.position.Z)),
			Vector3.new(2.6, 1.3, 0.25),
			`Platz {slotIndex}`
		)
	end

	-- Hütte
	local hut = Build.model(decor, "Hut")
	Build.part(hut, {
		name = "Walls",
		size = Vector3.new(8, 6, 8),
		cframe = at(-18, 5.6, -17),
		color = WOOD,
		material = Enum.Material.WoodPlanks,
	})
	Build.part(hut, {
		name = "Door",
		size = Vector3.new(2.4, 4, 0.2),
		cframe = at(-18, 4.6, -12.9),
		color = DARK_WOOD,
		material = Enum.Material.Wood,
	})
	for _, side in { -1, 1 } do
		Build.wedge(hut, {
			name = "Roof",
			size = Vector3.new(9, 3, 4.6),
			cframe = at(-18, 10.1, -17 + side * 2.3)
				* CFrame.Angles(0, if side > 0 then math.rad(180) else 0, 0),
			color = ROOF,
			material = Enum.Material.SmoothPlastic,
		})
	end

	Build.palm(decor, point(21, 2.6, -17), 12, Vector3.new(0.4, 0, -1))
	Build.palm(decor, point(-26, 2.6, 9), 11, Vector3.new(-1, 0, 0.3))

	-- Willkommensschild neben dem Spawn
	local sign = layout.sign
	local signBase = point(sign.X, 2.6, sign.Z)
	Build.cylinderBetween(
		decor,
		"SignPost",
		signBase,
		signBase + Vector3.new(0, 4.5, 0),
		0.45,
		DARK_WOOD,
		Enum.Material.Wood
	)
	Build.sign(
		decor,
		"WelcomeSign",
		CFrame.lookAt(
			signBase + Vector3.new(0, 5, 0),
			point(layout.spawn.position.X, 5, layout.spawn.position.Z + 6)
		),
		Vector3.new(6, 2, 0.35),
		"Willkommen!"
	)

	model.WorldPivot = origin
	return model
end
