--!strict
-- Hinweise oben in der Bildschirmmitte (vom Server per "Notify" oder lokal per Notifications.show).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)

local UI = script.Parent.Parent.UI
local Theme = require(UI.Theme)
local Kit = require(UI.Kit)
local Screen = require(UI.Screen)

local MAX_VISIBLE = 3
local LIFETIME = 4

local KIND_COLORS: { [Types.NotifyKind]: Color3 } = {
	Info = Theme.colors.blue,
	Success = Theme.colors.green,
	Warning = Theme.colors.orange,
	Error = Theme.colors.red,
}

local Notifications = {}

local container: Frame? = nil
local order = 0
local visible: { Frame } = {}

local function remove(toast: Frame)
	local index = table.find(visible, toast)
	if index then
		table.remove(visible, index)
	end
	toast:Destroy()
end

function Notifications.show(text: string, kind: Types.NotifyKind?)
	local holder = container
	if holder == nil then
		return
	end
	order += 1
	local toast = Kit.frame(holder, "Toast", UDim2.fromOffset(480, 0), nil, Theme.colors.dark, 0.1)
	toast.AutomaticSize = Enum.AutomaticSize.Y
	toast.LayoutOrder = order
	Kit.corner(toast, 14)
	local resolvedKind: Types.NotifyKind = kind or "Info"
	Kit.stroke(toast, KIND_COLORS[resolvedKind], 3)
	Kit.padding(toast, 12)
	local label = Kit.text(toast, "Text", text, UDim2.fromScale(1, 0), 22, {
		wrap = true,
		alignX = Enum.TextXAlignment.Center,
		font = Theme.boldFont,
	})
	label.AutomaticSize = Enum.AutomaticSize.Y
	Kit.pop(toast)

	table.insert(visible, toast)
	while #visible > MAX_VISIBLE do
		remove(visible[1])
	end

	task.delay(LIFETIME, function()
		if toast.Parent == nil then
			return
		end
		local fade = TweenInfo.new(0.3)
		TweenService:Create(toast, fade, { BackgroundTransparency = 1 }):Play()
		TweenService:Create(label, fade, { TextTransparency = 1 }):Play()
		task.wait(0.3)
		remove(toast)
	end)
end

function Notifications.init()
	local gui = Screen.create("Notifications", 50)
	local holder = Kit.group(gui, "Stack", UDim2.fromOffset(480, 320), UDim2.new(0.5, 0, 0, 72))
	holder.AnchorPoint = Vector2.new(0.5, 0)
	Kit.list(holder, Enum.FillDirection.Vertical, 8, Enum.HorizontalAlignment.Center)
	container = holder

	Net.event("Notify").OnClientEvent:Connect(function(payload: unknown)
		if typeof(payload) ~= "table" then
			return
		end
		local data = payload :: any
		if typeof(data.text) ~= "string" then
			return
		end
		local kind: Types.NotifyKind = "Info"
		if data.kind == "Success" or data.kind == "Warning" or data.kind == "Error" then
			kind = data.kind
		end
		Notifications.show(data.text, kind)
	end)
end

return Notifications
