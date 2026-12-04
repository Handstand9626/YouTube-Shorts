--!strict
-- Deutsche Zahlenformate für die UI.

local Format = {}

-- 1234567 -> "1.234.567"
function Format.integer(value: number): string
	local negative = value < 0
	local digits = tostring(math.floor(math.abs(value)))
	local groups: { string } = {}
	local length = #digits
	local first = length % 3
	if first > 0 then
		table.insert(groups, string.sub(digits, 1, first))
	end
	for index = first + 1, length, 3 do
		table.insert(groups, string.sub(digits, index, index + 2))
	end
	local text = table.concat(groups, ".")
	return if negative then "-" .. text else text
end

-- 0.0353 -> "3,53 %"
function Format.percent(fraction: number): string
	local text = string.format("%.2f", fraction * 100)
	return (string.gsub(text, "%.", ",")) .. " %"
end

-- 1.25 -> "×1,25"
function Format.multiplier(value: number): string
	local text = string.format("%.2f", value)
	text = string.gsub(text, "0+$", "")
	text = string.gsub(text, "%.$", "")
	return "×" .. (string.gsub(text, "%.", ","))
end

-- 1 -> "1 Münze", 5 -> "5 Münzen"
function Format.coins(amount: number): string
	return Format.integer(amount) .. (if amount == 1 then " Münze" else " Münzen")
end

return Format
