--!strict
-- Liest die Angelplätze (Funktionspunkte mit Tag "FishingSpot") für Anzeige und Auswerfen-Knopf.
-- Ob wirklich geangelt werden darf, entscheidet allein der Server.

local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local FishingConfig = require(Shared.Config.FishingConfig)
local Signal = require(Shared.Util.Signal)

export type SpotView = {
	id: string,
	zoneId: string,
	position: Vector3,
	radius: number,
	castDirection: Vector3,
	part: BasePart,
}

local TAG = "FishingSpot"

local Spots = {}

Spots.added = Signal.new() :: Signal.Signal<SpotView>
Spots.removed = Signal.new() :: Signal.Signal<SpotView>

local spots: { [Instance]: SpotView } = {}

local function read(instance: Instance): SpotView?
	if not instance:IsA("BasePart") then
		return nil
	end
	local id = instance:GetAttribute("SpotId")
	local zoneId = instance:GetAttribute("ZoneId")
	local position = instance:GetAttribute("SpotPosition")
	local radius = instance:GetAttribute("Radius")
	local direction = instance:GetAttribute("CastDirection")
	if
		typeof(id) ~= "string"
		or typeof(zoneId) ~= "string"
		or typeof(position) ~= "Vector3"
		or typeof(radius) ~= "number"
		or typeof(direction) ~= "Vector3"
	then
		return nil
	end
	return {
		id = id,
		zoneId = zoneId,
		position = position,
		radius = radius,
		castDirection = direction,
		part = instance,
	}
end

local function onAdded(instance: Instance)
	if spots[instance] then
		return
	end
	local spot = read(instance)
	if spot then
		spots[instance] = spot
		Spots.added.fire(spot)
	end
end

local function onRemoved(instance: Instance)
	local spot = spots[instance]
	if spot then
		spots[instance] = nil
		Spots.removed.fire(spot)
	end
end

function Spots.all(): { SpotView }
	local list: { SpotView } = {}
	for _, spot in spots do
		table.insert(list, spot)
	end
	return list
end

-- Angelplatz an dieser Position (HumanoidRootPart) – gleiche Regel wie auf dem Server
function Spots.at(position: Vector3): SpotView?
	for _, spot in spots do
		local dx = position.X - spot.position.X
		local dz = position.Z - spot.position.Z
		if
			dx * dx + dz * dz <= spot.radius * spot.radius
			and math.abs(position.Y - spot.position.Y) <= FishingConfig.maxHeightDifference
		then
			return spot
		end
	end
	return nil
end

function Spots.init()
	CollectionService:GetInstanceAddedSignal(TAG):Connect(onAdded)
	CollectionService:GetInstanceRemovedSignal(TAG):Connect(onRemoved)
end

function Spots.start()
	for _, instance in CollectionService:GetTagged(TAG) do
		onAdded(instance)
	end
end

return Spots
