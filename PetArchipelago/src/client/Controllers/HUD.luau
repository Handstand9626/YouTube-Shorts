--!strict
-- HUD: Münzen mit Auszahlungs-Fortschritt, aktueller Ort, Speicherstatus, Menü-Knöpfe und
-- ein Ziel-Hinweis, der durch die erste Spielrunde führt.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local Format = require(Shared.Logic.Format)
local TravelConfig = require(Shared.Config.TravelConfig)
local ShopConfig = require(Shared.Config.ShopConfig)
local ToolConfig = require(Shared.Config.ToolConfig)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)
local Panels = require(UI.Panels)
local State = require(script.Parent.State)

local player = Players.LocalPlayer

local HUD = {}

local coinsLabel: TextLabel? = nil
local coinsPill: Frame? = nil
local incomeLabel: TextLabel? = nil
local incomeFill: Frame? = nil
local locationLabel: TextLabel? = nil
local dataBadge: TextLabel? = nil
local objectiveLabel: TextLabel? = nil
local visitedHome = false
local shownCoins = 0
local coinTween: Tween? = nil
local coinValue: NumberValue? = nil

local function locationName(locationId: string): string
	if locationId == "Home" then
		return "Deine Heimatinsel"
	end
	for _, destination in TravelConfig.destinations do
		if destination.id == locationId then
			return destination.displayName
		end
	end
	return locationId
end

-- Nächster Artikel im Hafen-Shop, den der Spieler noch nicht besitzt
local function nextShopGoal(): (string?, number?)
	for _, shop in ShopConfig.shops do
		for _, item in shop.items do
			if not State.ownsTool(item.toolId) then
				local tool = ToolConfig.tools[item.toolId]
				return if tool then tool.displayName else item.id, item.price
			end
		end
	end
	return nil, nil
end

local function objectiveText(): string
	local snapshot = State.get()
	if snapshot == nil or not snapshot.loaded then
		return "Spielstand wird geladen …"
	end
	if #snapshot.pets == 0 then
		return "Geh zum Holzsteg (🎣) und wirf die Angel aus."
	end
	if not visitedHome then
		return "Reise zu deiner Heimatinsel (🧭 Reisen) und sieh dir dein Pet an."
	end
	if snapshot.incomePerInterval <= 0 then
		return "Setze ein Pet auf einen Platz (🐾 Pets), damit es Münzen verdient."
	end
	local itemName, price = nextShopGoal()
	if itemName and price then
		local coins = State.coins()
		if coins < price then
			return `Deine Pets verdienen Münzen: {Format.integer(coins)} / {Format.integer(price)} für die {itemName}.`
		end
		return `Kaufe die {itemName} im Hafen-Shop (🧭 Reisen → Hafen-Shop).`
	end
	return "Angle an der Felszunge – dort beißen seltene Pets öfter!"
end

local function refreshObjective()
	local label = objectiveLabel
	if label then
		label.Text = objectiveText()
	end
end

local function setCoinsText(value: number)
	local label = coinsLabel
	if label then
		label.Text = Format.integer(value)
	end
end

-- Münzstand zählt sichtbar hoch
local function animateCoins(target: number)
	local value = coinValue
	if value == nil then
		return
	end
	if coinTween then
		coinTween:Cancel()
	end
	value.Value = shownCoins
	local tween = TweenService:Create(value, TweenInfo.new(0.5, Enum.EasingStyle.Quad), { Value = target })
	coinTween = tween
	tween:Play()
end

local function refreshDataBadge()
	local badge = dataBadge
	local snapshot = State.get()
	if badge == nil then
		return
	end
	local mode: Types.DataMode = if snapshot then snapshot.dataMode else "Loading"
	if mode == "Saved" then
		badge.Text = "💾 Wird gespeichert"
		badge.BackgroundColor3 = Theme.colors.green
	elseif mode == "Session" then
		badge.Text = "⚠ Sitzungsdaten – nicht gespeichert"
		badge.BackgroundColor3 = Theme.colors.orange
	else
		badge.Text = "⏳ Lädt …"
		badge.BackgroundColor3 = Theme.colors.disabled
	end
end

