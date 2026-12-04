--!strict
-- Prüft Argumente, die vom Client kommen. Alles von dort gilt als feindlich, bis es geprüft ist.

local Guard = {}

function Guard.finiteNumber(value: unknown): number?
	if typeof(value) ~= "number" then
		return nil
	end
	local number = value :: number
	if number ~= number or number == math.huge or number == -math.huge then
		return nil
	end
	return number
end

function Guard.integerInRange(value: unknown, min: number, max: number): number?
	local number = Guard.finiteNumber(value)
	if number == nil or number ~= math.floor(number) or number < min or number > max then
		return nil
	end
	return number
end

function Guard.shortString(value: unknown, maxLength: number): string?
	if typeof(value) ~= "string" then
		return nil
	end
	local text = value :: string
	if #text == 0 or #text > maxLength then
		return nil
	end
	return text
end

-- Waagerechter Abstand (X/Z) und Höhenunterschied zwischen zwei Punkten
function Guard.withinHorizontal(a: Vector3, b: Vector3, radius: number, maxHeight: number): boolean
	local dx = a.X - b.X
	local dz = a.Z - b.Z
	return dx * dx + dz * dz <= radius * radius and math.abs(a.Y - b.Y) <= maxHeight
end

return Guard
