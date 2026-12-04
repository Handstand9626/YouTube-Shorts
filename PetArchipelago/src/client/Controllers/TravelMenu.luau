--!strict
-- Reise-Menü: Korallenbucht, Hafen-Shop und die eigene Heimatinsel.
-- Der Client fragt nur an; Ziel und Position bestimmt der Server.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local TravelConfig = require(Shared.Config.TravelConfig)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)
local Panels = require(UI.Panels)
local State = require(script.Parent.State)
local Notifications = require(script.Parent.Notifications)

local TravelMenu = {}

local hereTags: { [string]: TextLabel } = {}
local busy = false

-- Nach der Ankunft automatisch ein Fenster öffnen (z. B. den Shop im Hafen)
local OPEN_ON_ARRIVAL: { [string]: Panels.PanelName } = {
	Harbor = "Shop",
}

local function refreshHere()
	local location = State.location()
	for id, tag in hereTags do
		tag.Visible = id == location
	end
end

-- Reise anfragen. Rückgabe: true bei Erfolg.
function TravelMenu.travel(destinationId: string): boolean
	if busy then
		return false
	end
	busy = true
	local ok, result = pcall(function(): unknown
		return Net.func("RequestTravel"):InvokeServer(destinationId)
	end)
	busy = false
	if not ok or typeof(result) ~= "table" then
		Notifications.show("Reisen hat nicht geklappt. Versuch es noch einmal.", "Error")
		return false
	end
	local response = result :: Types.ActionResult
	if not response.ok then
		Notifications.show(response.reason or "Reisen ist gerade nicht möglich.", "Error")
		return false
	end
	Panels.close("Travel")
	local panel: Panels.PanelName? = OPEN_ON_ARRIVAL[destinationId]
	if panel then
		task.delay(0.35, function()
			Panels.open(panel)
		end)
	end
	return true
end

function TravelMenu.init()
	local gui = Screen.create("TravelMenu", 20)
	local panel = Kit.panel(gui, "TravelPanel", "🧭 Reisen", Vector2.new(560, 452))
	Kit.list(panel.body, Enum.FillDirection.Vertical, 12)

	local destinations = table.clone(TravelConfig.destinations)
	table.sort(destinations, function(a: Types.DestinationDef, b: Types.DestinationDef): boolean
		return a.order < b.order
	end)

	for index, destination in destinations do
		local card = Kit.button(panel.body, destination.id, "", UDim2.new(1, 0, 0, 108), Theme.colors.card)
		card.LayoutOrder = index
		Kit.text(card, "Icon", destination.icon, UDim2.fromOffset(80, 108), 52, {
			alignX = Enum.TextXAlignment.Center,
		})
		Kit.text(card, "Name", destination.displayName, UDim2.new(1, -230, 0, 40), 30, {
			position = UDim2.fromOffset(84, 16),
			font = Theme.headingFont,
		})
		Kit.text(card, "Subtitle", destination.subtitle, UDim2.new(1, -230, 0, 40), 19, {
			position = UDim2.fromOffset(84, 54),
			color = Theme.colors.muted,
			wrap = true,
			alignY = Enum.TextYAlignment.Top,
		})
		local here = Kit.text(card, "Here", "Du bist hier", UDim2.fromOffset(130, 32), 17, {
			font = Theme.boldFont,
			alignX = Enum.TextXAlignment.Center,
		})
		here.AnchorPoint = Vector2.new(1, 0.5)
		here.Position = UDim2.new(1, -14, 0.5, 0)
		here.BackgroundTransparency = 0
		here.BackgroundColor3 = Theme.colors.accent
		here.Visible = false
		Kit.corner(here, 16)
		hereTags[destination.id] = here

		card.Activated:Connect(function()
			TravelMenu.travel(destination.id)
		end)
	end

	panel.closeButton.Activated:Connect(function()
		Panels.close("Travel")
	end)
	Panels.register("Travel", function()
		refreshHere()
		Kit.showPanel(panel)
	end, function()
		Kit.hidePanel(panel)
	end)
	State.locationChanged.connect(refreshHere)
end

return TravelMenu
