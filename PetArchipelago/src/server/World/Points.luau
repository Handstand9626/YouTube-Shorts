--!strict
-- Funktionspunkte: unsichtbare Parts, deren Position und Attribute die Spiellogik nutzt.
-- Sie sind bewusst von den sichtbaren Modellen getrennt (Ordner "Points" statt "Visual").
-- Mit WorldLayout.showDebugPoints = true werden sie halbtransparent angezeigt.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local WorldLayout = require(Shared.Config.WorldLayout)
local Build = require(script.Parent.Build)

export type PointKind = "Spawn" | "FishingSpot" | "ShopCounter" | "PetSlot" | "Sign"

local COLORS: { [PointKind]: Color3 } = {
	Spawn = Color3.fromRGB(80, 220, 120),
	FishingSpot = Color3.fromRGB(60, 170, 255),
	ShopCounter = Color3.fromRGB(255, 200, 60),
	PetSlot = Color3.fromRGB(255, 120, 200),
	Sign = Color3.fromRGB(255, 255, 255),
}

local Points = {}

local function finish(part: Part, kind: PointKind): Part
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	part.Material = Enum.Material.Neon
	part.Transparency = if WorldLayout.showDebugPoints then 0.6 else 1
	part:SetAttribute("PointKind", kind)
	return part
end

-- Kleiner Würfel an position (Weltkoordinaten), optional mit Blickrichtung.
function Points.marker(parent: Instance, name: string, kind: PointKind, cframe: CFrame): Part
	local part = Build.part(parent, {
		name = name,
		size = Vector3.new(1, 1, 1),
		cframe = cframe,
		color = COLORS[kind],
	})
	return finish(part, kind)
end

-- Flache Scheibe für Bereiche mit Radius (Angelplatz, Pet-Platz). Mittelpunkt auf Bodenhöhe.
function Points.area(parent: Instance, name: string, kind: PointKind, center: Vector3, radius: number): Part
	local part = Build.disc(parent, name, CFrame.new(center), radius, 0.2, COLORS[kind])
	part:SetAttribute("Radius", radius)
	return finish(part, kind)
end

return Points
