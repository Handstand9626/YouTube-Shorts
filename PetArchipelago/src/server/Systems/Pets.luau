--!strict
-- Pets: Vergabe nach einem Fang, Plätze tauschen und Modelle auf der Heimatinsel.
--
-- Der Server stellt die Modelle der aktiven Pets verankert in die Mitte ihres Platzes.
-- Die Bewegung (Laufen, Gleiten, Wippen) berechnet jeder Client selbst (PetAnimator),
-- damit keine Positionen übers Netz gehen. Die Modelle tragen dafür Attribute und das Tag "Pet".

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local PetConfig = require(Shared.Config.PetConfig)

local Logic = script.Parent.Parent.Logic
local PetInventory = require(Logic.PetInventory)
local Guard = require(Logic.Guard)
local RateLimiter = require(Logic.RateLimiter)
local PetModels = require(script.Parent.Parent.World.PetModels)
local PlayerData = require(script.Parent.PlayerData)
local StateSync = require(script.Parent.StateSync)
local HomeIslands = require(script.Parent.HomeIslands)
local Economy = require(script.Parent.Economy)

local PET_TAG = "Pet"

local Pets = {}

local slotLimiter = RateLimiter.new(4, 8)
local random = Random.new()

local function fail(reason: string): Types.ActionResult
	return { ok = false, reason = reason }
end

-- Gleicht die Modelle auf der Heimatinsel mit den aktiven Pets ab.
function Pets.refresh(player: Player)
	local profile = PlayerData.get(player)
	if profile == nil then
		return
	end
	local plot = HomeIslands.ensure(player)
	if plot == nil then
		return
	end
	local data = profile.data
	local active = PetInventory.activeBySlot(data, PlayerData.slotCount())

	-- Modelle entfernen, deren Pet nicht mehr (oder auf einem anderen Platz) aktiv ist
	local present: { [string]: boolean } = {}
	for _, child in plot.petsFolder:GetChildren() do
		local slot = child:GetAttribute("Slot")
		if typeof(slot) == "number" and active[slot] == child.Name and not present[child.Name] then
			present[child.Name] = true
		else
			child:Destroy()
		end
	end

	for _, slotInfo in plot.slots do
		local uid = active[slotInfo.index]
		if uid ~= nil and not present[uid] then
			local record = data.pets[uid]
			local model = PetModels.create(record.petId)
			model.Name = uid
			model:SetAttribute("PetUid", uid)
			model:SetAttribute("PetKind", record.petId)
			model:SetAttribute("OwnerUserId", player.UserId)
			model:SetAttribute("Slot", slotInfo.index)
			model:SetAttribute("SlotCenter", slotInfo.center)
			model:SetAttribute("SlotRadius", slotInfo.radius)
			local def = PetConfig[record.petId]
			local hover = if def then def.hoverHeight else 0
			local yaw = random:NextNumber(0, math.pi * 2)
			model:PivotTo(CFrame.new(slotInfo.center + Vector3.new(0, hover, 0)) * CFrame.Angles(0, yaw, 0))
			CollectionService:AddTag(model, PET_TAG)
			model.Parent = plot.petsFolder
		end
	end
end

local function changed(player: Player)
	Pets.refresh(player)
	Economy.onPetsChanged(player)
	StateSync.markDirty(player)
end

-- Gibt dem Spieler ein neues Pet (Fang oder Testbefehl). Rückgabe: Pet-ID und belegter Platz (oder nil).
function Pets.grantPet(player: Player, petId: string, zoneId: string): (string?, number?)
	local profile = PlayerData.get(player)
	if profile == nil or PetConfig[petId] == nil then
		return nil, nil
	end
	local uid, slot = PetInventory.addPet(profile.data, petId, zoneId, os.time(), PlayerData.slotCount())
	changed(player)
	return uid, slot
end

-- Nach dem Zurücksetzen des Spielstands (Testbefehl) alles neu aufbauen
function Pets.rebuild(player: Player)
	changed(player)
end

local function onSetSlot(player: Player, uidArg: unknown, slotArg: unknown): Types.ActionResult
	if not slotLimiter.allow(player) then
		return fail("Bitte etwas langsamer.")
	end
	local uid = Guard.shortString(uidArg, 16)
	if uid == nil or string.match(uid, "^P%d+$") == nil then
		return fail("Unbekanntes Pet.")
	end
	local slotCount = PlayerData.slotCount()
	local slot = Guard.integerInRange(slotArg, 0, slotCount)
	if slot == nil then
		return fail("Ungültiger Platz.")
	end
	local profile = PlayerData.get(player)
	if profile == nil then
		return fail("Dein Spielstand lädt noch …")
	end
	local ok, reason = PetInventory.setSlot(profile.data, uid, slot, slotCount)
	if not ok then
		return fail(reason or "Das geht gerade nicht.")
	end
	changed(player)
	return { ok = true }
end

function Pets.init()
	Net.func("RequestSetSlot").OnServerInvoke = onSetSlot

	PlayerData.onLoaded(function(player: Player)
		Pets.refresh(player)
	end)
	Players.PlayerRemoving:Connect(function(player: Player)
		slotLimiter.remove(player)
	end)
end

return Pets
