--!strict
-- Gemeinsame Typen für Client und Server.
-- Alles, was über Remotes geht oder in den Konfigurationstabellen steht, ist hier beschrieben,
-- damit beide Seiten dieselbe Form erwarten.

-- Seltenheitsstufen. Weitere Stufen (z. B. "Legendary") zuerst in RarityConfig ergänzen.
export type Rarity = "Common" | "Rare" | "Epic"

-- Fangmethode einer Zone bzw. eines Werkzeugs.
-- Spätere Versionen: "Bow" (Pilzwald, Fangbogen) und "Blaster" (Kristallklippen, Fangblasen-Blaster).
export type CatchMethod = "Rod"

-- Bewegungsart eines Pets auf der Heimatinsel (nur Darstellung, Client-seitig).
export type MoveStyle = "Walk" | "Glide" | "Bob"

export type PetDef = {
	id: string,
	displayName: string,
	rarity: Rarity,
	-- Münzen pro Auszahlungsintervall (EconomyConfig.incomeIntervalSeconds)
	coinsPerInterval: number,
	icon: string,
	moveStyle: MoveStyle,
	moveSpeed: number,
	hoverHeight: number,
}

export type RarityDef = {
	displayName: string,
	order: number,
	color: Color3,
	-- true: Zonen- und Angel-Multiplikator wirken auf das Gewicht dieser Stufe
	boostedByMultipliers: boolean,
}

export type LootEntry = {
	petId: string,
	weight: number,
}

-- Parameter der Schnurspannungs-Anzeige. Werte von 0 (locker) bis 1 (Schnur reißt).
export type MinigameParams = {
	startTension: number,
	riseRate: number, -- Spannung pro Sekunde, solange gehalten wird
	fallRate: number, -- Spannung pro Sekunde, solange losgelassen ist
	greenMin: number,
	greenMax: number,
	requiredGreenTime: number, -- Sekunden (aufsummiert) im grünen Bereich bis zum Fang
	timeLimit: number, -- Sekunden bis der Fisch entwischt
}

-- Teilweise Überschreibung der Standardwerte pro Zone.
export type MinigameOverrides = {
	startTension: number?,
	riseRate: number?,
	fallRate: number?,
	greenMin: number?,
	greenMax: number?,
	requiredGreenTime: number?,
	timeLimit: number?,
}

export type ZoneDef = {
	id: string,
	displayName: string,
	locationId: string,
	catchMethod: CatchMethod,
	-- Wirkt nur auf Pets, deren Seltenheit boostedByMultipliers = true hat
	rarityMultiplier: number,
	loot: { LootEntry },
	minigame: MinigameOverrides?,
}

export type ToolDef = {
	id: string,
	displayName: string,
	catchMethod: CatchMethod,
	rarityMultiplier: number,
	-- Höhere Stufe = besseres Werkzeug (wird nach dem Laden automatisch ausgerüstet)
	tier: number,
	description: string,
	color: Color3,
	accentColor: Color3,
}

export type ShopItemKind = "Tool"

export type ShopItem = {
	id: string,
	kind: ShopItemKind,
	toolId: string,
	price: number,
}

export type ShopDef = {
	id: string,
	displayName: string,
	locationId: string,
	items: { ShopItem },
}

export type DestinationKind = "Location" | "Home"

export type DestinationDef = {
	id: string,
	displayName: string,
	subtitle: string,
	icon: string,
	order: number,
	kind: DestinationKind,
	-- Nur bei kind = "Location": Schlüssel in WorldLayout.locations
	locationId: string?,
}

-- Gespeicherter Datensatz eines gefangenen Pets. Schlüssel in PlayerData.pets ist die Pet-ID ("P1", "P2", …).
export type PetRecord = {
	petId: string,
	serial: number,
	slot: number?, -- 1..slotCount = aktiv auf der Heimatinsel, nil = im Inventar
	caughtAt: number,
	zoneId: string,
}

-- Spielstand eines Spielers (wird im DataStore gespeichert, nur JSON-taugliche Werte).
export type PlayerData = {
	version: number,
	coins: number,
	nextPetSerial: number,
	pets: { [string]: PetRecord },
	ownedTools: { [string]: boolean },
	equippedTool: string,
	stats: {
		totalCatches: number,
		totalCoinsEarned: number,
	},
}

export type DataMode = "Loading" | "Saved" | "Session"

-- Pet, wie es der Client sieht.
export type PetView = {
	uid: string,
	petId: string,
	serial: number,
	slot: number?,
	caughtAt: number,
	zoneId: string,
}

-- Vollständiger Zustand für die UI. Der Server schickt ihn bei jeder Änderung neu.
export type Snapshot = {
	loaded: boolean,
	coins: number,
	pets: { PetView },
	slotCount: number,
	ownedTools: { string },
	equippedTool: string,
	incomePerInterval: number,
	incomeInterval: number,
	dataMode: DataMode,
	totalCatches: number,
}

-- Antwort auf Client-Anfragen (RemoteFunctions). reason ist ein deutscher Text für die UI.
export type ActionResult = {
	ok: boolean,
	reason: string?,
}

export type CastResult = {
	ok: boolean,
	reason: string?,
	attemptId: number?,
	zoneId: string?,
}

export type FishingAction = "Start" | "Hold" | "Release" | "Cancel"

-- Ausgang eines Fangversuchs
export type FishingOutcome = "Caught" | "Snapped" | "Escaped" | "NoReaction" | "Cancelled"

-- Nachricht Server -> Client zum Angeln
export type FishingEventPayload = {
	kind: "Bite" | "Result",
	attemptId: number,
	params: MinigameParams?, -- bei "Bite"
	success: boolean?, -- bei "Result"
	outcome: FishingOutcome?,
	message: string?,
	petId: string?,
	petUid: string?,
	slot: number?,
	chance: number?, -- Fangchance (0..1) des gefangenen Pets in dieser Zone mit dieser Angel
}

export type NotifyKind = "Info" | "Success" | "Warning" | "Error"

export type NotifyPayload = {
	text: string,
	kind: NotifyKind,
}

export type CoinsEarnedPayload = {
	amount: number,
	-- Münzen je belegtem Platz, für die "+N"-Anzeige über den Pets
	perSlot: { [string]: number },
}

return nil
