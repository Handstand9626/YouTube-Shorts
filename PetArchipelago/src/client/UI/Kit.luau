--!strict
-- Bausteine für die im Code gebaute UI. Bewusst typisiert, damit Tippfehler bei Eigenschaften
-- schon bei der Typprüfung auffallen.

local TweenService = game:GetService("TweenService")

local Theme = require(script.Parent.Theme)

export type TextOptions = {
	color: Color3?,
	font: Enum.Font?,
	alignX: Enum.TextXAlignment?,
	alignY: Enum.TextYAlignment?,
	position: UDim2?,
	wrap: boolean?,
	rich: boolean?,
}

export type Panel = {
	root: Frame,
	body: Frame,
	title: TextLabel,
	closeButton: TextButton,
	scale: UIScale,
}

local Kit = {}

function Kit.corner(parent: Instance, radius: number?): UICorner
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius or 12)
	corner.Parent = parent
	return corner
end

function Kit.stroke(parent: Instance, color: Color3?, thickness: number?, transparency: number?): UIStroke
	local stroke = Instance.new("UIStroke")
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Color = color or Theme.colors.stroke
	stroke.Thickness = thickness or 2
	stroke.Transparency = transparency or 0
	stroke.Parent = parent
	return stroke
end

function Kit.padding(parent: Instance, all: number): UIPadding
	local padding = Instance.new("UIPadding")
	padding.PaddingLeft = UDim.new(0, all)
	padding.PaddingRight = UDim.new(0, all)
	padding.PaddingTop = UDim.new(0, all)
	padding.PaddingBottom = UDim.new(0, all)
	padding.Parent = parent
	return padding
end

function Kit.list(
	parent: Instance,
	direction: Enum.FillDirection,
	gap: number,
	horizontal: Enum.HorizontalAlignment?,
	vertical: Enum.VerticalAlignment?
): UIListLayout
	local layout = Instance.new("UIListLayout")
	layout.FillDirection = direction
	layout.Padding = UDim.new(0, gap)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.HorizontalAlignment = horizontal or Enum.HorizontalAlignment.Left
	layout.VerticalAlignment = vertical or Enum.VerticalAlignment.Top
	layout.Parent = parent
	return layout
end

function Kit.frame(
	parent: Instance,
	name: string,
	size: UDim2,
	position: UDim2?,
	color: Color3?,
	transparency: number?
): Frame
	local frame = Instance.new("Frame")
	frame.Name = name
	frame.Size = size
	frame.Position = position or UDim2.fromScale(0, 0)
	frame.BackgroundColor3 = color or Theme.colors.panel
	frame.BackgroundTransparency = transparency or 0
	frame.BorderSizePixel = 0
	frame.Parent = parent
	return frame
end

-- Unsichtbarer Container (nur für Layouts)
function Kit.group(parent: Instance, name: string, size: UDim2, position: UDim2?): Frame
	local frame = Kit.frame(parent, name, size, position, nil, 1)
	return frame
end

function Kit.text(
	parent: Instance,
	name: string,
	text: string,
	size: UDim2,
	textSize: number,
	options: TextOptions?
): TextLabel
	local opts: TextOptions = options or {}
	local label = Instance.new("TextLabel")
	label.Name = name
	label.Size = size
	label.Position = opts.position or UDim2.fromScale(0, 0)
	label.BackgroundTransparency = 1
	label.Text = text
	label.TextSize = textSize
	label.TextColor3 = opts.color or Theme.colors.text
	label.Font = opts.font or Theme.bodyFont
	label.TextXAlignment = opts.alignX or Enum.TextXAlignment.Left
	label.TextYAlignment = opts.alignY or Enum.TextYAlignment.Center
	label.TextWrapped = opts.wrap == true
	label.RichText = opts.rich == true
	label.Parent = parent
	return label
end

