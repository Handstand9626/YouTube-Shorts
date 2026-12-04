--!strict
-- Markiert die Angelplätze: leuchtender Ring am Boden und ein Schild mit Name und Seltenheits-Bonus.
-- Rein lokal; die Positionen kommen aus den Funktionspunkten des Servers (Spots).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Format = require(Shared.Logic.Format)
local ZoneConfig = require(Shared.Config.ZoneConfig)

local Theme = require(script.Parent.Parent.UI.Theme)
local Spots = require(script.Parent.Spots)

type Marker = {
	spot: Spots.SpotView,
	ring: Part,
	sign: Part,
}

local player = Players.LocalPlayer

local WorldMarkers = {}

local markers: { [string]: Marker } = {}
local folder: Folder? = nil

local function getFolder(): Folder
	local existing = folder
	if existing and existing.Parent then
		return existing
	end
	local created = Instance.new("Folder")
	created.Name = "LocalMarkers"
	created.Parent = Workspace
	folder = created
	return created
end

local function bonusText(zoneId: string): string
	local zone = ZoneConfig[zoneId]
	if zone == nil then
		return ""
	end
	if zone.rarityMultiplier > 1 then
		return `Seltene & epische Pets {Format.multiplier(zone.rarityMultiplier)}`
	end
	return "Normale Fangchancen"
end

local function createMarker(spot: Spots.SpotView)
	if markers[spot.id] then
		return
	end
	local parent = getFolder()

	local ring = Instance.new("Part")
	ring.Name = `SpotRing_{spot.id}`
	ring.Shape = Enum.PartType.Cylinder
	ring.Size = Vector3.new(0.12, spot.radius * 2, spot.radius * 2)
	ring.CFrame = CFrame.new(spot.position + Vector3.new(0, 0.08, 0)) * CFrame.Angles(0, 0, math.rad(90))
	ring.Color = Theme.colors.accent
	ring.Material = Enum.Material.Neon
	ring.Transparency = 0.7
	ring.Anchored = true
	ring.CanCollide = false
	ring.CanQuery = false
	ring.CanTouch = false
	ring.CastShadow = false
	ring.Parent = parent

	local sign = Instance.new("Part")
	sign.Name = `SpotSign_{spot.id}`
	sign.Size = Vector3.new(0.2, 0.2, 0.2)
	sign.CFrame = CFrame.new(spot.position + Vector3.new(0, 6, 0))
	sign.Transparency = 1
	sign.Anchored = true
	sign.CanCollide = false
	sign.CanQuery = false
	sign.CanTouch = false
	sign.Parent = parent

	local billboard = Instance.new("BillboardGui")
	billboard.Size = UDim2.fromScale(9, 2.6)
	billboard.MaxDistance = 220
	billboard.LightInfluence = 0
	billboard.Parent = sign
	local zone = ZoneConfig[spot.zoneId]
	local title = Instance.new("TextLabel")
	title.Size = UDim2.fromScale(1, 0.58)
	title.BackgroundTransparency = 1
	title.Text = `🎣 {if zone then zone.displayName else "Angelplatz"}`
	title.TextColor3 = Theme.colors.text
	title.TextScaled = true
	title.Font = Theme.headingFont
	title.Parent = billboard
	local subtitle = Instance.new("TextLabel")
	subtitle.Size = UDim2.fromScale(1, 0.42)
	subtitle.Position = UDim2.fromScale(0, 0.58)
	subtitle.BackgroundTransparency = 1
	subtitle.Text = bonusText(spot.zoneId)
	subtitle.TextColor3 = Theme.colors.gold
	subtitle.TextScaled = true
	subtitle.Font = Theme.boldFont
	subtitle.Parent = billboard
	for _, label in { title, subtitle } do
		local stroke = Instance.new("UIStroke")
		stroke.Thickness = 2
		stroke.Color = Color3.new(0, 0, 0)
		stroke.Transparency = 0.3
		stroke.Parent = label
	end

	markers[spot.id] = { spot = spot, ring = ring, sign = sign }
end

local function removeMarker(spot: Spots.SpotView)
	local marker = markers[spot.id]
	if marker then
		markers[spot.id] = nil
		marker.ring:Destroy()
		marker.sign:Destroy()
	end
end

function WorldMarkers.init()
	Spots.added.connect(createMarker)
	Spots.removed.connect(removeMarker)
end

function WorldMarkers.start()
	for _, spot in Spots.all() do
		createMarker(spot)
	end
	-- Ring leuchtet stärker, solange man darin steht
	RunService.Heartbeat:Connect(function()
		local character = player.Character
		local root = character and character:FindFirstChild("HumanoidRootPart")
		local inside = if root and root:IsA("BasePart") then Spots.at(root.Position) else nil
		local pulse = 0.25 + math.sin(os.clock() * 4) * 0.1
		for id, marker in markers do
			marker.ring.Transparency = if inside and inside.id == id then pulse else 0.7
		end
	end)
end

return WorldMarkers
