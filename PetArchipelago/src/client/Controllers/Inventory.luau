--!strict
-- Pet-Inventar: alle gefangenen Pets (Duplikate einzeln mit eigener ID), die drei Plätze der
-- Heimatinsel und Knöpfe zum Tauschen. Die Änderung selbst prüft und bucht der Server.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local Format = require(Shared.Logic.Format)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)
local ZoneConfig = require(Shared.Config.ZoneConfig)
local EconomyConfig = require(Shared.Config.EconomyConfig)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)
local Panels = require(UI.Panels)
local State = require(script.Parent.State)
local Notifications = require(script.Parent.Notifications)

local Inventory = {}

local panel: Kit.Panel? = nil
local slotRow: Frame? = nil
local list: ScrollingFrame? = nil
local summary: TextLabel? = nil
local busy = false

local function rarityOf(petId: string): Types.RarityDef?
	local def = PetConfig[petId]
	return if def then RarityConfig[def.rarity] else nil
end

local function clearChildren(parent: Instance, keepClass: string)
	for _, child in parent:GetChildren() do
		if not child:IsA(keepClass) then
			child:Destroy()
		end
	end
end

local function requestSlot(uid: string, slot: number)
	if busy then
		return
	end
	busy = true
	local ok, result = pcall(function(): unknown
		return Net.func("RequestSetSlot"):InvokeServer(uid, slot)
	end)
	busy = false
	if not ok or typeof(result) ~= "table" then
		Notifications.show("Das hat nicht geklappt. Versuch es noch einmal.", "Error")
		return
	end
	local response = result :: Types.ActionResult
	if not response.ok then
		Notifications.show(response.reason or "Das geht gerade nicht.", "Warning")
	end
end

local function buildSlotOverview(snapshot: Types.Snapshot)
	local row = slotRow
	if row == nil then
		return
	end
	clearChildren(row, "UIListLayout")
	local bySlot: { [number]: Types.PetView } = {}
	for _, pet in snapshot.pets do
		local slot = pet.slot
		if slot then
			bySlot[slot] = pet
		end
	end
	local width = 220
	for slot = 1, snapshot.slotCount do
		local pet = bySlot[slot]
		local box = Kit.frame(row, `Slot{slot}`, UDim2.fromOffset(width, 76), nil, Theme.colors.card)
		box.LayoutOrder = slot
		Kit.corner(box, 12)
		local def = pet and PetConfig[pet.petId]
		local rarity = pet and rarityOf(pet.petId)
		Kit.stroke(box, if rarity then rarity.color else Theme.colors.disabled, 2)
		Kit.text(box, "Number", `Platz {slot}`, UDim2.new(1, -16, 0, 22), 17, {
			position = UDim2.fromOffset(8, 4),
			color = Theme.colors.muted,
			font = Theme.boldFont,
		})
		local text = if def then `{def.icon} {def.displayName}` else "– frei –"
		Kit.text(box, "Occupant", text, UDim2.new(1, -16, 0, 34), 22, {
			position = UDim2.fromOffset(8, 30),
			font = Theme.headingFont,
			color = if def then Theme.colors.text else Theme.colors.muted,
		})
	end
end

local function slotButton(parent: Instance, label: string, active: boolean, onClick: () -> ()): TextButton
	local button = Kit.button(
		parent,
		label,
		label,
		UDim2.fromOffset(44, 36),
		if active then Theme.colors.green else Theme.colors.panelLight,
		18
	)
	button.Activated:Connect(function()
		if not active then
			onClick()
		end
	end)
	return button
end

