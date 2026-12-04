--!strict
-- Wasser, Meeresboden, unsichtbare Begrenzung und Licht.
-- Das Wasser ist Terrain-Wasser (türkis), damit man schwimmen kann und Wellen sieht.

local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local WorldLayout = require(Shared.Config.WorldLayout)
local Build = require(script.Parent.Build)

local WATER_DEPTH = 24
local SEABED_THICKNESS = 4
local WALL_HEIGHT = 80
local WALL_THICKNESS = 2

-- Sandbank um eine Insel: Zylinder mit Radius radius, Oberkante top (Weltkoordinate Y)
export type Shelf = {
	radius: number,
	top: number,
}

local Environment = {}

function Environment.applyLighting()
	Lighting.ClockTime = 14.2
	Lighting.Brightness = 2.2
	Lighting.Ambient = Color3.fromRGB(92, 98, 112)
	Lighting.OutdoorAmbient = Color3.fromRGB(150, 160, 172)
	Lighting.EnvironmentDiffuseScale = 0.6
	Lighting.EnvironmentSpecularScale = 0.6
	Lighting.GlobalShadows = true

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
	atmosphere.Parent = Lighting
	atmosphere.Density = 0.24
	atmosphere.Offset = 0.12
	atmosphere.Color = Color3.fromRGB(199, 232, 245)
	atmosphere.Decay = Color3.fromRGB(120, 190, 215)
	atmosphere.Glare = 0.15
	atmosphere.Haze = 0.8

	local terrain = Workspace.Terrain
	terrain.WaterColor = Color3.fromRGB(28, 190, 186)
	terrain.WaterTransparency = 0.55
	terrain.WaterReflectance = 0.35
	terrain.WaterWaveSize = 0.12
	terrain.WaterWaveSpeed = 8
	terrain:SetMaterialColor(Enum.Material.Sand, Color3.fromRGB(236, 214, 160))
end

-- Füllt ein quadratisches Wasserbecken um origin (halbe Kantenlänge halfSize) mit Sandboden.
-- shelves: optionale Sandbänke (z. B. die flache Lagune der Korallenbucht).
function Environment.fillWater(origin: CFrame, halfSize: number, shelves: { Shelf }?)
	local terrain = Workspace.Terrain
	local level = WorldLayout.waterLevel
	local size = halfSize * 2
	local center = origin.Position
	local bottom = level - WATER_DEPTH

	terrain:FillBlock(
		CFrame.new(center.X, level - WATER_DEPTH / 2, center.Z),
		Vector3.new(size, WATER_DEPTH, size),
		Enum.Material.Water
	)
	terrain:FillBlock(
		CFrame.new(center.X, bottom - SEABED_THICKNESS / 2, center.Z),
		Vector3.new(size, SEABED_THICKNESS, size),
		Enum.Material.Sand
	)
	if shelves then
		for _, shelf in shelves do
			local height = shelf.top - bottom
			if height > 0 then
				terrain:FillCylinder(
					CFrame.new(center.X, bottom + height / 2, center.Z),
					height,
					shelf.radius,
					Enum.Material.Sand
				)
			end
		end
	end
end

-- Unsichtbare Wände am Rand des Wasserbeckens, damit niemand ins Leere schwimmt.
function Environment.boundary(parent: Instance, origin: CFrame, halfSize: number): Folder
	local folder = Build.folder(parent, "Boundary")
	local center = origin.Position
	local y = WorldLayout.waterLevel
	local length = halfSize * 2 + WALL_THICKNESS * 2
	local sides: { { Vector3 } } = {
		{
			Vector3.new(halfSize + WALL_THICKNESS / 2, 0, 0),
			Vector3.new(WALL_THICKNESS, WALL_HEIGHT, length),
		},
		{
			Vector3.new(-halfSize - WALL_THICKNESS / 2, 0, 0),
			Vector3.new(WALL_THICKNESS, WALL_HEIGHT, length),
		},
		{
			Vector3.new(0, 0, halfSize + WALL_THICKNESS / 2),
			Vector3.new(length, WALL_HEIGHT, WALL_THICKNESS),
		},
		{
			Vector3.new(0, 0, -halfSize - WALL_THICKNESS / 2),
			Vector3.new(length, WALL_HEIGHT, WALL_THICKNESS),
		},
	}
	for _, side in sides do
		local wall = Build.part(folder, {
			name = "Wall",
			size = side[2],
			cframe = CFrame.new(center.X + side[1].X, y, center.Z + side[1].Z),
			color = Color3.new(1, 1, 1),
			transparency = 1,
			castShadow = false,
		})
		wall.CanQuery = false
		wall.CanTouch = false
	end
	return folder
end

return Environment
