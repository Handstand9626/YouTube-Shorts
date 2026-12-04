--!strict
-- Fangchancen: Gewichte, Multiplikatoren (nur selten/episch), Würfeln, Konfigurationsprüfung.
return function(t: any)
	local LootTable = t.use("ReplicatedStorage/Shared/Logic/LootTable")
	local Format = t.use("ReplicatedStorage/Shared/Logic/Format")
	local ZoneConfig = t.use("ReplicatedStorage/Shared/Config/ZoneConfig")
	local PetConfig = t.use("ReplicatedStorage/Shared/Config/PetConfig")
	local RarityConfig = t.use("ReplicatedStorage/Shared/Config/RarityConfig")
	local ToolConfig = t.use("ReplicatedStorage/Shared/Config/ToolConfig")

	local function entriesFor(zoneId: string, toolId: string): any
		local zone = ZoneConfig[zoneId]
		local tool = ToolConfig.tools[toolId]
		return LootTable.adjustedEntries(
			zone.loot,
			zone.rarityMultiplier,
			tool.rarityMultiplier,
			PetConfig,
			RarityConfig
		)
	end

	-- Erwartete Werte aus der Vorgabe: neues Gewicht / Summe aller Gewichte
	local EXPECTED = {
		{ "CoralBay_Dock", "BasicRod", 75, 22, 3 },
		{ "CoralBay_Dock", "BetterRod", 70.588235, 25.882353, 3.529412 },
		{ "CoralBay_Rock", "BasicRod", 69.767442, 26.604651, 3.627907 },
		{ "CoralBay_Rock", "BetterRod", 64.864865, 30.918919, 4.216216 },
	}

	for _, row in EXPECTED do
		local zoneId, toolId = row[1], row[2]
		t.test(`Chancen {zoneId} + {toolId}`, function()
			local entries = entriesFor(zoneId, toolId)
			t.near(LootTable.chanceOf(entries, "BubbleCrab") * 100, row[3], 1e-4, "Blasenkrabbe")
			t.near(LootTable.chanceOf(entries, "CoralRay") * 100, row[4], 1e-4, "Korallenrochen")
			t.near(LootTable.chanceOf(entries, "CrownOctopus") * 100, row[5], 1e-4, "Kronen-Oktopus")
			local sum = 0
			for _, entry in entries do
				sum += entry.chance
			end
			t.near(sum, 1, 1e-9, "Summe der Chancen")
		end)
	end

	t.test("Anzeige der Chancen mit zwei Nachkommastellen", function()
		local entries = entriesFor("CoralBay_Rock", "BetterRod")
		t.eq(Format.percent(LootTable.chanceOf(entries, "BubbleCrab")), "64,86 %")
		t.eq(Format.percent(LootTable.chanceOf(entries, "CoralRay")), "30,92 %")
		t.eq(Format.percent(LootTable.chanceOf(entries, "CrownOctopus")), "4,22 %")
	end)

	t.test("Multiplikatoren wirken nur auf seltene und epische Gewichte", function()
		local entries = entriesFor("CoralBay_Rock", "BetterRod")
		for _, entry in entries do
			if entry.petId == "BubbleCrab" then
				t.eq(entry.weight, 75, "Häufig bleibt bei 75")
				t.no(entry.boosted)
			elseif entry.petId == "CoralRay" then
				t.near(entry.weight, 22 * 1.3 * 1.25, 1e-9)
				t.ok(entry.boosted)
			else
				t.near(entry.weight, 3 * 1.3 * 1.25, 1e-9)
			end
		end
	end)

	t.test("Würfeln: Grenzen der Gewichtsbereiche", function()
		local entries = entriesFor("CoralBay_Dock", "BasicRod")
		t.eq(LootTable.roll(entries, 0), "BubbleCrab")
		t.eq(LootTable.roll(entries, 0.7499), "BubbleCrab")
		t.eq(LootTable.roll(entries, 0.75), "CoralRay")
		t.eq(LootTable.roll(entries, 0.9699), "CoralRay")
		t.eq(LootTable.roll(entries, 0.97), "CrownOctopus")
		t.eq(LootTable.roll(entries, 0.999999), "CrownOctopus")
		t.eq(LootTable.roll(entries, 1), "CrownOctopus", "1 wird auf den letzten Eintrag geklemmt")
		t.eq(LootTable.roll(entries, -5), "BubbleCrab", "negative Werte werden geklemmt")
	end)

	t.test("Würfeln über ein gleichmäßiges Raster trifft die Chancen", function()
		local entries = entriesFor("CoralBay_Rock", "BetterRod")
		local counts: { [string]: number } = {}
		local steps = 100000
		for i = 0, steps - 1 do
			local petId = LootTable.roll(entries, (i + 0.5) / steps)
			counts[petId] = (counts[petId] or 0) + 1
		end
		for _, entry in entries do
			t.near((counts[entry.petId] or 0) / steps, entry.chance, 1e-4, entry.petId)
		end
	end)

	t.test("Konfiguration ist gültig", function()
		t.deepEq(LootTable.validateZones(ZoneConfig, PetConfig, RarityConfig), {})
	end)

	t.test("Konfigurationsfehler werden gemeldet", function()
		local broken = {
			A = { id = "B", rarityMultiplier = 0, loot = { { petId = "Nope", weight = 0 } } },
			Empty = { id = "Empty", rarityMultiplier = 1, loot = {} },
		}
		local problems = LootTable.validateZones(broken, PetConfig, RarityConfig)
		t.eq(#problems, 5, table.concat(problems, " | "))
	end)

	t.test("Unbekanntes Pet in der Loot-Tabelle bricht ab", function()
		t.fails(function()
			LootTable.adjustedEntries({ { petId = "Nope", weight = 1 } }, 1, 1, PetConfig, RarityConfig)
		end)
	end)
end
