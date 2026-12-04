--!strict
-- Angel-Werkzeuge. Eigenes Tool vorhanden (ServerStorage/Assets/Rods/<ToolId>, mit Part "Handle")?
-- Dann wird es geklont. Sonst wird eine Platzhalter-Angel aus Parts gebaut.
-- Die Spitze der Angel ist ein Attachment "RodTip" im Handle (für die Angelschnur).

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Assets = require(script.Parent.Assets)

local ROD_LENGTH = 6

local RodModels = {}

local function weldTo(handle: BasePart, part: BasePart, offset: CFrame)
	part.CFrame = handle.CFrame * offset
	part.Anchored = false
	part.CanCollide = false
	part.Massless = true
	part.Parent = handle
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = handle
	weld.Part1 = part
	weld.Parent = part
end

local function buildPlaceholder(def: Types.ToolDef): Tool
	local tool = Instance.new("Tool")
	tool.Name = def.displayName
	tool.CanBeDropped = false
	tool.RequiresHandle = true
	tool.ToolTip = def.description
	-- Griff am hinteren Ende, Angel zeigt nach vorne oben
	tool.Grip = CFrame.new(0, 0, ROD_LENGTH / 2 - 0.6) * CFrame.Angles(math.rad(-40), 0, 0)

	local handle = Instance.new("Part")
	handle.Name = "Handle"
	handle.Size = Vector3.new(0.22, 0.22, ROD_LENGTH)
	handle.Color = def.color
	handle.Material = Enum.Material.Wood
	handle.CanCollide = false
	handle.Massless = true
	handle.TopSurface = Enum.SurfaceType.Smooth
	handle.BottomSurface = Enum.SurfaceType.Smooth
	handle.Parent = tool

	local grip = Instance.new("Part")
	grip.Name = "GripWrap"
	grip.Size = Vector3.new(0.32, 0.32, 1.4)
	grip.Color = Color3.fromRGB(40, 40, 46)
	grip.Material = Enum.Material.Fabric
	weldTo(handle, grip, CFrame.new(0, 0, ROD_LENGTH / 2 - 0.8))

	local reel = Instance.new("Part")
	reel.Name = "Reel"
	reel.Shape = Enum.PartType.Cylinder
	reel.Size = Vector3.new(0.35, 0.7, 0.7)
	reel.Color = def.accentColor
	reel.Material = Enum.Material.Metal
	weldTo(handle, reel, CFrame.new(0, -0.42, ROD_LENGTH / 2 - 1.9))

	local tipBall = Instance.new("Part")
	tipBall.Name = "TipBall"
	tipBall.Shape = Enum.PartType.Ball
	tipBall.Size = Vector3.new(0.3, 0.3, 0.3)
	tipBall.Color = def.accentColor
	weldTo(handle, tipBall, CFrame.new(0, 0, -ROD_LENGTH / 2))

	local tip = Instance.new("Attachment")
	tip.Name = "RodTip"
	tip.Position = Vector3.new(0, 0, -ROD_LENGTH / 2)
	tip.Parent = handle

	return tool
end

function RodModels.create(def: Types.ToolDef): Tool
	local custom = Assets.find("Rods", def.id)
	local tool: Tool
	if custom and custom:IsA("Tool") then
		tool = custom:Clone() :: Tool
		tool.CanBeDropped = false
	else
		tool = buildPlaceholder(def)
	end
	tool:SetAttribute("ToolId", def.id)
	return tool
end

return RodModels
