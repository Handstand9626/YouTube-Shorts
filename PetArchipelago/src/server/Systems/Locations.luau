--!strict
-- Feste Orte (Korallenbucht, Hafen-Shop): baut beim Start Modelle, Wasser und Funktionspunkte und
-- beantwortet Fragen wie "Steht der Spieler an einem Angelplatz?".
--
--   Workspace/World/<Ort>/Visual   sichtbares Modell (Platzhalter oder ServerStorage/Assets/Locations/<Ort>)
--   Workspace/World/<Ort>/Points   Funktionspunkte aus WorldLayout.luau (unsichtbar)

local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local WorldLayout = require(Shared.Config.WorldLayout)
local ZoneConfig = require(Shared.Config.ZoneConfig)
local ShopConfig = require(Shared.Config.ShopConfig)
local FishingConfig = require(Shared.Config.FishingConfig)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)
local LootTable = require(Shared.Logic.LootTable)

local Guard = require(script.Parent.Parent.Logic.Guard)
local WorldFolder = script.Parent.Parent.World
local Assets = require(WorldFolder.Assets)
local Build = require(WorldFolder.Build)
local Environment = require(WorldFolder.Environment)
local Points = require(WorldFolder.Points)
local CoralBay = require(WorldFolder.CoralBay)
local Harbor = require(WorldFolder.Harbor)

export type SpotInfo = {
	id: string,
	zoneId: string,
	locationId: string,
	position: Vector3, -- Weltkoordinaten, Bodenhöhe
	radius: number,
	castDirection: Vector3, -- waagerecht, Länge 1
}

type Placeholder = {
	build: (origin: CFrame) -> Model,
	-- Sandbänke passend zum Platzhalter (entfallen bei eigenem Modell)
	shelves: { Environment.Shelf },
}

local PLACEHOLDERS: { [string]: Placeholder } = {
	CoralBay = {
		build = CoralBay,
		shelves = {
			{ radius = 96, top = -12 },
			{ radius = 66, top = -6.5 }, -- flache Lagune
		},
	},
	Harbor = {
		build = Harbor,
		shelves = { { radius = 62, top = -8 } },
	},
}

-- Markiert Instanzen, die dieses Spiel selbst angelegt hat
local OWN_ATTRIBUTE = "PetArchipelago"

local Locations = {}

local spots: { SpotInfo } = {}
local spotsById: { [string]: SpotInfo } = {}
local spawnCFrames: { [string]: CFrame } = {}
local shopCounters: { [string]: Vector3 } = {}
local worldRoot: Folder? = nil

-- Ordner Workspace/World (wird auch von HomeIslands genutzt)
function Locations.root(): Folder
	local existing = worldRoot
	if existing then
		return existing
	end
	local folder = Build.folder(Workspace, "World")
	folder:SetAttribute(OWN_ATTRIBUTE, true)
	worldRoot = folder
	return folder
end

-- Entfernt Reste der Studio-Vorlage, die die Inseln verdecken würden (nur zur Laufzeit).
local function removeTemplateLeftovers()
	local baseplate = Workspace:FindFirstChild("Baseplate")
	if baseplate and baseplate:IsA("BasePart") then
		baseplate:Destroy()
	end
	for _, descendant in Workspace:GetDescendants() do
		if descendant:IsA("SpawnLocation") and descendant:GetAttribute(OWN_ATTRIBUTE) == nil then
			if descendant.Parent == Workspace and descendant.Name == "SpawnLocation" then
				descendant:Destroy()
			else
				descendant.Enabled = false
			end
		end
	end
end

local function createStartSpawn(parent: Instance, cframe: CFrame)
	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "StartSpawn"
	spawn.Anchored = true
	spawn.Size = Vector3.new(6, 1, 6)
	-- Oberkante auf Bodenhöhe, unsichtbar und ohne Kollision (man steht auf der Insel)
	spawn.CFrame = cframe * CFrame.new(0, -0.5, 0)
	spawn.Transparency = 1
	spawn.CanCollide = false
	spawn.CanQuery = false
	spawn.CanTouch = false
	spawn.Neutral = true
	spawn.Duration = 0
	spawn:SetAttribute(OWN_ATTRIBUTE, true)
	spawn.Parent = parent
end

local function addShopPrompt(part: BasePart, shopId: string)
	local shop = ShopConfig.shops[shopId]
	local attachment = Instance.new("Attachment")
	attachment.Name = "PromptAttachment"
	attachment.Position = Vector3.new(0, 3, 0)
	attachment.Parent = part
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "ShopPrompt"
	prompt.ActionText = "Shop öffnen"
	prompt.ObjectText = if shop then shop.displayName else shopId
	prompt.KeyboardKeyCode = Enum.KeyCode.E
	prompt.HoldDuration = 0
	prompt.MaxActivationDistance = 14
	prompt.RequiresLineOfSight = false
	prompt:SetAttribute("OpensShop", shopId)
	prompt.Parent = attachment
