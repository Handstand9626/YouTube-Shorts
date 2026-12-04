--!strict
-- Hafen-Shop: zeigt Preis, Wirkung und die Fangchancen vorher/nachher. Kaufen geht nur an der
-- Ladentheke im Hafen; der Server prüft Münzen, Besitz und Abstand.

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local Format = require(Shared.Logic.Format)
local LootTable = require(Shared.Logic.LootTable)
local ShopConfig = require(Shared.Config.ShopConfig)
local ToolConfig = require(Shared.Config.ToolConfig)
local ZoneConfig = require(Shared.Config.ZoneConfig)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)
local Panels = require(UI.Panels)
local State = require(script.Parent.State)
local Notifications = require(script.Parent.Notifications)
local TravelMenu = require(script.Parent.TravelMenu)

local player = Players.LocalPlayer

local DEFAULT_SHOP_ID = "Harbor"

local Shop = {}

local panel: Kit.Panel? = nil
local content: Frame? = nil
local shopId = DEFAULT_SHOP_ID
local busy = false
local lastNear: boolean? = nil

local function counterPosition(id: string): Vector3?
	for _, part in CollectionService:GetTagged("ShopCounter") do
		if part:IsA("BasePart") and part:GetAttribute("ShopId") == id then
			return part.Position
		end
	end
	return nil
end

local function isNearCounter(id: string): boolean
	local counter = counterPosition(id)
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if counter == nil or root == nil or not root:IsA("BasePart") then
		return false
	end
	local dx = root.Position.X - counter.X
	local dz = root.Position.Z - counter.Z
	return dx * dx + dz * dz <= ShopConfig.interactRadius * ShopConfig.interactRadius
end

local function colored(text: string, color: Color3): string
	return `<font color="#{color:ToHex()}">{text}</font>`
end

-- Fangchancen der seltenen und epischen Pets: aktuelle Angel → neue Angel, je Zone
local function chanceLines(current: Types.ToolDef, offered: Types.ToolDef, owned: boolean): string
	local zoneIds: { string } = {}
	for id, zone in ZoneConfig do
		if zone.catchMethod == offered.catchMethod then
			table.insert(zoneIds, id)
		end
	end
	table.sort(zoneIds)
	local lines: { string } = {}
	for _, id in zoneIds do
		local zone = ZoneConfig[id]
		local before = LootTable.adjustedEntries(
			zone.loot,
			zone.rarityMultiplier,
			current.rarityMultiplier,
			PetConfig,
			RarityConfig
		)
		local after = LootTable.adjustedEntries(
			zone.loot,
			zone.rarityMultiplier,
			offered.rarityMultiplier,
			PetConfig,
			RarityConfig
		)
		local parts: { string } = {}
		for _, entry in after do
			if entry.boosted then
				local def = PetConfig[entry.petId]
				local rarity = RarityConfig[def.rarity]
				local label = colored(rarity.displayName, rarity.color)
				if owned or current.id == offered.id then
					table.insert(parts, `{label} {Format.percent(entry.chance)}`)
				else
					local old = LootTable.chanceOf(before, entry.petId)
					table.insert(
						parts,
						`{label} {Format.percent(old)} → <b>{Format.percent(entry.chance)}</b>`
					)
				end
			end
		end
		table.insert(
			lines,
			`<b>{zone.displayName}</b> ({Format.multiplier(zone.rarityMultiplier)}): {table.concat(
				parts,
				" · "
			)}`
		)
	end
	return table.concat(lines, "\n")
end

local function purchase(itemId: string)
	if busy then
		return
	end
	busy = true
	local ok, result = pcall(function(): unknown
		return Net.func("RequestPurchase"):InvokeServer(shopId, itemId)
	end)
	busy = false
	if not ok or typeof(result) ~= "table" then
		Notifications.show("Der Kauf hat nicht geklappt. Versuch es noch einmal.", "Error")
		return
	end
	local response = result :: Types.ActionResult
	if not response.ok then
		Notifications.show(response.reason or "Kauf nicht möglich.", "Warning")
	end
end

local function clear(parent: Instance)
	for _, child in parent:GetChildren() do
		if not child:IsA("UIListLayout") then
			child:Destroy()
		end
	end
end

