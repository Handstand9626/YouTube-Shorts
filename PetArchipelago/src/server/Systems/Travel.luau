--!strict
-- Teleport zwischen Korallenbucht, Hafen-Shop und der eigenen Heimatinsel.
-- Der Client nennt nur das Ziel; die Zielposition bestimmt der Server (WorldLayout / Parzelle).
-- Das Attribut "Location" am Spieler zeigt den aktuellen Ort (für das HUD).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local TravelConfig = require(Shared.Config.TravelConfig)
local WorldLayout = require(Shared.Config.WorldLayout)

local Logic = script.Parent.Parent.Logic
local Guard = require(Logic.Guard)
local RateLimiter = require(Logic.RateLimiter)
local Locations = require(script.Parent.Locations)
local HomeIslands = require(script.Parent.HomeIslands)
local Fishing = require(script.Parent.Fishing)

local Travel = {}

local travelLimiter = RateLimiter.new(2, 4)
local lastTravel: { [Player]: number } = {}

local function fail(reason: string): Types.ActionResult
	return { ok = false, reason = reason }
end

local function findDestination(id: string): Types.DestinationDef?
	for _, destination in TravelConfig.destinations do
		if destination.id == id then
			return destination
		end
	end
	return nil
end

local function targetFor(player: Player, destination: Types.DestinationDef): CFrame?
	if destination.kind == "Home" then
		local plot = HomeIslands.ensure(player)
		return if plot then plot.spawn else nil
	end
	local locationId = destination.locationId
	return if locationId then Locations.spawnCFrame(locationId) else nil
end

-- Setzt den Charakter auf target (Bodenhöhe) und merkt sich den Ort.
function Travel.teleport(player: Player, target: CFrame, locationId: string): boolean
	if Workspace.StreamingEnabled then
		-- Mit StreamingEnabled erst die Umgebung am Ziel laden lassen
		pcall(function()
			player:RequestStreamAroundAsync(target.Position, 3)
		end)
	end
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if
		character == nil
		or humanoid == nil
		or humanoid.Health <= 0
		or root == nil
		or not root:IsA("BasePart")
	then
		return false
	end
	-- Höhe der HumanoidRootPart über dem Boden (R15: HipHeight + halbe Rumpfhöhe, R6: 3 Studs)
	local rootHeight = if humanoid.RigType == Enum.HumanoidRigType.R15
		then humanoid.HipHeight + root.Size.Y / 2
		else 3
	humanoid.Sit = false
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
	character:PivotTo(CFrame.new(target.Position + Vector3.new(0, rootHeight + 0.3, 0)) * target.Rotation)
	player:SetAttribute("Location", locationId)
	return true
end

local function onRequestTravel(player: Player, destinationArg: unknown): Types.ActionResult
	if not travelLimiter.allow(player) then
		return fail("Bitte etwas langsamer.")
	end
	local destinationId = Guard.shortString(destinationArg, 32)
	local destination = if destinationId then findDestination(destinationId) else nil
	if destination == nil then
		return fail("Unbekanntes Ziel.")
	end
	local now = os.clock()
	local last = lastTravel[player]
	if last ~= nil and now - last < TravelConfig.cooldownSeconds then
		return fail("Einen Moment …")
	end
	local target = targetFor(player, destination)
	if target == nil then
		return fail("Dieses Ziel ist gerade nicht erreichbar.")
	end
	lastTravel[player] = now
	Fishing.cancel(player, "Angeln abgebrochen: Du bist gereist.")
	if not Travel.teleport(player, target, destination.id) then
		return fail("Du kannst gerade nicht reisen.")
	end
	return { ok = true }
end

function Travel.init()
	Net.func("RequestTravel").OnServerInvoke = onRequestTravel

	local function watch(player: Player)
		player:SetAttribute("Location", WorldLayout.startLocationId)
		player.CharacterAdded:Connect(function()
			-- Nach dem (Re-)Spawn steht der Spieler am Startpunkt
			player:SetAttribute("Location", WorldLayout.startLocationId)
		end)
	end
	Players.PlayerAdded:Connect(watch)
	for _, player in Players:GetPlayers() do
		watch(player)
	end
	Players.PlayerRemoving:Connect(function(player: Player)
		lastTravel[player] = nil
		travelLimiter.remove(player)
	end)
end

return Travel
