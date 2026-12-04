--!strict
-- Schnurspannungs-Anzeige als reine Simulation.
-- Server (verbindlich) und Client (Anzeige/Vorhersage) rechnen mit demselben Modul.
--
-- Halten erhöht die Spannung mit riseRate, Loslassen senkt sie mit fallRate (nicht unter 0).
-- Erfolg:  requiredGreenTime Sekunden (aufsummiert) im grünen Bereich [greenMin, greenMax]
-- Fehler:  Spannung erreicht 1 → "Snapped" (Schnur gerissen)
--          timeLimit abgelaufen → "Escaped" (entwischt)
--
-- step() rechnet die Strecke zwischen zwei Eingaben exakt aus (die Spannung ist dazwischen linear),
-- deshalb hängt das Ergebnis nicht von der Bildrate oder der Häufigkeit der Aufrufe ab.

local Types = require(script.Parent.Parent.Types)

export type Outcome = "Running" | "Caught" | "Snapped" | "Escaped"

export type State = {
	tension: number,
	greenTime: number,
	elapsed: number,
	holding: boolean,
	outcome: Outcome,
}

local EPSILON = 1e-9

local TensionMinigame = {}

function TensionMinigame.merge(
	base: Types.MinigameParams,
	overrides: Types.MinigameOverrides?
): Types.MinigameParams
	local o: Types.MinigameOverrides = overrides or {}
	return {
		startTension = o.startTension or base.startTension,
		riseRate = o.riseRate or base.riseRate,
		fallRate = o.fallRate or base.fallRate,
		greenMin = o.greenMin or base.greenMin,
		greenMax = o.greenMax or base.greenMax,
		requiredGreenTime = o.requiredGreenTime or base.requiredGreenTime,
		timeLimit = o.timeLimit or base.timeLimit,
	}
end

function TensionMinigame.isValid(p: Types.MinigameParams): boolean
	return p.riseRate > 0
		and p.fallRate > 0
		and p.greenMin > 0
		and p.greenMin < p.greenMax
		and p.greenMax < 1
		and p.startTension >= 0
		and p.startTension < 1
		and p.requiredGreenTime > 0
		and p.timeLimit > p.requiredGreenTime
end

function TensionMinigame.new(p: Types.MinigameParams): State
	return {
		tension = p.startTension,
		greenTime = 0,
		elapsed = 0,
		holding = false,
		outcome = "Running",
	}
end

function TensionMinigame.setHolding(s: State, holding: boolean)
	s.holding = holding
end

function TensionMinigame.isGreen(s: State, p: Types.MinigameParams): boolean
	return s.tension >= p.greenMin and s.tension <= p.greenMax
end

function TensionMinigame.progress(s: State, p: Types.MinigameParams): number
	return math.clamp(s.greenTime / p.requiredGreenTime, 0, 1)
end

-- Zeitfenster [enter, exit] (relativ zum Schrittbeginn), in dem die Spannung im grünen Bereich liegt.
local function greenWindow(s: State, p: Types.MinigameParams): (number, number)
	local t0 = s.tension
	if s.holding then
		return math.max(0, (p.greenMin - t0) / p.riseRate), (p.greenMax - t0) / p.riseRate
	else
		return math.max(0, (t0 - p.greenMax) / p.fallRate), (t0 - p.greenMin) / p.fallRate
	end
end

-- Spielt dt Sekunden mit dem aktuellen Halte-Zustand vor.
function TensionMinigame.step(s: State, p: Types.MinigameParams, dt: number)
	if s.outcome ~= "Running" or dt <= 0 then
		return
	end

	local remaining = p.timeLimit - s.elapsed
	if remaining <= EPSILON then
		s.outcome = "Escaped"
		return
	end
	local span = math.min(dt, remaining)
	local t0 = s.tension
	local needed = p.requiredGreenTime - s.greenTime
	local enter, exit = greenWindow(s, p)
	local hasGreen = exit > enter

	-- Zeitpunkt (relativ), an dem genug grüne Zeit erreicht ist
	local caughtAt = math.huge
	if hasGreen and enter + needed <= math.min(exit, span) + EPSILON then
		caughtAt = enter + needed
	end

	-- Zeitpunkt, an dem die Schnur reißt (nur beim Halten)
	local snapAt = if s.holding then (1 - t0) / p.riseRate else math.huge

	local function tensionAfter(time: number): number
		if s.holding then
			return math.min(1, t0 + p.riseRate * time)
		end
		return math.max(0, t0 - p.fallRate * time)
	end

	if caughtAt <= span and caughtAt <= snapAt then
		s.greenTime = p.requiredGreenTime
		s.tension = tensionAfter(caughtAt)
		s.elapsed += caughtAt
		s.outcome = "Caught"
		return
	end

	if snapAt <= span then
		if hasGreen then
			s.greenTime += math.max(0, math.min(exit, snapAt) - enter)
		end
		s.tension = 1
		s.elapsed += snapAt
		s.outcome = "Snapped"
		return
	end

	if hasGreen then
		s.greenTime += math.max(0, math.min(exit, span) - enter)
	end
	s.tension = tensionAfter(span)
	s.elapsed += span
	if s.elapsed >= p.timeLimit - EPSILON then
		s.outcome = "Escaped"
	end
end

return TensionMinigame
