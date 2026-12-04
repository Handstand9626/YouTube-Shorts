--!strict
-- Speichern mit Sitzungssperre (Fake-DataStore), Eingabeprüfung, Ratenbegrenzung, Formatierung.
return function(t: any)
	local SessionStore = t.use("ServerScriptService/Server/Logic/SessionStore")
	local Guard = t.use("ServerScriptService/Server/Logic/Guard")
	local RateLimiter = t.use("ServerScriptService/Server/Logic/RateLimiter")
	local Format = t.use("ReplicatedStorage/Shared/Logic/Format")

	local KEY = "Player_1"

	-- Fake-DataStore: UpdateAsync-Semantik (Transform darf nil liefern = nicht schreiben),
	-- optional fehlschlagende Aufrufe.
	local function fakeStore(initial: any): any
		local store =
			{ value = initial, calls = 0, writes = 0, failNext = 0, failMessage = "502: Internal error" }
		function store.update(key: string, transform: (any) -> any): (boolean, string?)
			assert(key == KEY)
			store.calls += 1
			if store.failNext > 0 then
				store.failNext -= 1
				return false, store.failMessage
			end
			local result = transform(t.deepCopy(store.value))
			if result ~= nil then
				store.value = t.deepCopy(result)
				store.writes += 1
			end
			return true, nil
		end
		return store
	end

	local function options(sessionId: string, clock: { now: number }, waits: { number }?): any
		return {
			sessionId = sessionId,
			lockTimeout = 150,
			loadAttempts = 3,
			lockAttempts = 3,
			saveAttempts = 3,
			retryDelay = function(attempt: number): number
				return attempt
			end,
			wait = function(seconds: number)
				if waits then
					table.insert(waits, seconds)
				end
				clock.now += seconds
			end,
			now = function(): number
				return clock.now
			end,
			reconcile = function(raw: any): any
				return raw or { coins = 0 }
			end,
			isUnavailableError = function(message: string): boolean
				return string.find(message, "StudioAccessToApisNotAllowed", 1, true) ~= nil
			end,
		}
	end

	t.test("Neuer Spieler: Laden legt Spielstand und Sperre an", function()
		local store = fakeStore(nil)
		local result = SessionStore.load(store, KEY, options("A", { now = 100 }))
		t.eq(result.status, "Loaded")
		t.deepEq(result.data, { coins = 0 })
		t.eq(store.value.lock.session, "A")
		t.eq(store.value.lock.at, 100)
	end)

	t.test("Fremde frische Sperre: nicht laden, nichts überschreiben", function()
		local saved = { data = { coins = 77 }, lock = { session = "B", at = 100 }, savedAt = 90 }
		local store = fakeStore(saved)
		local waits = {}
		local result = SessionStore.load(store, KEY, options("A", { now = 101 }, waits))
		t.eq(result.status, "Locked")
		t.eq(result.data, nil)
		t.deepEq(store.value, saved)
		t.eq(store.writes, 0)
		t.deepEq(waits, { 1, 2 }, "zwei Wartepausen zwischen drei Versuchen")
	end)

	t.test("Verwaiste Sperre (älter als lockTimeout) wird übernommen", function()
		local store = fakeStore({ data = { coins = 77 }, lock = { session = "B", at = 0 }, savedAt = 0 })
		local result = SessionStore.load(store, KEY, options("A", { now = 151 }))
		t.eq(result.status, "Loaded")
		t.eq(result.data.coins, 77)
		t.eq(store.value.lock.session, "A")
	end)

	t.test("Sperre wird frei, während gewartet wird", function()
		local store = fakeStore({ data = { coins = 5 }, lock = { session = "B", at = 100 }, savedAt = 0 })
		local clock = { now = 100 }
		local opts = options("A", clock)
		opts.wait = function(seconds: number)
			clock.now += seconds
			store.value.lock = nil -- anderer Server speichert und gibt frei
		end
		local result = SessionStore.load(store, KEY, opts)
		t.eq(result.status, "Loaded")
		t.eq(result.data.coins, 5)
	end)

	t.test("Ladefehler: kein Spielstand, gespeicherte Daten bleiben unangetastet", function()
		local saved = { data = { coins = 999 }, lock = nil, savedAt = 1 }
		local store = fakeStore(saved)
		store.failNext = 10
		local waits = {}
		local result = SessionStore.load(store, KEY, options("A", { now = 0 }, waits))
		t.eq(result.status, "Failed")
		t.eq(result.data, nil)
		t.eq(store.calls, 3, "loadAttempts")
		t.deepEq(waits, { 1, 2 })
		t.deepEq(store.value, saved)
	end)

	t.test("Kurzer Ausfall: zweiter Versuch lädt", function()
		local store = fakeStore({ data = { coins = 3 }, savedAt = 1 })
		store.failNext = 1
		local result = SessionStore.load(store, KEY, options("A", { now = 0 }))
		t.eq(result.status, "Loaded")
		t.eq(result.data.coins, 3)
	end)

	t.test("Kein API-Zugriff in Studio: sofort Unavailable", function()
		local store = fakeStore(nil)
		store.failNext = 10
		store.failMessage = "StudioAccessToApisNotAllowed: enable Studio Access to API Services"
		local result = SessionStore.load(store, KEY, options("A", { now = 0 }))
		t.eq(result.status, "Unavailable")
		t.eq(store.calls, 1)
	end)

	t.test("Unlesbarer Datensatz wird gemeldet und nicht überschrieben", function()
		local store = fakeStore({ data = "kaputt" })
		local result = SessionStore.load(store, KEY, options("A", { now = 0 }))
		t.eq(result.status, "Corrupt")
		t.eq(store.writes, 0)
		t.deepEq(store.value, { data = "kaputt" })
	end)

	t.test("Speichern hält die Sperre, Freigeben entfernt sie", function()
		local store = fakeStore(nil)
		local clock = { now = 10 }
		local opts = options("A", clock)
		SessionStore.load(store, KEY, opts)
		clock.now = 70
		t.eq(SessionStore.save(store, KEY, { coins = 15 }, false, opts), "Saved")
		t.eq(store.value.data.coins, 15)
		t.eq(store.value.lock.at, 70, "Autosave frischt die Sperre auf")
		t.eq(SessionStore.save(store, KEY, { coins = 16 }, true, opts), "Saved")
		t.eq(store.value.data.coins, 16)
		t.eq(store.value.lock, nil)
	end)

	t.test("Sperre verloren: nicht speichern", function()
		local store = fakeStore({ data = { coins = 50 }, lock = { session = "B", at = 0 }, savedAt = 0 })
		local status = SessionStore.save(store, KEY, { coins = 1 }, true, options("A", { now = 0 }))
		t.eq(status, "LockLost")
		t.eq(store.value.data.coins, 50)
		t.eq(store.value.lock.session, "B")
	end)

	t.test("Speicherfehler nach allen Versuchen", function()
		local store = fakeStore({ data = { coins = 1 }, lock = { session = "A", at = 0 }, savedAt = 0 })
		store.failNext = 10
		local status, message = SessionStore.save(store, KEY, { coins = 2 }, false, options("A", { now = 0 }))
		t.eq(status, "Failed")
		t.ok(message)
		t.eq(store.calls, 3)
		t.eq(store.value.data.coins, 1)
	end)

	-- Guard ----------------------------------------------------------------------------------------

	t.test("Guard: Zahlen", function()
		t.eq(Guard.finiteNumber(3.5), 3.5)
		t.eq(Guard.finiteNumber(0 / 0), nil, "NaN")
		t.eq(Guard.finiteNumber(math.huge), nil)
		t.eq(Guard.finiteNumber(-math.huge), nil)
		t.eq(Guard.finiteNumber("3"), nil)
		t.eq(Guard.finiteNumber(nil), nil)
		t.eq(Guard.integerInRange(2, 0, 3), 2)
		t.eq(Guard.integerInRange(2.5, 0, 3), nil)
		t.eq(Guard.integerInRange(4, 0, 3), nil)
		t.eq(Guard.integerInRange(-1, 0, 3), nil)
	end)

	t.test("Guard: Texte", function()
		t.eq(Guard.shortString("Harbor", 32), "Harbor")
		t.eq(Guard.shortString("", 32), nil)
		t.eq(Guard.shortString(string.rep("x", 33), 32), nil)
		t.eq(Guard.shortString({}, 32), nil)
	end)

	t.test("Guard: waagerechter Abstand und Höhe", function()
		local spot = Vector3.new(0, 2, 0)
		t.ok(Guard.withinHorizontal(Vector3.new(3, 4, 4), spot, 5, 10), "genau auf dem Rand")
		t.no(Guard.withinHorizontal(Vector3.new(4, 2, 4), spot, 5, 10), "zu weit")
		t.no(Guard.withinHorizontal(Vector3.new(0, 20, 0), spot, 5, 10), "zu hoch")
	end)

	-- RateLimiter ----------------------------------------------------------------------------------

	t.test("RateLimiter: Burst, Nachfüllen, Entfernen", function()
		local clock = 0
		local limiter = RateLimiter.new(2, 3, function(): number
			return clock
		end)
		t.ok(limiter.allow("p"))
		t.ok(limiter.allow("p"))
		t.ok(limiter.allow("p"))
		t.no(limiter.allow("p"), "Burst aufgebraucht")
		t.ok(limiter.allow("q"), "anderer Spieler unabhängig")
		clock = 0.5
		t.ok(limiter.allow("p"), "nach 0,5 s ein Token nachgefüllt")
		t.no(limiter.allow("p"))
		limiter.remove("p")
		t.ok(limiter.allow("p"), "nach remove frisch")
	end)

	-- Format ---------------------------------------------------------------------------------------

	t.test("Format", function()
		t.eq(Format.integer(0), "0")
		t.eq(Format.integer(999), "999")
		t.eq(Format.integer(1234567), "1.234.567")
		t.eq(Format.integer(-1500), "-1.500")
		t.eq(Format.percent(0.0353), "3,53 %")
		t.eq(Format.multiplier(1.25), "×1,25")
		t.eq(Format.multiplier(1.3), "×1,3")
		t.eq(Format.multiplier(1), "×1")
		t.eq(Format.coins(1), "1 Münze")
		t.eq(Format.coins(15), "15 Münzen")
	end)
end