local function refreshIncome()
	local label = incomeLabel
	local fill = incomeFill
	if label == nil or fill == nil then
		return
	end
	local perTick = player:GetAttribute("IncomePerTick")
	local nextAt = player:GetAttribute("NextIncomeAt")
	local snapshot = State.get()
	local interval = if snapshot then snapshot.incomeInterval else 10
	if typeof(perTick) == "number" and perTick > 0 and typeof(nextAt) == "number" and nextAt > 0 then
		local remaining = math.max(0, nextAt - Workspace:GetServerTimeNow())
		label.Text = `+{Format.coins(perTick)} alle {interval} s · noch {math.ceil(remaining)} s`
		fill.Size = UDim2.fromScale(math.clamp(1 - remaining / interval, 0, 1), 1)
	else
		label.Text = "Keine Pets auf der Heimatinsel"
		fill.Size = UDim2.fromScale(0, 1)
	end
end

local function floatingGain(amount: number)
	local pill = coinsPill
	if pill == nil then
		return
	end
	local label = Kit.text(pill, "Gain", `+{Format.integer(amount)}`, UDim2.fromOffset(120, 36), 30, {
		color = Theme.colors.gold,
		font = Theme.headingFont,
		position = UDim2.new(1, 8, 0, 14),
	})
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 2
	stroke.Color = Color3.new(0, 0, 0)
	stroke.Transparency = 0.4
	stroke.Parent = label
	local rise = TweenInfo.new(1.1, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	TweenService:Create(label, rise, { Position = UDim2.new(1, 8, 0, -22), TextTransparency = 1 }):Play()
	TweenService:Create(stroke, rise, { Transparency = 1 }):Play()
	task.delay(1.2, function()
		label:Destroy()
	end)
end

local function buildCoins(gui: ScreenGui)
	local pill =
		Kit.frame(gui, "Coins", UDim2.fromOffset(250, 64), UDim2.fromOffset(16, 12), Theme.colors.dark, 0.15)
	Kit.corner(pill, 32)
	Kit.stroke(pill, Theme.colors.gold, 3)
	Kit.text(pill, "Icon", "🪙", UDim2.fromOffset(56, 56), 40, {
		position = UDim2.fromOffset(8, 4),
		alignX = Enum.TextXAlignment.Center,
	})
	coinsLabel = Kit.text(pill, "Amount", "0", UDim2.new(1, -80, 1, 0), 36, {
		position = UDim2.fromOffset(70, 0),
		color = Theme.colors.gold,
		font = Theme.headingFont,
	})
	coinsPill = pill

	local value = Instance.new("NumberValue")
	value.Name = "ShownCoins"
	value.Parent = pill
	value.Changed:Connect(function(newValue: number)
		shownCoins = math.floor(newValue + 0.5)
		setCoinsText(shownCoins)
	end)
	coinValue = value

	local income =
		Kit.frame(gui, "Income", UDim2.fromOffset(250, 34), UDim2.fromOffset(16, 82), Theme.colors.dark, 0.3)
	Kit.corner(income, 10)
	local bar =
		Kit.frame(income, "Bar", UDim2.new(1, -16, 0, 6), UDim2.new(0, 8, 1, -10), Theme.colors.panelLight)
	Kit.corner(bar, 3)
	local fill = Kit.frame(bar, "Fill", UDim2.fromScale(0, 1), nil, Theme.colors.gold)
	Kit.corner(fill, 3)
	incomeFill = fill
	incomeLabel = Kit.text(income, "Label", "", UDim2.new(1, -16, 0, 22), 16, {
		position = UDim2.fromOffset(8, 2),
		color = Theme.colors.muted,
		font = Theme.boldFont,
	})
end

local function buildTopCenter(gui: ScreenGui)
	local row = Kit.group(gui, "TopCenter", UDim2.fromOffset(700, 40), UDim2.new(0.5, 0, 0, 12))
	row.AnchorPoint = Vector2.new(0.5, 0)
	Kit.list(
		row,
		Enum.FillDirection.Horizontal,
		10,
		Enum.HorizontalAlignment.Center,
		Enum.VerticalAlignment.Center
	)

	local location = Kit.text(row, "Location", "", UDim2.fromOffset(0, 40), 24, {
		font = Theme.headingFont,
		alignX = Enum.TextXAlignment.Center,
	})
	location.AutomaticSize = Enum.AutomaticSize.X
	location.BackgroundTransparency = 0.15
	location.BackgroundColor3 = Theme.colors.dark
	location.LayoutOrder = 1
	Kit.corner(location, 20)
	local locationPadding = Kit.padding(location, 0)
	locationPadding.PaddingLeft = UDim.new(0, 16)
	locationPadding.PaddingRight = UDim.new(0, 16)
	locationLabel = location

	local badge = Kit.text(row, "DataMode", "", UDim2.fromOffset(0, 30), 16, {
		font = Theme.boldFont,
		alignX = Enum.TextXAlignment.Center,
	})
	badge.AutomaticSize = Enum.AutomaticSize.X
	badge.BackgroundTransparency = 0.1
	badge.LayoutOrder = 2
	Kit.corner(badge, 15)
	local badgePadding = Kit.padding(badge, 0)
	badgePadding.PaddingLeft = UDim.new(0, 12)
	badgePadding.PaddingRight = UDim.new(0, 12)
	dataBadge = badge
end

local function buildMenu(gui: ScreenGui)
	local menu = Kit.group(gui, "Menu", UDim2.fromOffset(96, 312), UDim2.new(0, 16, 0.5, 20))
	menu.AnchorPoint = Vector2.new(0, 0.5)
	Kit.list(menu, Enum.FillDirection.Vertical, 12)

	local entries: { { icon: string, label: string, panel: Panels.PanelName, color: Color3 } } = {
		{ icon = "🧭", label = "Reisen", panel = "Travel", color = Theme.colors.accent },
		{ icon = "🐾", label = "Pets", panel = "Inventory", color = Theme.colors.blue },
		{ icon = "🛒", label = "Shop", panel = "Shop", color = Theme.colors.orange },
	}
	for index, entry in entries do
		local button = Kit.button(menu, entry.panel, "", UDim2.fromOffset(92, 92), entry.color)
		button.LayoutOrder = index
		Kit.text(button, "Icon", entry.icon, UDim2.new(1, 0, 0, 52), 40, {
			position = UDim2.fromOffset(0, 6),
			alignX = Enum.TextXAlignment.Center,
		})
		Kit.text(button, "Label", entry.label, UDim2.new(1, 0, 0, 26), 20, {
			position = UDim2.fromOffset(0, 58),
			alignX = Enum.TextXAlignment.Center,
			font = Theme.headingFont,
		})
		button.Activated:Connect(function()
			Panels.toggle(entry.panel)
		end)
	end
end

local function buildObjective(gui: ScreenGui)
	local box = Kit.frame(
		gui,
		"Objective",
		UDim2.fromOffset(330, 0),
		UDim2.fromOffset(16, 126),
		Theme.colors.dark,
		0.3
	)
	box.AutomaticSize = Enum.AutomaticSize.Y
	Kit.corner(box, 12)
	Kit.padding(box, 10)
	Kit.list(box, Enum.FillDirection.Vertical, 2)
	local heading = Kit.text(box, "Heading", "🎯 Ziel", UDim2.new(1, 0, 0, 22), 20, {
		font = Theme.headingFont,
		color = Theme.colors.gold,
	})
	heading.LayoutOrder = 1
	local label = Kit.text(box, "Text", "", UDim2.fromScale(1, 0), 18, { wrap = true, font = Theme.boldFont })
	label.AutomaticSize = Enum.AutomaticSize.Y
	label.LayoutOrder = 2
	objectiveLabel = label
end

function HUD.init()
	local gui = Screen.create("HUD", 10)
	buildCoins(gui)
	buildTopCenter(gui)
	buildMenu(gui)
	buildObjective(gui)

	State.changed.connect(function()
		refreshDataBadge()
		refreshObjective()
	end)
	State.coinsChanged.connect(function(coins: number)
		animateCoins(coins)
		refreshObjective()
	end)
	State.locationChanged.connect(function(locationId: string)
		local label = locationLabel
		if label then
			label.Text = `📍 {locationName(locationId)}`
		end
		if locationId == "Home" then
			visitedHome = true
		end
		refreshObjective()
	end)

	Net.event("CoinsEarned").OnClientEvent:Connect(function(payload: unknown)
		if typeof(payload) ~= "table" then
			return
		end
		local amount = (payload :: any).amount
		if typeof(amount) == "number" and amount > 0 then
			floatingGain(amount)
			local pill = coinsPill
			if pill then
				Kit.pop(pill)
			end
		end
	end)
end

function HUD.start()
	local label = locationLabel
	if label then
		label.Text = `📍 {locationName(State.location())}`
	end
	shownCoins = State.coins()
	setCoinsText(shownCoins)
	refreshDataBadge()
	refreshObjective()

	local elapsed = 0
	RunService.Heartbeat:Connect(function(dt: number)
		elapsed += dt
		if elapsed >= 0.2 then
			elapsed = 0
			refreshIncome()
		end
	end)
end

return HUD
