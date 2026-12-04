--!strict
-- Inventar, Pet-Plätze, Einkommen, Spielstand-Bereinigung und Shop-Regeln.
return function(t: any)
	local PetInventory = t.use("ServerScriptService/Server/Logic/PetInventory")
	local Schema = t.use("ServerScriptService/Server/Logic/PlayerDataSchema")
	local ShopLogic = t.use("ServerScriptService/Server/Logic/ShopLogic")
	local PetConfig = t.use("ReplicatedStorage/Shared/Config/PetConfig")
	local ToolConfig = t.use("ReplicatedStorage/Shared/Config/ToolConfig")
	local ShopConfig = t.use("ReplicatedStorage/Shared/Config/ShopConfig")
	local EconomyConfig = t.use("ReplicatedStorage/Shared/Config/EconomyConfig")

	local SLOTS = 3
	local ctx = {
		starterToolId = ToolConfig.starterToolId,
		startingCoins = EconomyConfig.startingCoins,
		maxCoins = EconomyConfig.maxCoins,
		slotCount = SLOTS,
		tools = ToolConfig.tools,
	}

	local function fresh(): any
		return Schema.default(ctx)
	end

	-- Inventar und Plätze ------------------------------------------------------------------------------

	t.test("Die ersten drei Pets besetzen automatisch freie Plätze", function()
		local data = fresh()
		local uid1, slot1 = PetInventory.addPet(data, "BubbleCrab", "CoralBay_Dock", 0, SLOTS)
		local uid2, slot2 = PetInventory.addPet(data, "CoralRay", "CoralBay_Dock", 1, SLOTS)
		local uid3, slot3 = PetInventory.addPet(data, "BubbleCrab", "CoralBay_Rock", 2, SLOTS)
		local uid4, slot4 = PetInventory.addPet(data, "CrownOctopus", "CoralBay_Rock", 3, SLOTS)
		t.eq(slot1, 1)
		t.eq(slot2, 2)
		t.eq(slot3, 3)
		t.eq(slot4, nil, "viertes Pet geht ins Inventar")
		t.eq(data.pets[uid4].slot, nil)
		t.deepEq({ uid1, uid2, uid3, uid4 }, { "P1", "P2", "P3", "P4" })
		t.eq(data.stats.totalCatches, 4)
	end)

	t.test("Duplikate bekommen eigene IDs", function()
		local data = fresh()
		local a = PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS)
		local b = PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS)
		t.ok(a ~= b)
		t.eq(data.pets[a].petId, data.pets[b].petId)
	end)

	t.test("Beschädigter Zähler überschreibt nie ein vorhandenes Pet", function()
		local data = fresh()
		local first = PetInventory.addPet(data, "CrownOctopus", "Z", 0, SLOTS)
		data.nextPetSerial = 1 -- zeigt wieder auf P1
		local second = PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS)
		t.ok(first ~= second)
		t.eq(data.pets[first].petId, "CrownOctopus")
	end)

	t.test("Platz tauschen und ins Inventar legen", function()
		local data = fresh()
		local a = PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS) -- Platz 1
		local b = PetInventory.addPet(data, "CoralRay", "Z", 0, SLOTS) -- Platz 2
		PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS) -- Platz 3
		local d = PetInventory.addPet(data, "CrownOctopus", "Z", 0, SLOTS) -- Inventar

		-- aktives Pet auf belegten Platz: die beiden tauschen
		t.ok(PetInventory.setSlot(data, a, 2, SLOTS))
		t.eq(data.pets[a].slot, 2)
		t.eq(data.pets[b].slot, 1)

		-- Inventar-Pet auf belegten Platz: bisheriges Pet geht ins Inventar
		t.ok(PetInventory.setSlot(data, d, 1, SLOTS))
		t.eq(data.pets[d].slot, 1)
		t.eq(data.pets[b].slot, nil)

		-- zurück ins Inventar, Platz wird frei
		t.ok(PetInventory.setSlot(data, d, 0, SLOTS))
		t.eq(data.pets[d].slot, nil)
		t.eq(PetInventory.firstFreeSlot(data, SLOTS), 1)
	end)

	t.test("Ungültige Platzwechsel werden abgelehnt", function()
		local data = fresh()
		local a = PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS)
		local cases = {
			{ a, 4 },
			{ a, -1 },
			{ a, 1.5 },
			{ a, 1 }, -- steht schon dort
			{ "P99", 2 }, -- gibt es nicht
		}
		for _, case in cases do
			local ok, reason = PetInventory.setSlot(data, case[1], case[2], SLOTS)
			t.no(ok, `{case[1]} -> {case[2]}`)
			t.ok(type(reason) == "string")
		end
		PetInventory.setSlot(data, a, 0, SLOTS)
		t.no((PetInventory.setSlot(data, a, 0, SLOTS)), "schon im Inventar")
	end)

	t.test("Nur aktive Pets bringen Münzen", function()
		local data = fresh()
		PetInventory.addPet(data, "BubbleCrab", "Z", 0, SLOTS) -- 1
		PetInventory.addPet(data, "CoralRay", "Z", 0, SLOTS) -- 3
		local octo = PetInventory.addPet(data, "CrownOctopus", "Z", 0, SLOTS) -- 8
		PetInventory.addPet(data, "CrownOctopus", "Z", 0, SLOTS) -- Inventar
		t.eq(PetInventory.incomePerInterval(data, PetConfig, SLOTS), 12)
		t.deepEq(PetInventory.incomeBySlot(data, PetConfig, SLOTS), { 1, 3, 8 })
		PetInventory.setSlot(data, octo, 0, SLOTS)
		t.eq(PetInventory.incomePerInterval(data, PetConfig, SLOTS), 4)
	end)

	t.test("Pet-Werte aus der Vorgabe", function()
		t.eq(PetConfig.BubbleCrab.coinsPerInterval, 1)
		t.eq(PetConfig.CoralRay.coinsPerInterval, 3)
		t.eq(PetConfig.CrownOctopus.coinsPerInterval, 8)
		t.eq(EconomyConfig.incomeIntervalSeconds, 10)
	end)

	-- Spielstand ------------------------------------------------------------------------------------

	t.test("Neuer Spielstand", function()
		local data = fresh()
		t.eq(data.coins, 0)
		t.eq(data.equippedTool, "BasicRod")
		t.ok(data.ownedTools.BasicRod)
		t.eq(next(data.pets), nil)
	end)

	t.test("Unbrauchbare Daten ergeben einen neuen Spielstand", function()
		for _, raw in { nil, 5, "x", true } do
			t.deepEq(Schema.reconcile(raw, ctx), fresh())
		end
	end)

	t.test("Bereinigung: Münzen, Plätze, Werkzeuge, Zähler", function()
		local raw = {
			version = 1,
			coins = -0 / 0, -- NaN
			nextPetSerial = 2,
			pets = {
				P1 = { petId = "BubbleCrab", serial = 1, slot = 1, caughtAt = 0, zoneId = "Z" },
				P5 = { petId = "CoralRay", serial = 5, slot = 1, caughtAt = 0, zoneId = "Z" }, -- doppelter Platz
				P6 = { petId = "CoralRay", serial = 6, slot = 9, caughtAt = 0, zoneId = "Z" }, -- ungültiger Platz
				P7 = { petId = 42 }, -- kaputt
				Bad = "x",
			},
			ownedTools = { BetterRod = true, Ghost = true },
			equippedTool = "Ghost",
			stats = { totalCatches = -3 },
		}
		local data = Schema.reconcile(raw, ctx)
		t.eq(data.coins, 0, "NaN -> 0")
		t.eq(data.pets.P1.slot, 1, "kleinere Seriennummer behält den Platz")
		t.eq(data.pets.P5.slot, nil)
		t.eq(data.pets.P6.slot, nil)
		t.eq(data.pets.P7, nil)
		t.eq(data.pets.Bad, nil)
		t.eq(data.nextPetSerial, 7, "Zähler hinter der höchsten Seriennummer")
		t.ok(data.ownedTools.BasicRod, "Startangel immer vorhanden")
		t.eq(data.equippedTool, "BetterRod", "unbekannte Angel -> beste eigene")
		t.eq(data.stats.totalCatches, 0)
		t.eq(data.stats.totalCoinsEarned, 0)
		t.eq(raw.pets.P5.slot, 1, "Eingabe bleibt unverändert")
	end)

	t.test("Münzen werden auf das Maximum begrenzt", function()
		local data = Schema.reconcile({ coins = math.huge }, ctx)
		t.eq(data.coins, 0, "unendlich ist ungültig")
		data = Schema.reconcile({ coins = EconomyConfig.maxCoins * 10 }, ctx)
		t.eq(data.coins, EconomyConfig.maxCoins)
		data = Schema.reconcile({ coins = 12.9 }, ctx)
		t.eq(data.coins, 12)
	end)

	-- Shop ------------------------------------------------------------------------------------------

	local harbor = ShopConfig.shops.Harbor
	local betterRod = ShopLogic.findItem(harbor, "BetterRod")

	t.test("Bessere Angel kostet 15 Münzen und gibt ×1,25", function()
		t.ok(betterRod)
		t.eq(betterRod.price, 15)
		t.eq(ToolConfig.tools[betterRod.toolId].rarityMultiplier, 1.25)
		t.eq(ShopLogic.findItem(harbor, "Nope"), nil)
	end)

	t.test("Kauf nur mit genug Münzen", function()
		local data = fresh()
		data.coins = 10
		local ok, reason = ShopLogic.canPurchase(data, betterRod, ToolConfig.tools)
		t.no(ok)
		t.eq(reason, "Dir fehlen noch 5 Münzen.")
		data.coins = 14
		local _, reasonOne = ShopLogic.canPurchase(data, betterRod, ToolConfig.tools)
		t.eq(reasonOne, "Dir fehlen noch 1 Münze.")
		data.coins = 15
		t.ok((ShopLogic.canPurchase(data, betterRod, ToolConfig.tools)))
	end)

	t.test("Kauf zieht Münzen ab, schaltet frei und rüstet aus – kein zweiter Kauf", function()
		local data = fresh()
		data.coins = 20
		ShopLogic.applyPurchase(data, betterRod)
		t.eq(data.coins, 5)
		t.ok(data.ownedTools.BetterRod)
		t.eq(data.equippedTool, "BetterRod")
		data.coins = 100
		local ok, reason = ShopLogic.canPurchase(data, betterRod, ToolConfig.tools)
		t.no(ok)
		t.eq(reason, "Du besitzt diese Angel bereits.")
	end)

	t.test("Unbekannte Angel im Shop wird abgelehnt", function()
		local data = fresh()
		data.coins = 100
		local ok = ShopLogic.canPurchase(
			data,
			{ id = "X", kind = "Tool", toolId = "Ghost", price = 1 },
			ToolConfig.tools
		)
		t.no(ok)
	end)
end
