--!strict
-- Laden und Speichern eines Spielstands mit Sitzungssperre.
-- Der DataStore-Zugriff wird als Adapter übergeben, damit Tests einen Fake-Speicher nutzen können.
--
-- Gespeicherter Datensatz:  { data = PlayerData, lock = { session, at }?, savedAt }
--
-- Regeln:
--  * Laden übernimmt die Sperre per UpdateAsync. Hält ein anderer Server eine frische Sperre,
--    wird nicht geladen (sonst drohen doppelte Pets/Münzen).
--  * Schlägt das Laden fehl, liefert load() keinen Spielstand. Der Aufrufer spielt dann mit
--    Sitzungsdaten und speichert NIE – vorhandene Daten werden so nicht überschrieben.
--  * Speichern schreibt nur, solange diese Sitzung die Sperre noch hält.

local SessionStore = {}

export type Adapter = {
	-- Führt UpdateAsync aus (inkl. pcall). Rückgabe: ok, Fehlertext
	update: (key: string, transform: (old: any) -> any) -> (boolean, string?),
}

export type Options = {
	sessionId: string,
	lockTimeout: number, -- Sekunden, nach denen eine fremde Sperre als verwaist gilt
	loadAttempts: number,
	lockAttempts: number,
	saveAttempts: number,
	retryDelay: (attempt: number) -> number,
	wait: (seconds: number) -> (),
	now: () -> number,
	reconcile: (raw: any) -> any,
	-- true, wenn ein Fehler bedeutet, dass der DataStore grundsätzlich nicht erreichbar ist
	-- (z. B. Studio ohne API-Zugriff). Dann wird nicht erneut versucht.
	isUnavailableError: (message: string) -> boolean,
}

export type LoadStatus = "Loaded" | "Locked" | "Corrupt" | "Failed" | "Unavailable"

export type LoadResult = {
	status: LoadStatus,
	data: any,
	message: string?,
}

export type SaveStatus = "Saved" | "LockLost" | "Failed"

local function isFreshForeignLock(lock: any, options: Options, now: number): boolean
	if type(lock) ~= "table" then
		return false
	end
	if lock.session == options.sessionId then
		return false
	end
	local at = lock.at
	if type(at) ~= "number" then
		return false
	end
	return now - at < options.lockTimeout
end

function SessionStore.load(adapter: Adapter, key: string, options: Options): LoadResult
	local lockFailures = 0
	local errorFailures = 0
	local lastError: string? = nil

	while true do
		local now = options.now()
		local lockedElsewhere = false
		local corrupt = false
		local loaded: any = nil

		local ok, err = adapter.update(key, function(old: any): any
			lockedElsewhere = false
			corrupt = false
			loaded = nil
			if old == nil then
				-- Neuer Spieler
				loaded = options.reconcile(nil)
				return { data = loaded, lock = { session = options.sessionId, at = now }, savedAt = now }
			end
			if type(old) ~= "table" or type(old.data) ~= "table" then
				-- Unlesbarer Datensatz: nichts schreiben
				corrupt = true
				return nil
			end
			if isFreshForeignLock(old.lock, options, now) then
				lockedElsewhere = true
				return nil
			end
			loaded = options.reconcile(old.data)
			return {
				data = loaded,
				lock = { session = options.sessionId, at = now },
				savedAt = old.savedAt or now,
			}
		end)

		if ok then
			if corrupt then
				return { status = "Corrupt", data = nil, message = "Gespeicherter Spielstand ist unlesbar." }
			end
			if lockedElsewhere then
				lockFailures += 1
				if lockFailures >= options.lockAttempts then
					return {
						status = "Locked",
						data = nil,
						message = "Der Spielstand ist noch auf einem anderen Server geöffnet.",
					}
				end
				options.wait(options.retryDelay(lockFailures))
			elseif loaded ~= nil then
				return { status = "Loaded", data = loaded, message = nil }
			else
				return { status = "Failed", data = nil, message = "Keine Daten erhalten." }
			end
		else
			local message = err or "Unbekannter Fehler"
			lastError = message
			if options.isUnavailableError(message) then
				return { status = "Unavailable", data = nil, message = message }
			end
			errorFailures += 1
			if errorFailures >= options.loadAttempts then
				return { status = "Failed", data = nil, message = lastError }
			end
			options.wait(options.retryDelay(errorFailures))
		end
	end
end

-- release = true gibt die Sperre frei (Spieler verlässt das Spiel / Server schließt).
function SessionStore.save(
	adapter: Adapter,
	key: string,
	data: any,
	release: boolean,
	options: Options
): (SaveStatus, string?)
	local lastError: string? = nil
	for attempt = 1, options.saveAttempts do
		local now = options.now()
		local lockLost = false
		local ok, err = adapter.update(key, function(old: any): any
			lockLost = false
			if type(old) ~= "table" or type(old.lock) ~= "table" or old.lock.session ~= options.sessionId then
				-- Ein anderer Server hat übernommen (oder der Datensatz wurde gelöscht): nicht schreiben.
				lockLost = true
				return nil
			end
			return {
				data = data,
				lock = if release then nil else { session = options.sessionId, at = now },
				savedAt = now,
			}
		end)
		if ok then
			if lockLost then
				return "LockLost", "Sperre verloren – ein anderer Server verwaltet diesen Spielstand."
			end
			return "Saved", nil
		end
		lastError = err
		if attempt < options.saveAttempts then
			options.wait(options.retryDelay(attempt))
		end
	end
	return "Failed", lastError
end

return SessionStore
