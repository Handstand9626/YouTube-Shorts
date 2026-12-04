--!strict
-- ScreenGuis mit gemeinsamer Skalierung: Die UI ist für Theme.designSize gebaut und wird per UIScale
-- an Handy, Tablet und Monitor angepasst.

local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")

local Theme = require(script.Parent.Theme)

local Screen = {}

local scales: { UIScale } = {}
local watching = false
local cameraConnection: RBXScriptConnection? = nil

local function computeScale(): number
	local camera = Workspace.CurrentCamera
	local viewport = if camera then camera.ViewportSize else Theme.designSize
	local scale = math.min(viewport.X / Theme.designSize.X, viewport.Y / Theme.designSize.Y)
	return math.clamp(scale, Theme.minScale, Theme.maxScale)
end

local function updateAll()
	local scale = computeScale()
	for _, uiScale in scales do
		uiScale.Scale = scale
	end
end

local function watchCamera()
	if cameraConnection then
		cameraConnection:Disconnect()
		cameraConnection = nil
	end
	local camera = Workspace.CurrentCamera
	if camera then
		cameraConnection = camera:GetPropertyChangedSignal("ViewportSize"):Connect(updateAll)
	end
	updateAll()
end

function Screen.create(name: string, displayOrder: number): ScreenGui
	if not watching then
		watching = true
		Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(watchCamera)
		watchCamera()
	end
	local gui = Instance.new("ScreenGui")
	gui.Name = name
	gui.ResetOnSpawn = false
	gui.IgnoreGuiInset = false
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.DisplayOrder = displayOrder
	local uiScale = Instance.new("UIScale")
	uiScale.Scale = computeScale()
	uiScale.Parent = gui
	table.insert(scales, uiScale)
	gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	return gui
end

function Screen.scale(): number
	return computeScale()
end

return Screen
