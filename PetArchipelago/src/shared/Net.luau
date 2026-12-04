--!strict
-- Alle Remotes an einer Stelle. Der Server legt sie beim Start an (Net.setupServer),
-- der Client wartet auf sie. Ein neues Remote = ein Eintrag in EVENTS oder FUNCTIONS.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

-- RemoteEvents
--   FishingInput  Client → Server  (attemptId, "Start" | "Hold" | "Release" | "Cancel")
--   FishingEvent  Server → Client  Biss und Ergebnis eines Fangversuchs
--   StateUpdate   Server → Client  vollständiger Snapshot für die UI
--   Notify        Server → Client  Hinweistexte
--   CoinsEarned   Server → Client  Auszahlung der Pets (für "+N"-Effekte)
export type EventName = "FishingInput" | "FishingEvent" | "StateUpdate" | "Notify" | "CoinsEarned"

-- RemoteFunctions (nur Client → Server; der Server ruft nie InvokeClient auf)
export type FunctionName =
	"GetSnapshot"
	| "RequestCast"
	| "RequestTravel"
	| "RequestPurchase"
	| "RequestSetSlot"
	| "DevCommand"

local EVENTS: { EventName } = { "FishingInput", "FishingEvent", "StateUpdate", "Notify", "CoinsEarned" }
local FUNCTIONS: { FunctionName } = {
	"GetSnapshot",
	"RequestCast",
	"RequestTravel",
	"RequestPurchase",
	"RequestSetSlot",
	"DevCommand",
}

local FOLDER_NAME = "Remotes"

local Net = {}

local cachedFolder: Instance? = nil

function Net.setupServer()
	assert(RunService:IsServer(), "Net.setupServer darf nur der Server aufrufen")
	local old = ReplicatedStorage:FindFirstChild(FOLDER_NAME)
	if old then
		old:Destroy()
	end
	local folder = Instance.new("Folder")
	folder.Name = FOLDER_NAME
	for _, name in EVENTS do
		local remote = Instance.new("RemoteEvent")
		remote.Name = name
		remote.Parent = folder
	end
	for _, name in FUNCTIONS do
		local remote = Instance.new("RemoteFunction")
		remote.Name = name
		remote.Parent = folder
	end
	folder.Parent = ReplicatedStorage
	cachedFolder = folder
end

local function getFolder(): Instance
	local folder = cachedFolder
	if folder then
		return folder
	end
	if RunService:IsServer() then
		local found = ReplicatedStorage:FindFirstChild(FOLDER_NAME)
		assert(found, "Remotes fehlen: Net.setupServer() wurde noch nicht aufgerufen")
		cachedFolder = found
		return found
	end
	local waited = ReplicatedStorage:WaitForChild(FOLDER_NAME)
	cachedFolder = waited
	return waited
end

local function getChild(name: string): Instance
	local folder = getFolder()
	if RunService:IsServer() then
		local child = folder:FindFirstChild(name)
		assert(child, `Remote {name} fehlt`)
		return child
	end
	return folder:WaitForChild(name)
end

function Net.event(name: EventName): RemoteEvent
	local remote = getChild(name)
	assert(remote:IsA("RemoteEvent"), `{name} ist kein RemoteEvent`)
	return remote
end

function Net.func(name: FunctionName): RemoteFunction
	local remote = getChild(name)
	assert(remote:IsA("RemoteFunction"), `{name} ist keine RemoteFunction`)
	return remote
end

return Net
