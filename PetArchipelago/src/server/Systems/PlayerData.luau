--!strict
-- Spielstände: Laden beim Betreten, Autosave, Speichern beim Verlassen und beim Herunterfahren.
--
-- Kein DataStore-Zugriff (z. B. Studio ohne "Enable Studio Access to API Services") oder Ladefehler:
-- Der Spieler spielt mit Sitzungsdaten. Diese werden NIE gespeichert, damit sie vorhandene
-- Spielstände nicht überschreiben.

local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Signal = require(Shared.Util.Signal)
local ToolConfig = require(Shared.Config.ToolConfig)
local EconomyConfig = require(Shared.Config.EconomyConfig)
local WorldLayout = require(Shared.Config.WorldLayout)

local Logic = script.Parent.Parent.Logic
local Schema = require(Logic.PlayerDataSchema)
local SessionStore = require(Logic.SessionStore)
local Notify = require(script.Parent.Notify)

local STORE_NAME = "PetArchipelago_PlayerData_v1"
local AUTOSAVE_INTERVAL = 60
local LOCK_TIMEOUT = 150 -- länger als zwei Autosave-Intervalle

export type Profile = {
	player: Player,
	key: string,
	data: Types.PlayerData,
	mode: Types.DataMode,
	canSave: boolean,
	saving: boolean,
	leaving: boolean,
	released: boolean,
	nextAutosave: number,
}

local PlayerData = {}

-- Feuert, sobald der Spielstand eines Spielers bereit ist (gespeichert oder Sitzungsdaten).
PlayerData.loaded = Signal.new() :: Signal.Signal<Player, Profile>

local profiles: { [Player]: Profile } = {}
local loading: { [Player]: boolean } = {}
local dataStore: DataStore? = nil
local storeUnavailable = false

-- In Studio gilt eine feste Sitzungs-ID, damit eine abgebrochene Testsitzung den
-- eigenen Spielstand nicht für mehrere Minuten sperrt.
local sessionId = if RunService:IsStudio()
	then "Studio"
	elseif game.JobId ~= "" then game.JobId
	else HttpService:GenerateGUID(false)

local schemaContext: Schema.Context = {
	starterToolId = ToolConfig.starterToolId,
	startingCoins = EconomyConfig.startingCoins,
	maxCoins = EconomyConfig.maxCoins,
	slotCount = #WorldLayout.homeIslands.petSlots,
	tools = ToolConfig.tools,
}

local function isUnavailableError(message: string): boolean
	local lower = string.lower(message)
	for _, needle in { "publish", "studio", "403", "forbidden", "not allowed", "api services" } do
		if string.find(lower, needle, 1, true) then
			return true
		end
	end
	return false
end

local storeOptions: SessionStore.Options = {
	sessionId = sessionId,
	lockTimeout = LOCK_TIMEOUT,
	loadAttempts = 4,
	lockAttempts = 6,
	saveAttempts = 3,
	retryDelay = function(attempt: number): number
		return math.min(2 ^ (attempt - 1), 8)
	end,
	wait = function(seconds: number)
		task.wait(seconds)
	end,
	now = function(): number
		return os.time()
	end,
	reconcile = function(raw: any): any
		return Schema.reconcile(raw, schemaContext)
	end,
	isUnavailableError = isUnavailableError,
}

local function getStore(): DataStore?
	if storeUnavailable then
		return nil
	end
	if dataStore then
		return dataStore
	end
	local ok, result = pcall(function(): DataStore
		return DataStoreService:GetDataStore(STORE_NAME)
	end)
	if ok then
		dataStore = result
		return result
	end
	storeUnavailable = true
	warn(`[PlayerData] DataStore nicht verfügbar, Sitzungsdaten aktiv: {result}`)
	return nil
end

local function makeAdapter(store: DataStore): SessionStore.Adapter
	return {
		update = function(key: string, transform: (any) -> any): (boolean, string?)
			local ok, err = pcall(store.UpdateAsync, store, key, function(old: any): any
				return transform(old)
			end)
			if ok then
				return true, nil
			end
			return false, tostring(err)
		end,
	}
end