-- Leichtes Einfedern beim Drücken (Maus und Touch)
function Kit.pressable(button: GuiButton)
	local scale = Instance.new("UIScale")
	scale.Name = "PressScale"
	scale.Parent = button
	button.MouseButton1Down:Connect(function()
		TweenService:Create(scale, Theme.tween.fast, { Scale = 0.94 }):Play()
	end)
	local function release()
		TweenService:Create(scale, Theme.tween.pop, { Scale = 1 }):Play()
	end
	button.MouseButton1Up:Connect(release)
	button.MouseLeave:Connect(release)
end

function Kit.button(
	parent: Instance,
	name: string,
	text: string,
	size: UDim2,
	color: Color3,
	textSize: number?
): TextButton
	local button = Instance.new("TextButton")
	button.Name = name
	button.Size = size
	button.BackgroundColor3 = color
	button.BorderSizePixel = 0
	button.AutoButtonColor = false
	button.Text = text
	button.TextSize = textSize or 24
	button.TextColor3 = Theme.colors.text
	button.Font = Theme.headingFont
	button.TextWrapped = true
	button.Parent = parent
	Kit.corner(button, 12)
	local stroke = Kit.stroke(button, Color3.new(0, 0, 0), 2, 0.75)
	stroke.Name = "Outline"
	Kit.pressable(button)
	return button
end

-- Kurzes "Aufploppen" eines Elements (Belohnung, neue Münzen …)
function Kit.pop(target: GuiObject)
	local scale = target:FindFirstChild("PopScale")
	if scale == nil then
		local created = Instance.new("UIScale")
		created.Name = "PopScale"
		created.Parent = target
		scale = created
	end
	if scale and scale:IsA("UIScale") then
		scale.Scale = 1.15
		TweenService:Create(scale, Theme.tween.pop, { Scale = 1 }):Play()
	end
end

-- Fenster in der Bildschirmmitte mit Titel und Schließen-Knopf (zunächst unsichtbar)
function Kit.panel(parent: Instance, name: string, title: string, size: Vector2): Panel
	local root = Kit.frame(
		parent,
		name,
		UDim2.fromOffset(size.X, size.Y),
		UDim2.fromScale(0.5, 0.5),
		Theme.colors.panel
	)
	root.AnchorPoint = Vector2.new(0.5, 0.5)
	root.Visible = false
	root.Active = true
	Kit.corner(root, 18)
	Kit.stroke(root, Theme.colors.stroke, 3, 0.2)
	local scale = Instance.new("UIScale")
	scale.Parent = root

	local header = Kit.frame(root, "Header", UDim2.new(1, 0, 0, 64), nil, Theme.colors.panelLight)
	Kit.corner(header, 18)
	local titleLabel = Kit.text(header, "Title", title, UDim2.new(1, -96, 1, 0), 32, {
		position = UDim2.fromOffset(24, 0),
		font = Theme.headingFont,
	})
	local closeButton = Kit.button(header, "Close", "✕", UDim2.fromOffset(48, 48), Theme.colors.red, 26)
	closeButton.AnchorPoint = Vector2.new(1, 0.5)
	closeButton.Position = UDim2.new(1, -10, 0.5, 0)

	local body = Kit.group(root, "Body", UDim2.new(1, -32, 1, -84), UDim2.fromOffset(16, 72))

	return {
		root = root,
		body = body,
		title = titleLabel,
		closeButton = closeButton,
		scale = scale,
	}
end

function Kit.showPanel(panel: Panel)
	panel.root.Visible = true
	panel.scale.Scale = 0.88
	TweenService:Create(panel.scale, Theme.tween.pop, { Scale = 1 }):Play()
end

function Kit.hidePanel(panel: Panel)
	panel.root.Visible = false
end

-- Knopf an- oder ausschalten (ausgeschaltet: grau, reagiert nicht)
function Kit.setEnabled(button: TextButton, enabled: boolean, color: Color3)
	button.Active = enabled
	button.AutoButtonColor = false
	button.BackgroundColor3 = if enabled then color else Theme.colors.disabled
	button.TextTransparency = if enabled then 0 else 0.25
end

return Kit
