--!strict
-- Heimatinseln: Jeder Spieler bekommt beim Betreten eine eigene Parzelle mit Insel.
-- Dort erscheinen nur seine aktiven Pets. Beim Verlassen wird die Parzelle wieder frei.
--
--   Workspace/World/HomeIslands/Plot_<n>/Visual   Insel (Platzhalter oder Assets/Locations/HomeIsland)
--   Workspace/World/HomeIslands/Plot_<n>/Points   Spawn, PetSlot1..3, Sign (aus WorldLayout.homeIslands)
--   Workspace/World/HomeIslands/Plot_<n>/Pets     Pet-Modelle (verwaltet von Pets.luau)

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local WorldLayout = require(Shared.Config.WorldLayout)

local WorldFolder = script.Parent.Parent.World
local Assets = require(WorldFolder.Assets)
local Build = require(WorldFolder.Build)
local Environment = require(WorldFolder.Environment)
local Points = require(WorldFolder.Points)
local HomeIsland = require(WorldFolder.HomeIsland)
local Locations = require(script.Parent.Locations)

-- Sandbank passend zur Platzhalter-Insel (entfällt bei eigenem Modell)
local PLACEHOLDER_SHELVES: { Environment.Shelf } = { { radius = 48, top = -8 } }

export type SlotInfo = {
	index: number,
	center: Vector3, -- Weltkoordinaten, Bodenhöhe
	radius: number,
}

export type Plot = {
	index: number,
	owner: Player,
	origin: CFrame,
	model: Model,
	petsFolder: Folder,
	spawn: CFrame,
	slots: { SlotInfo },
}

local HomeIslands = {}

local plots: { [Player]: Plot } = {}
local usedIndices: { [number]: Player } = {}
local waterReady: { [number]: boolean } = {}
local container: Folder? = nil

local function getContainer(): Folder
	local existing = container
	if existing then
		return existing
	end
	local folder = Build.folder(Locations.root(), "HomeIslands")
	container = folder
	return folder
end

local function freeIndex(): number
	local index = 1
	while usedIndices[index] do
		index += 1
	end
	return index
end

local function addOwnerSign(points: Instance, position: Vector3, player: Player)
	local anchor = Points.marker(points, "Sign", "Sign", CFrame.new(position))
	local billboard = Instance.new("BillboardGui")
	billboard.Name = "OwnerSign"
	billboard.Size = UDim2.fromScale(12, 2.6)
	billboard.StudsOffset = Vector3.new(0, 9, 0)
	billboard.MaxDistance = 180
	billboard.LightInfluence = 0
	billboard.Parent = anchor

	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundColor3 = Color3.fromRGB(20, 60, 80)
	label.BackgroundTransparency = 0.25
	label.TextColor3 = Color3.new(1, 1, 1)
	label.TextScaled = true
	label.Font = Enum.Font.FredokaOne
	label.Text = `Insel von {player.DisplayName}`
	label.Parent = billboard
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0.3, 0)
	corner.Parent = label
	local padding = Instance.new("UIPadding")
	padding.PaddingLeft = UDim.new(0.05, 0)
	padding.PaddingRight = UDim.new(0.05, 0)
	padding.PaddingTop = UDim.new(0.1, 0)
	padding.PaddingBottom = UDim.new(0.1, 0)
	padding.Parent = label
end

local function createPlot(player: Player): Plot
	local layout = WorldLayout.homeIslands
	local index = freeIndex()
	usedIndices[index] = player
	local origin = WorldLayout.plotOrigin(index)

	local model = Instance.new("Model")
	model.Name = `Plot_{index}`
	model:SetAttribute("OwnerUserId", player.UserId)
	model:SetAttribute("PlotIndex", index)

	local custom = Assets.findModel("Locations", "HomeIsland")
	local visual: Model
	if custom then
		visual = custom:Clone() :: Model
		visual:PivotTo(origin)
	else
		visual = HomeIsland(origin)
	end
	visual.Name = "Visual"
	visual.Parent = model

	local points = Build.folder(model, "Points")
	local spawn = WorldLayout.spawnCFrame(origin, layout.spawn)
	Points.marker(points, "Spawn", "Spawn", spawn)

	local slots: { SlotInfo } = {}
	for slotIndex, slotDef in layout.petSlots do
		local center = WorldLayout.toWorld(origin, slotDef.position)
		local part = Points.area(points, `PetSlot{slotIndex}`, "PetSlot", center, slotDef.radius)
		part:SetAttribute("SlotIndex", slotIndex)
		table.insert(slots, { index = slotIndex, center = center, radius = slotDef.radius })
	end
	addOwnerSign(points, WorldLayout.toWorld(origin, layout.sign), player)

	local petsFolder = Build.folder(model, "Pets")
	Environment.boundary(model, origin, layout.waterHalfSize)
	model.WorldPivot = origin

	-- Wasser bleibt nach dem Verlassen erhalten und wird für den nächsten Besitzer wiederverwendet
	if not waterReady[index] then
		waterReady[index] = true
		Environment.fillWater(
			origin,
			layout.waterHalfSize,
			if custom == nil then PLACEHOLDER_SHELVES else nil
		)
	end

	model.Parent = getContainer()

	local plot: Plot = {
		index = index,
		owner = player,
		origin = origin,
		model = model,
		petsFolder = petsFolder,
		spawn = spawn,
		slots = slots,
	}
	plots[player] = plot
	return plot
end

-- Parzelle des Spielers; wird bei Bedarf angelegt. nil, wenn der Spieler das Spiel verlässt.
function HomeIslands.ensure(player: Player): Plot?
	local existing = plots[player]
	if existing then
		return existing
	end
	if player.Parent ~= Players then
		return nil
	end
	return createPlot(player)
end

function HomeIslands.get(player: Player): Plot?
	return plots[player]
end

local function release(player: Player)
	local plot = plots[player]
	if plot == nil then
		return
	end
	plots[player] = nil
	usedIndices[plot.index] = nil
	plot.model:Destroy()
end

function HomeIslands.init()
	getContainer()
	Players.PlayerRemoving:Connect(release)
end

function HomeIslands.start()
	Players.PlayerAdded:Connect(function(player: Player)
		HomeIslands.ensure(player)
	end)
	for _, player in Players:GetPlayers() do
		HomeIslands.ensure(player)
	end
end

return HomeIslands
