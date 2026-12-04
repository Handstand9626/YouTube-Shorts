--!strict
-- Test-Panel für Studio: Münzen geben, Pets geben, Fortschritt zurücksetzen.
-- Sichtbar nur, wenn der Server das Attribut "IsDev" setzt (in Studio oder für eingetragene UserIds).
-- Die Berechtigung prüft der Server bei jedem Befehl selbst.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local PetConfig = require(Shared.Config.PetConfig)
local RarityConfig = require(Shared.Config.RarityConfig)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)
local Notifications = require(script.Parent.Notifications)

local player = Players.LocalPlayer

local DevPanel = {}

local root: Frame? = nil
local busy = false
local resetArmedUntil = 0

local function run(command: string, argument: any)
	if busy then
		return
	end
	busy = true
	local ok, result = pcall(function(): unknown
		return Net.func("DevCommand"):InvokeServer(command, argument)
	end)
	busy = false
	if not ok or typeof(result) ~= "table" then
		Notifications.show("Testbefehl fehlgeschlagen.", "Error")
		return
	end
	local response = result :: Types.ActionResult
	if not response.ok then
		Notifications.show(response.reason or "Testbefehl abgelehnt.", "Warning")
	end
end

local function refreshVisibility()
	local frame = root
	if frame then
		frame.Visible = player:GetAttribute("IsDev") == true
	end
end

function DevPanel.init()
	local gui = Screen.create("DevPanel", 30)
	local frame =
		Kit.frame(gui, "Dev", UDim2.fromOffset(176, 0), UDim2.new(1, -12, 0.5, 40), Theme.colors.dark, 0.2)
	frame.AnchorPoint = Vector2.new(1, 0.5)
	frame.AutomaticSize = Enum.AutomaticSize.Y
	frame.Visible = false
	Kit.corner(frame, 12)
	Kit.padding(frame, 8)
	Kit.list(frame, Enum.FillDirection.Vertical, 6, Enum.HorizontalAlignment.Center)
	root = frame

	local toggle =
		Kit.button(frame, "Toggle", "🛠 Test ▾", UDim2.new(1, 0, 0, 34), Theme.colors.panelLight, 18)
	toggle.LayoutOrder = 0
	local list = Kit.group(frame, "Commands", UDim2.fromScale(1, 0))
	list.AutomaticSize = Enum.AutomaticSize.Y
	list.LayoutOrder = 1
	list.Visible = false
	Kit.list(list, Enum.FillDirection.Vertical, 6, Enum.HorizontalAlignment.Center)
	toggle.Activated:Connect(function()
		list.Visible = not list.Visible
		toggle.Text = if list.Visible then "🛠 Test ▴" else "🛠 Test ▾"
	end)

	local order = 0
	local function add(text: string, color: Color3, onClick: (TextButton) -> ())
		order += 1
		local button = Kit.button(list, `Command{order}`, text, UDim2.new(1, 0, 0, 34), color, 17)
		button.LayoutOrder = order
		button.Activated:Connect(function()
			onClick(button)
		end)
	end

	add("+15 🪙", Theme.colors.gold, function()
		run("AddCoins", 15)
	end)
	add("+50 🪙", Theme.colors.gold, function()
		run("AddCoins", 50)
	end)

	local petIds: { string } = {}
	for id in PetConfig do
		table.insert(petIds, id)
	end
	table.sort(petIds, function(a: string, b: string): boolean
		return RarityConfig[PetConfig[a].rarity].order < RarityConfig[PetConfig[b].rarity].order
	end)
	for _, petId in petIds do
		local def = PetConfig[petId]
		add(`{def.icon} {def.displayName}`, RarityConfig[def.rarity].color, function()
			run("GivePet", petId)
		end)
	end

	add("↺ Zurücksetzen", Theme.colors.red, function(button: TextButton)
		-- Sicherheitsabfrage: zweimal tippen
		if os.clock() > resetArmedUntil then
			resetArmedUntil = os.clock() + 3
			button.Text = "Wirklich? Nochmal tippen"
			task.delay(3, function()
				button.Text = "↺ Zurücksetzen"
			end)
			return
		end
		resetArmedUntil = 0
		button.Text = "↺ Zurücksetzen"
		run("ResetProgress", nil)
	end)

	player:GetAttributeChangedSignal("IsDev"):Connect(refreshVisibility)
	refreshVisibility()
end

return DevPanel
