--!strict
-- Schnurspannungs-Anzeige (TensionMinigame) und Ablauf eines Fangversuchs (FishingSession).
return function(t: any)
	local TensionMinigame = t.use("ReplicatedStorage/Shared/Logic/TensionMinigame")
	local FishingConfig = t.use("ReplicatedStorage/Shared/Config/FishingConfig")
	local FishingSession = t.use("ServerScriptService/Server/Logic/FishingSession")

	local P = FishingConfig.defaultMinigame
	local FRAME = 1 / 60

	-- Spielt wie ein geschickter Spieler: halten unter 60 % Spannung, sonst loslassen.
	local function skilledHolding(tension: number): boolean
		return tension < 0.6
	end

	t.test("Standardwerte sind gültig, kaputte Werte nicht", function()
		t.ok(TensionMinigame.isValid(P))
		local broken = TensionMinigame.merge(P, { greenMin = 0.8, greenMax = 0.7 })
		t.no(TensionMinigame.isValid(broken), "grün min > max")
		t.no(TensionMinigame.isValid(TensionMinigame.merge(P, { riseRate = 0 })), "riseRate 0")
		t.no(
			TensionMinigame.isValid(TensionMinigame.merge(P, { timeLimit = 1 })),
			"Zeitlimit < nötige grüne Zeit"
		)
	end)

	t.test("Zonen-Overrides ersetzen nur die angegebenen Werte", function()
		local merged = TensionMinigame.merge(P, { greenMin = 0.5 })
		t.eq(merged.greenMin, 0.5)
		t.eq(merged.greenMax, P.greenMax)
		t.eq(TensionMinigame.merge(P, nil).riseRate, P.riseRate)
	end)

	t.test("Dauerhaft halten: Schnur reißt", function()
		local s = TensionMinigame.new(P)
		TensionMinigame.setHolding(s, true)
		TensionMinigame.step(s, P, 3)
		t.eq(s.outcome, "Snapped")
		t.near(s.elapsed, 1 / P.riseRate, 1e-9, "Zeitpunkt des Reißens")
		t.near(s.greenTime, (P.greenMax - P.greenMin) / P.riseRate, 1e-9, "grüne Zeit beim Durchlaufen")
	end)

	t.test("Nie halten: Pet entwischt nach dem Zeitlimit", function()
		local s = TensionMinigame.new(P)
		TensionMinigame.step(s, P, P.timeLimit - 0.5)
		t.eq(s.outcome, "Running")
		TensionMinigame.step(s, P, 1)
		t.eq(s.outcome, "Escaped")
		t.near(s.elapsed, P.timeLimit, 1e-9)
	end)

	t.test("Geschickt im grünen Bereich halten: gefangen", function()
		local s = TensionMinigame.new(P)
		local frames = 0
		while s.outcome == "Running" and frames < 60 * 20 do
			TensionMinigame.setHolding(s, skilledHolding(s.tension))
			TensionMinigame.step(s, P, FRAME)
			frames += 1
		end
		t.eq(s.outcome, "Caught")
		t.eq(TensionMinigame.progress(s, P), 1)
		t.ok(s.elapsed < 3, `gefangen nach {s.elapsed} s`)
	end)

	t.test("Ein großer Schritt = viele kleine Schritte", function()
		local big = TensionMinigame.new(P)
		local small = TensionMinigame.new(P)
		TensionMinigame.setHolding(big, true)
		TensionMinigame.setHolding(small, true)
		TensionMinigame.step(big, P, 1)
		for _ = 1, 100 do
			TensionMinigame.step(small, P, 0.01)
		end
		t.near(big.tension, small.tension, 1e-9, "Spannung")
		t.near(big.greenTime, small.greenTime, 1e-9, "grüne Zeit")
		t.near(big.tension, P.riseRate, 1e-9)
	end)

	t.test("Nach dem Ende ändert step nichts mehr", function()
		local s = TensionMinigame.new(P)
		TensionMinigame.setHolding(s, true)
		TensionMinigame.step(s, P, 5)
		local before = s.elapsed
		TensionMinigame.step(s, P, 5)
		t.eq(s.elapsed, before)
		t.eq(s.outcome, "Snapped")
	end)

	-- FishingSession -------------------------------------------------------------------------------

	local GRACE = FishingConfig.startGraceSeconds

	local function newSession(): any
		return FishingSession.new(1, "CoralBay_Dock", "Dock", "BasicRod", 0, 2, P)
	end

	-- Simuliert Client-Eingaben im 60-fps-Takt bis zum Ende. Rückgabe: Endzeit
	local function play(session: any, startAt: number, decide: (tension: number) -> boolean): number
		local now = startAt
		FishingSession.input(session, "Start", now)
		local holding = false
		while session.phase ~= "Done" and now < startAt + 30 do
			now += FRAME
			local sim = session.sim
			local want = decide(if sim then sim.tension else 0)
			if want ~= holding then
				holding = want
				FishingSession.input(session, if want then "Hold" else "Release", now)
			end
			FishingSession.update(session, now, GRACE)
		end
		return now
	end

	t.test("Warten → Biss nach der Wartezeit", function()
		local session = newSession()
		t.eq(FishingSession.update(session, 1.9, GRACE), nil)
		t.eq(session.phase, "Waiting")
		t.eq(FishingSession.update(session, 2, GRACE), "Bite")
		t.eq(session.phase, "Bite")
		t.eq(session.startDeadline, 2 + GRACE)
	end)

	t.test("Eingaben in der falschen Phase werden ignoriert", function()
		local session = newSession()
		t.eq(FishingSession.input(session, "Hold", 0.5), nil)
		t.eq(FishingSession.input(session, "Start", 0.5), nil, "Start vor dem Biss")
		t.eq(session.phase, "Waiting")
		t.eq(session.sim, nil)
	end)

	t.test("Keine Reaktion auf den Biss: kein Pet", function()
		local session = newSession()
		FishingSession.update(session, 2, GRACE)
		t.eq(FishingSession.update(session, 2 + GRACE + 0.01, GRACE), "Finished")
		t.eq(session.outcome, "NoReaction")
		t.no(FishingSession.claimReward(session))
	end)

	t.test("Erfolgreicher Fang: genau eine Belohnung", function()
		local session = newSession()
		FishingSession.update(session, 2, GRACE)
		play(session, 2.2, skilledHolding)
		t.eq(session.outcome, "Caught")
		t.ok(FishingSession.claimReward(session), "erste Abfrage")
		t.no(FishingSession.claimReward(session), "zweite Abfrage")
		t.no(FishingSession.claimReward(session), "dritte Abfrage")
	end)

	t.test("Schnur gerissen: kein Pet", function()
		local session = newSession()
		FishingSession.update(session, 2, GRACE)
		play(session, 2.2, function()
			return true
		end)
		t.eq(session.outcome, "Snapped")
		t.no(FishingSession.claimReward(session))
	end)

	t.test("Pet entwischt: kein Pet", function()
		local session = newSession()
		FishingSession.update(session, 2, GRACE)
		play(session, 2.2, function()
			return false
		end)
		t.eq(session.outcome, "Escaped")
		t.no(FishingSession.claimReward(session))
	end)

	t.test("Abbruch in jeder Phase, danach keine Eingaben mehr", function()
		for _, phaseSetup in { "Waiting", "Bite", "Reeling" } do
			local session = newSession()
			if phaseSetup ~= "Waiting" then
				FishingSession.update(session, 2, GRACE)
			end
			if phaseSetup == "Reeling" then
				FishingSession.input(session, "Start", 2.1)
			end
			t.eq(session.phase, phaseSetup)
			t.eq(FishingSession.cancel(session), "Finished")
			t.eq(session.outcome, "Cancelled")
			t.eq(FishingSession.cancel(session), nil, "zweiter Abbruch")
			t.eq(FishingSession.input(session, "Hold", 3), nil)
			t.no(FishingSession.claimReward(session))
		end
	end)

	t.test("Server-Simulation entscheidet: zu spätes Loslassen zählt nicht", function()
		local session = newSession()
		FishingSession.update(session, 2, GRACE)
		FishingSession.input(session, "Start", 2)
		FishingSession.input(session, "Hold", 2)
		-- Client meldet "Release" erst nach 2,5 s Halten: die Schnur ist laut Server längst gerissen
		t.eq(FishingSession.input(session, "Release", 4.5), "Finished")
		t.eq(session.outcome, "Snapped")
	end)
end
