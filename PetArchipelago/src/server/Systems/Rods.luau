--!strict
-- Angeln im Rucksack: Jeder Spieler trägt genau eine Angel – die ausgerüstete aus seinem Spielstand.
-- Nach einem Kauf wird sie ersetzt und direkt in die Hand genommen.
-- Die Angel-Tools erzeugt nur der Server; erkennbar am Attribut "ToolId".

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local ToolConfig = require(Shared.Config.ToolConfig)

local RodModels = require(script.Parent.Parent.World.RodModels)
local PlayerData = require(script.Parent.PlayerData)

local Rods = {}

local function rodsIn(container: Instance?, into: { Tool })
	if container == nil then
		return
	end
	for _, child in container:GetChildren() do
		if child:IsA("Tool") and child:GetAttribute("ToolId") ~= nil then
			table.insert(into, child)
		end
	end
end

local function allRods(player: Player): { Tool }
	local rods: { Tool } = {}
	rodsIn(player:FindFirstChildOfClass("Backpack"), rods)
	rodsIn(player.Character, rods)
	return rods
end

local function aliveHumanoid(player: Player): Humanoid?
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if humanoid and humanoid.Health > 0 then
		return humanoid
	end
	return nil
end

-- Sorgt dafür, dass genau die ausgerüstete Angel im Rucksack oder in der Hand ist.
-- equip = true nimmt sie direkt in die Hand (z. B. nach dem Kauf).
function Rods.refresh(player: Player, equip: boolean)
	local data = PlayerData.getData(player)
	if data == nil then
		return
	end
	local def = ToolConfig.tools[data.equippedTool]
	if def == nil then
		return
	end

	local current: Tool? = nil
	for _, rod in allRods(player) do
		if current == nil and rod:GetAttribute("ToolId") == def.id then
			current = rod
		else
			rod:Destroy()
		end
	end
	if current == nil then
		local backpack = player:FindFirstChildOfClass("Backpack")
		if backpack == nil then
			return
		end
		local rod = RodModels.create(def)
		rod.Parent = backpack
		current = rod
	end

	if equip and current then
		local humanoid = aliveHumanoid(player)
		if humanoid and current.Parent ~= player.Character then
			humanoid:EquipTool(current)
		end
	end
end

-- Angel, die der Spieler gerade in der Hand hält (nur die ausgerüstete zählt)
function Rods.held(player: Player): Tool?
	local data = PlayerData.getData(player)
	local character = player.Character
	if data == nil or character == nil then
		return nil
	end
	for _, child in character:GetChildren() do
		if child:IsA("Tool") and child:GetAttribute("ToolId") == data.equippedTool then
			return child
		end
	end
	return nil
end

-- Nimmt die ausgerüstete Angel in die Hand (holt sie aus dem Rucksack). Rückgabe: Angel in der Hand oder nil.
function Rods.equip(player: Player): Tool?
	local held = Rods.held(player)
	if held then
		return held
	end
	local humanoid = aliveHumanoid(player)
	if humanoid == nil then
		return nil
	end
	Rods.refresh(player, true)
	return Rods.held(player)
end

function Rods.init()
	PlayerData.onLoaded(function(player: Player)
		Rods.refresh(player, false)
	end)

	local function watch(player: Player)
		player.CharacterAdded:Connect(function()
			-- Nach dem Respawn ist der Rucksack leer: Angel neu ausgeben
			task.defer(Rods.refresh, player, false)
		end)
	end
	Players.PlayerAdded:Connect(watch)
	for _, player in Players:GetPlayers() do
		watch(player)
	end
end

return Rods
