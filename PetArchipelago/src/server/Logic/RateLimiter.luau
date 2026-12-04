--!strict
-- Token-Bucket pro Schlüssel (meist pro Spieler). Schützt Remotes vor Spam.
-- remove(key) beim Verlassen des Spielers aufrufen, sonst bleibt der Eintrag im Speicher.

export type RateLimiter = {
	allow: (key: any) -> boolean,
	remove: (key: any) -> (),
}

type Bucket = {
	tokens: number,
	last: number,
}

local RateLimiter = {}

function RateLimiter.new(ratePerSecond: number, burst: number, clock: (() -> number)?): RateLimiter
	local now = clock or os.clock
	local buckets: { [any]: Bucket } = {}

	local function allow(key: any): boolean
		local time = now()
		local bucket = buckets[key]
		if bucket == nil then
			bucket = { tokens = burst, last = time }
			buckets[key] = bucket
		end
		bucket.tokens = math.min(burst, bucket.tokens + (time - bucket.last) * ratePerSecond)
		bucket.last = time
		if bucket.tokens < 1 then
			return false
		end
		bucket.tokens -= 1
		return true
	end

	local function remove(key: any)
		buckets[key] = nil
	end

	return {
		allow = allow,
		remove = remove,
	}
end

return RateLimiter