end

local function buildLocation(location: WorldLayout.LocationDef, parent: Instance)
	local folder = Build.folder(parent, location.id)
	local placeholder = PLACEHOLDERS[location.id]
	local custom = Assets.findModel("Locations", location.id)

	local visual: Model? = nil
	if custom then
		local clone = custom:Clone() :: Model
		clone:PivotTo(location.origin)
		visual = clone
	elseif placeholder then
		visual = placeholder.build(location.origin)
	else
		warn(
			`[Locations] Kein Modell für {location.id}: lege ServerStorage/Assets/Locations/{location.id} an.`
		)
	end
	if visual then
		visual.Name = "Visual"
		visual.Parent = folder
	end

	local shelves = if custom == nil and placeholder then placeholder.shelves else nil
	Environment.fillWater(location.origin, location.waterHalfSize, shelves)
	Environment.boundary(folder, location.origin, location.waterHalfSize)

	local points = Build.folder(folder, "Points")
	local spawnCFrame = WorldLayout.spawnCFrame(location.origin, location.spawn)
	spawnCFrames[location.id] = spawnCFrame
	Points.marker(points, "Spawn", "Spawn", spawnCFrame)

	for _, spotDef in location.fishingSpots do
		local zone = ZoneConfig[spotDef.zoneId]
		if zone == nil then
			warn(`[Locations] Angelplatz {spotDef.id}: Zone {spotDef.zoneId} fehlt in ZoneConfig.`)
		end
		local position = WorldLayout.toWorld(location.origin, spotDef.position)
		local direction = location.origin:VectorToWorldSpace(spotDef.castDirection)
		direction = Vector3.new(direction.X, 0, direction.Z)
		direction = if direction.Magnitude > 0.001 then direction.Unit else Vector3.new(1, 0, 0)

		local info: SpotInfo = {
			id = spotDef.id,
			zoneId = spotDef.zoneId,
			locationId = location.id,
			position = position,
			radius = spotDef.radius,
			castDirection = direction,
		}
		table.insert(spots, info)
		spotsById[spotDef.id] = info

		local part = Points.area(points, `FishingSpot_{spotDef.id}`, "FishingSpot", position, spotDef.radius)
		part:SetAttribute("SpotId", spotDef.id)
		part:SetAttribute("ZoneId", spotDef.zoneId)
		part:SetAttribute("LocationId", location.id)
		part:SetAttribute("SpotPosition", position)
		part:SetAttribute("CastDirection", direction)
		CollectionService:AddTag(part, "FishingSpot")
	end

	for _, counterDef in location.shopCounters do
		if ShopConfig.shops[counterDef.shopId] == nil then
			warn(`[Locations] Ladentheke: Shop {counterDef.shopId} fehlt in ShopConfig.`)
		end
		local position = WorldLayout.toWorld(location.origin, counterDef.position)
		shopCounters[counterDef.shopId] = position
		local part =
			Points.marker(points, `ShopCounter_{counterDef.shopId}`, "ShopCounter", CFrame.new(position))
		part:SetAttribute("ShopId", counterDef.shopId)
		CollectionService:AddTag(part, "ShopCounter")
		addShopPrompt(part, counterDef.shopId)
	end
end

local function checkConfig()
	for _, problem in LootTable.validateZones(ZoneConfig, PetConfig, RarityConfig) do
		warn(`[Config] {problem}`)
	end
	if WorldLayout.locations[WorldLayout.startLocationId] == nil then
		warn(`[Config] startLocationId {WorldLayout.startLocationId} fehlt in WorldLayout.locations.`)
	end
end

-- Angelplatz an dieser Position (Weltkoordinaten der HumanoidRootPart) oder nil
function Locations.findSpotAt(position: Vector3): SpotInfo?
	for _, spot in spots do
		if
			Guard.withinHorizontal(position, spot.position, spot.radius, FishingConfig.maxHeightDifference)
		then
			return spot
		end
	end
	return nil
end

function Locations.getSpot(spotId: string): SpotInfo?
	return spotsById[spotId]
end

function Locations.spawnCFrame(locationId: string): CFrame?
	return spawnCFrames[locationId]
end

function Locations.shopCounter(shopId: string): Vector3?
	return shopCounters[shopId]
end

function Locations.init()
	checkConfig()
	removeTemplateLeftovers()
	if WorldLayout.applyEnvironment then
		Environment.applyLighting()
	end

	local root = Locations.root()
	local ids: { string } = {}
	for id in WorldLayout.locations do
		table.insert(ids, id)
	end
	table.sort(ids)
	for _, id in ids do
		buildLocation(WorldLayout.locations[id], root)
	end

	local start = spawnCFrames[WorldLayout.startLocationId]
	if start then
		createStartSpawn(root, start)
	end
end

return Locations
