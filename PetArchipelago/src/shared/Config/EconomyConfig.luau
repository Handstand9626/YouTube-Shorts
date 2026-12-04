--!strict
-- MÜNZEN
-- Aktive Pets zahlen alle incomeIntervalSeconds ihren Ertrag (PetConfig.coinsPerInterval) aus,
-- solange ihr Besitzer im Spiel ist – auch während er angelt oder woanders unterwegs ist.

local EconomyConfig = {
	incomeIntervalSeconds = 10,
	startingCoins = 0,
	-- Obergrenze gegen kaputte Speicherstände
	maxCoins = 1e12,
}

return table.freeze(EconomyConfig)
