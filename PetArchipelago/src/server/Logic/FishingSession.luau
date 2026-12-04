--!strict
-- Zustandsautomat eines Fangversuchs (rein, ohne Roblox-Dienste – testbar mit Lune).
--
--   Waiting  → (Wartezeit abgelaufen)  → Bite
--   Bite     → (Client sendet "Start") → Reeling   | (keine Reaktion) → Done/NoReaction
--   Reeling  → (Simulation entscheidet)→ Done/Caught | Done/Snapped | Done/Escaped
--   jede Phase → cancel()             → Done/Cancelled
--
-- Ein Versuch vergibt höchstens ein Pet: claimReward() liefert nur einmal true.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local TensionMinigame = require(Shared.Logic.TensionMinigame)

export type Phase = "Waiting" | "Bite" | "Reeling" | "Done"

-- "Bite": dem Client den Biss melden. "Finished": Ergebnis auswerten und den Versuch entfernen.
export type Event = "Bite" | "Finished"

export type Session = {
	id: number,
	zoneId: string,
	spotId: string,
	toolId: string,
	phase: Phase,
	biteAt: number,
	startDeadline: number,
	params: Types.MinigameParams,
	sim: TensionMinigame.State?,
	lastStepAt: number,
	outcome: Types.FishingOutcome?,
	rewarded: boolean,
}

local FishingSession = {}

function FishingSession.new(
	id: number,
	zoneId: string,
	spotId: string,
	toolId: string,
	now: number,
	biteDelay: number,
	params: Types.MinigameParams
): Session
	return {
		id = id,
		zoneId = zoneId,
		spotId = spotId,
		toolId = toolId,
		phase = "Waiting",
		biteAt = now + biteDelay,
		startDeadline = math.huge,
		params = params,
		sim = nil,
		lastStepAt = now,
		outcome = nil,
		rewarded = false,
	}
end

local function finish(session: Session, outcome: Types.FishingOutcome): Event
	session.phase = "Done"
	session.outcome = outcome
	return "Finished"
end

local function simOutcome(sim: TensionMinigame.State): Types.FishingOutcome?
	if sim.outcome == "Caught" then
		return "Caught"
	elseif sim.outcome == "Snapped" then
		return "Snapped"
	elseif sim.outcome == "Escaped" then
		return "Escaped"
	end
	return nil
end

-- Simulation bis now vorspulen. Gibt "Finished" zurück, wenn sie dabei endet.
local function advance(session: Session, now: number): Event?
	local sim = session.sim
	if sim == nil then
		return nil
	end
	local dt = now - session.lastStepAt
	session.lastStepAt = now
	if dt > 0 then
		TensionMinigame.step(sim, session.params, dt)
	end
	local outcome: Types.FishingOutcome? = simOutcome(sim)
	if outcome then
		return finish(session, outcome)
	end
	return nil
end

-- Regelmäßig (z. B. jeden Heartbeat) aufrufen.
function FishingSession.update(session: Session, now: number, startGrace: number): Event?
	if session.phase == "Waiting" then
		if now >= session.biteAt then
			session.phase = "Bite"
			session.startDeadline = now + startGrace
			return "Bite"
		end
	elseif session.phase == "Bite" then
		if now > session.startDeadline then
			return finish(session, "NoReaction")
		end
	elseif session.phase == "Reeling" then
		return advance(session, now)
	end
	return nil
end

-- Eingabe des Clients verarbeiten. Ungültige Eingaben in der falschen Phase werden ignoriert.
function FishingSession.input(session: Session, action: Types.FishingAction, now: number): Event?
	if session.phase == "Done" then
		return nil
	end
	if action == "Cancel" then
		return finish(session, "Cancelled")
	end
	if action == "Start" then
		if session.phase == "Bite" then
			session.phase = "Reeling"
			session.sim = TensionMinigame.new(session.params)
			session.lastStepAt = now
		end
		return nil
	end
	if session.phase ~= "Reeling" then
		return nil
	end
	local finished: Event? = advance(session, now)
	if finished then
		return finished
	end
	local sim = session.sim
	if sim then
		TensionMinigame.setHolding(sim, action == "Hold")
	end
	return nil
end

-- Abbruch durch den Server (Platz verlassen, Angel weggesteckt, Teleport …)
function FishingSession.cancel(session: Session): Event?
	if session.phase == "Done" then
		return nil
	end
	return finish(session, "Cancelled")
end

-- true genau einmal, wenn der Versuch erfolgreich war.
function FishingSession.claimReward(session: Session): boolean
	if session.phase == "Done" and session.outcome == "Caught" and not session.rewarded then
		session.rewarded = true
		return true
	end
	return false
end

return FishingSession