local function buildCard(parent: Instance, pet: Types.PetView, order: number, slotCount: number)
	local def = PetConfig[pet.petId]
	local rarity = rarityOf(pet.petId)
	local card = Kit.frame(parent, pet.uid, UDim2.fromOffset(0, 0), nil, Theme.colors.card)
	card.LayoutOrder = order
	Kit.corner(card, 14)
	Kit.stroke(card, if rarity then rarity.color else Theme.colors.disabled, 3)

	Kit.text(card, "Icon", if def then def.icon else "❔", UDim2.fromOffset(64, 64), 46, {
		position = UDim2.fromOffset(8, 8),
		alignX = Enum.TextXAlignment.Center,
	})
	Kit.text(card, "Name", if def then def.displayName else pet.petId, UDim2.new(1, -84, 0, 28), 24, {
		position = UDim2.fromOffset(76, 8),
		font = Theme.headingFont,
	})
	local rarityText = if rarity then rarity.displayName else "?"
	local income = if def then def.coinsPerInterval else 0
	Kit.text(
		card,
		"Info",
		`<font color="#{if rarity then rarity.color:ToHex() else "aaaaaa"}">{rarityText}</font> · +{Format.coins(
			income
		)} / {EconomyConfig.incomeIntervalSeconds} s`,
		UDim2.new(1, -84, 0, 22),
		17,
		{ position = UDim2.fromOffset(76, 38), rich = true, font = Theme.boldFont }
	)
	local zone = ZoneConfig[pet.zoneId]
	local statusText = if pet.slot then `Aktiv auf Platz {pet.slot}` else "Im Inventar"
	local zoneText = if zone then " · " .. zone.displayName else ""
	Kit.text(card, "Status", `#{pet.serial} · {statusText}{zoneText}`, UDim2.new(1, -16, 0, 20), 15, {
		position = UDim2.fromOffset(8, 76),
		color = if pet.slot then Theme.colors.green else Theme.colors.muted,
		font = Theme.boldFont,
	})

	local actions = Kit.group(card, "Actions", UDim2.new(1, -16, 0, 36), UDim2.fromOffset(8, 102))
	Kit.list(
		actions,
		Enum.FillDirection.Horizontal,
		6,
		Enum.HorizontalAlignment.Left,
		Enum.VerticalAlignment.Center
	)
	for slot = 1, slotCount do
		local button = slotButton(actions, tostring(slot), pet.slot == slot, function()
			requestSlot(pet.uid, slot)
		end)
		button.LayoutOrder = slot
	end
	local storeButton =
		Kit.button(actions, "Store", "Inventar", UDim2.fromOffset(96, 36), Theme.colors.panelLight, 17)
	storeButton.LayoutOrder = slotCount + 1
	if pet.slot == nil then
		Kit.setEnabled(storeButton, false, Theme.colors.panelLight)
	else
		storeButton.Activated:Connect(function()
			requestSlot(pet.uid, 0)
		end)
	end
end

local function render()
	local currentPanel = panel
	local scroll = list
	local snapshot = State.get()
	if currentPanel == nil or scroll == nil or not currentPanel.root.Visible then
		return
	end
	clearChildren(scroll, "UIGridLayout")
	local summaryLabel = summary
	if snapshot == nil or not snapshot.loaded then
		if summaryLabel then
			summaryLabel.Text = "Spielstand wird geladen …"
		end
		return
	end
	buildSlotOverview(snapshot)
	if summaryLabel then
		summaryLabel.Text = if #snapshot.pets == 0
			then "Noch keine Pets. Wirf am Holzsteg in der Korallenbucht die Angel aus!"
			else `{#snapshot.pets} Pets · Einkommen: +{Format.coins(snapshot.incomePerInterval)} alle {snapshot.incomeInterval} s · Tippe 1–{snapshot.slotCount}, um ein Pet auf einen Platz zu setzen (belegte Plätze werden getauscht).`
	end

	-- Aktive Pets zuerst (nach Platz), danach das Inventar (neueste zuerst)
	local pets = table.clone(snapshot.pets)
	table.sort(pets, function(a: Types.PetView, b: Types.PetView): boolean
		local aSlot = a.slot
		local bSlot = b.slot
		if aSlot and bSlot then
			return aSlot < bSlot
		elseif aSlot then
			return true
		elseif bSlot then
			return false
		end
		return a.serial > b.serial
	end)
	for index, pet in pets do
		buildCard(scroll, pet, index, snapshot.slotCount)
	end
end

function Inventory.init()
	local gui = Screen.create("Inventory", 20)
	local newPanel = Kit.panel(gui, "InventoryPanel", "🐾 Deine Pets", Vector2.new(780, 560))
	panel = newPanel

	local row = Kit.group(newPanel.body, "Slots", UDim2.new(1, 0, 0, 76))
	Kit.list(row, Enum.FillDirection.Horizontal, 12, Enum.HorizontalAlignment.Center)
	slotRow = row

	local summaryLabel = Kit.text(newPanel.body, "Summary", "", UDim2.new(1, 0, 0, 44), 16, {
		position = UDim2.fromOffset(0, 82),
		color = Theme.colors.muted,
		wrap = true,
		font = Theme.boldFont,
	})
	summary = summaryLabel

	local scroll = Instance.new("ScrollingFrame")
	scroll.Name = "List"
	scroll.Size = UDim2.new(1, 0, 1, -134)
	scroll.Position = UDim2.fromOffset(0, 134)
	scroll.BackgroundTransparency = 1
	scroll.BorderSizePixel = 0
	scroll.ScrollBarThickness = 8
	scroll.ScrollingDirection = Enum.ScrollingDirection.Y
	scroll.CanvasSize = UDim2.fromScale(0, 0)
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.Parent = newPanel.body
	local grid = Instance.new("UIGridLayout")
	grid.CellSize = UDim2.fromOffset(362, 146)
	grid.CellPadding = UDim2.fromOffset(12, 12)
	grid.SortOrder = Enum.SortOrder.LayoutOrder
	grid.Parent = scroll
	list = scroll

	newPanel.closeButton.Activated:Connect(function()
		Panels.close("Inventory")
	end)
	Panels.register("Inventory", function()
		Kit.showPanel(newPanel)
		render()
	end, function()
		Kit.hidePanel(newPanel)
	end)
	State.changed.connect(render)
end

return Inventory