local function buildItem(
	parent: Instance,
	item: Types.ShopItem,
	snapshot: Types.Snapshot?,
	near: boolean,
	order: number
)
	local tool = ToolConfig.tools[item.toolId]
	if tool == nil then
		return
	end
	local owned = State.ownsTool(item.toolId)
	local equipped = snapshot ~= nil and snapshot.equippedTool == item.toolId
	local currentTool = (snapshot and ToolConfig.tools[snapshot.equippedTool])
		or ToolConfig.tools[ToolConfig.starterToolId]

	local card = Kit.frame(parent, item.id, UDim2.new(1, 0, 0, 300), nil, Theme.colors.card)
	card.LayoutOrder = order
	Kit.corner(card, 16)
	Kit.stroke(card, tool.accentColor, 3)

	Kit.text(card, "Icon", "🎣", UDim2.fromOffset(84, 84), 60, {
		position = UDim2.fromOffset(10, 10),
		alignX = Enum.TextXAlignment.Center,
	})
	Kit.text(card, "Name", tool.displayName, UDim2.new(1, -300, 0, 36), 32, {
		position = UDim2.fromOffset(104, 12),
		font = Theme.headingFont,
	})
	Kit.text(card, "Description", tool.description, UDim2.new(1, -300, 0, 26), 19, {
		position = UDim2.fromOffset(104, 50),
		color = Theme.colors.muted,
		wrap = true,
	})
	Kit.text(
		card,
		"Effect",
		`Wirkung: Seltene & epische Pets {Format.multiplier(tool.rarityMultiplier)} häufiger`,
		UDim2.new(1, -300, 0, 26),
		19,
		{ position = UDim2.fromOffset(104, 78), font = Theme.boldFont, color = Theme.colors.gold }
	)

	local priceTag =
		Kit.text(card, "Price", `{Format.integer(item.price)} 🪙`, UDim2.fromOffset(170, 56), 34, {
			font = Theme.headingFont,
			color = Theme.colors.gold,
			alignX = Enum.TextXAlignment.Center,
		})
	priceTag.AnchorPoint = Vector2.new(1, 0)
	priceTag.Position = UDim2.new(1, -14, 0, 14)
	priceTag.BackgroundTransparency = 0
	priceTag.BackgroundColor3 = Theme.colors.dark
	Kit.corner(priceTag, 14)

	local heading = if owned
		then "Fangchancen mit dieser Angel:"
		else `Fangchancen: {currentTool.displayName} → {tool.displayName}`
	Kit.text(card, "ChanceHeading", heading, UDim2.new(1, -28, 0, 24), 18, {
		position = UDim2.fromOffset(14, 116),
		font = Theme.boldFont,
	})
	Kit.text(card, "Chances", chanceLines(currentTool, tool, owned), UDim2.new(1, -28, 0, 70), 18, {
		position = UDim2.fromOffset(14, 142),
		rich = true,
		wrap = true,
		alignY = Enum.TextYAlignment.Top,
	})

	local button = Kit.button(card, "Buy", "", UDim2.new(1, -28, 0, 60), Theme.colors.gold, 26)
	button.Position = UDim2.new(0, 14, 1, -74)
	local coins = State.coins()
	if owned then
		button.Text = if equipped then "✔ Gekauft – ausgerüstet" else "✔ Gekauft"
		Kit.setEnabled(button, false, Theme.colors.green)
		button.BackgroundColor3 = Theme.colors.green
	elseif snapshot == nil or not snapshot.loaded then
		button.Text = "Lädt …"
		Kit.setEnabled(button, false, Theme.colors.gold)
	elseif not near then
		button.Text = "⚓ Zum Hafen-Shop reisen"
		Kit.setEnabled(button, true, Theme.colors.accent)
		button.Activated:Connect(function()
			TravelMenu.travel(DEFAULT_SHOP_ID)
		end)
	elseif coins < item.price then
		button.Text = `Dir fehlen noch {Format.coins(item.price - coins)}`
		Kit.setEnabled(button, false, Theme.colors.gold)
	else
		button.Text = `Kaufen für {Format.integer(item.price)} 🪙`
		Kit.setEnabled(button, true, Theme.colors.gold)
		button.TextColor3 = Theme.colors.dark
		button.Activated:Connect(function()
			purchase(item.id)
		end)
	end
end

local function render()
	local currentPanel = panel
	local holder = content
	if currentPanel == nil or holder == nil or not currentPanel.root.Visible then
		return
	end
	local shop = ShopConfig.shops[shopId]
	if shop == nil then
		return
	end
	clear(holder)
	currentPanel.title.Text = `🛒 {shop.displayName}`
	local near = isNearCounter(shopId)
	lastNear = near
	local snapshot = State.get()

	local coinsLine = Kit.text(
		holder,
		"Coins",
		`Deine Münzen: 🪙 {Format.integer(State.coins())}`,
		UDim2.new(1, 0, 0, 30),
		24,
		{
			font = Theme.headingFont,
			color = Theme.colors.gold,
		}
	)
	coinsLine.LayoutOrder = 0
	for index, item in shop.items do
		buildItem(holder, item, snapshot, near, index)
	end
	local hint = Kit.text(
		holder,
		"Hint",
		if near
			then "Du stehst an der Ladentheke."
			else "Kaufen kannst du an der Ladentheke im Hafen (Taste E oder antippen).",
		UDim2.new(1, 0, 0, 24),
		17,
		{ color = Theme.colors.muted, font = Theme.boldFont }
	)
	hint.LayoutOrder = #shop.items + 1
end

function Shop.open(id: string?)
	shopId = if id and ShopConfig.shops[id] then id else DEFAULT_SHOP_ID
	if Panels.isOpen("Shop") then
		render()
	else
		Panels.open("Shop")
	end
end

function Shop.init()
	local gui = Screen.create("Shop", 20)
	local newPanel = Kit.panel(gui, "ShopPanel", "🛒 Shop", Vector2.new(760, 520))
	panel = newPanel
	local holder = Kit.group(newPanel.body, "Content", UDim2.fromScale(1, 1))
	Kit.list(holder, Enum.FillDirection.Vertical, 12)
	content = holder

	newPanel.closeButton.Activated:Connect(function()
		Panels.close("Shop")
	end)
	Panels.register("Shop", function()
		Kit.showPanel(newPanel)
		render()
	end, function()
		Kit.hidePanel(newPanel)
	end)

	State.changed.connect(render)
	State.coinsChanged.connect(function()
		render()
	end)

	ProximityPromptService.PromptTriggered:Connect(function(prompt: ProximityPrompt)
		local id = prompt:GetAttribute("OpensShop")
		if typeof(id) == "string" then
			Shop.open(id)
		end
	end)
end

function Shop.start()
	-- Nähe zur Theke prüfen, solange der Shop offen ist (Knopf wechselt zwischen "Kaufen" und "Reisen")
	local elapsed = 0
	RunService.Heartbeat:Connect(function(dt: number)
		elapsed += dt
		if elapsed < 0.5 then
			return
		end
		elapsed = 0
		if Panels.isOpen("Shop") and isNearCounter(shopId) ~= lastNear then
			render()
		end
	end)
end

return Shop