local function loadPlayer(player: Player)
	if profiles[player] or loading[player] then
		return
	end
	loading[player] = true
	player:SetAttribute("DataMode", "Loading")

	local key = `Player_{player.UserId}`
	local data: Types.PlayerData
	local mode: Types.DataMode = "Session"
	local notice: string? = nil
	local store = getStore()

	if store == nil then
		data = Schema.default(schemaContext)
		notice = "Kein DataStore-Zugriff: Du spielst mit Sitzungsdaten. Fortschritt wird nicht gespeichert."
	else
		local result = SessionStore.load(makeAdapter(store), key, storeOptions)
		if result.status == "Loaded" then
			data = result.data
			mode = "Saved"
		else
			if result.status == "Unavailable" then
				storeUnavailable = true
			end
			warn(
				`[PlayerData] {player.Name}: {result.status} – {result.message or ""}. Sitzungsdaten aktiv.`
			)
			data = Schema.default(schemaContext)
			notice = if result.status == "Locked"
				then "Dein Spielstand ist noch auf einem anderen Server geöffnet. Diese Sitzung wird nicht gespeichert."
				elseif
					result.status == "Unavailable"
				then "Kein DataStore-Zugriff: Du spielst mit Sitzungsdaten. Fortschritt wird nicht gespeichert."
				else "Spielstand konnte nicht geladen werden. Diese Sitzung wird nicht gespeichert – dein alter Stand bleibt erhalten."
		end
	end
	loading[player] = nil

	if player.Parent ~= Players then
		-- Spieler hat das Spiel während des Ladens verlassen: Sperre sofort wieder freigeben
		if mode == "Saved" and store then
			SessionStore.save(makeAdapter(store), key, data, true, storeOptions)
		end
		return
	end

	local profile: Profile = {
		player = player,
		key = key,
		data = data,
		mode = mode,
		canSave = mode == "Saved",
		saving = false,
		leaving = false,
		released = false,
		-- Autosaves über die Spieler verteilen
		nextAutosave = os.clock() + AUTOSAVE_INTERVAL + player.UserId % 15,
	}
	profiles[player] = profile
	player:SetAttribute("DataMode", mode)
	PlayerData.loaded.fire(player, profile)
	if notice then
		Notify.send(player, notice, "Warning")
	end
end

local function saveProfile(profile: Profile, release: boolean): boolean
	if not profile.canSave or profile.released then
		return false
	end
	local store = dataStore
	if store == nil then
		return false
	end
	while profile.saving do
		task.wait(0.1)
	end
	if profile.released or not profile.canSave then
		return false
	end
	profile.saving = true
	local status, message =
		SessionStore.save(makeAdapter(store), profile.key, profile.data, release, storeOptions)
	profile.saving = false
	if release then
		profile.released = true
	end
	if status == "LockLost" then
		profile.canSave = false
		warn(`[PlayerData] {profile.player.Name}: {message}`)
	elseif status == "Failed" then
		warn(`[PlayerData] Speichern fehlgeschlagen für {profile.player.Name}: {message}`)
	end
	return status == "Saved"
end

-- Profil eines Spielers, solange er im Spiel ist und sein Stand geladen ist.
function PlayerData.get(player: Player): Profile?
	local profile = profiles[player]
	if profile and not profile.leaving then
		return profile
	end
	return nil
end

function PlayerData.getData(player: Player): Types.PlayerData?
	local profile = PlayerData.get(player)
	return if profile then profile.data else nil
end

-- Ruft callback für jeden geladenen Spieler auf – auch für die, die schon geladen sind.
function PlayerData.onLoaded(callback: (Player, Profile) -> ()): () -> ()
	local disconnect = PlayerData.loaded.connect(callback)
	for player, profile in profiles do
		if not profile.leaving then
			task.spawn(callback, player, profile)
		end
	end
	return disconnect
end

-- Wartet (max. timeout Sekunden), bis der Spielstand geladen ist.
function PlayerData.waitFor(player: Player, timeout: number): Profile?
	local deadline = os.clock() + timeout
	while os.clock() < deadline and player.Parent == Players do
		local profile = PlayerData.get(player)
		if profile then
			return profile
		end
		task.wait(0.1)
	end
	return PlayerData.get(player)
end

-- Nur für Studio-Testbefehle: Spielstand auf Anfang setzen (wird beim nächsten Speichern übernommen).
function PlayerData.resetToDefault(player: Player): boolean
	local profile = PlayerData.get(player)
	if profile == nil then
		return false
	end
	profile.data = Schema.default(schemaContext)
	return true
end

function PlayerData.slotCount(): number
	return schemaContext.slotCount
end

function PlayerData.init()
	Players.PlayerRemoving:Connect(function(player: Player)
		local profile = profiles[player]
		if profile then
			profile.leaving = true
			saveProfile(profile, true)
			profiles[player] = nil
		end
		loading[player] = nil
	end)

	game:BindToClose(function()
		local pending = 0
		for _, profile in profiles do
			if profile.canSave and not profile.released then
				pending += 1
				task.spawn(function()
					profile.leaving = true
					saveProfile(profile, true)
					pending -= 1
				end)
			end
		end
		local deadline = os.clock() + (if RunService:IsStudio() then 8 else 25)
		while pending > 0 and os.clock() < deadline do
			task.wait(0.1)
		end
	end)
end

function PlayerData.start()
	Players.PlayerAdded:Connect(loadPlayer)
	for _, player in Players:GetPlayers() do
		task.spawn(loadPlayer, player)
	end

	-- Autosave
	while true do
		task.wait(5)
		local now = os.clock()
		for _, profile in profiles do
			if profile.canSave and not profile.leaving and now >= profile.nextAutosave then
				profile.nextAutosave = now + AUTOSAVE_INTERVAL
				task.spawn(saveProfile, profile, false)
			end
		end
	end
end

return PlayerData
