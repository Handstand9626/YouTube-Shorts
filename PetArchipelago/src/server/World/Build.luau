--!strict
-- Kleine Bauhelfer für die Platzhalter-Modelle aus Parts.

local Build = {}

export type PartProps = {
	name: string?,
	size: Vector3,
	cframe: CFrame,
	color: Color3,
	material: Enum.Material?,
	shape: Enum.PartType?,
	transparency: number?,
	canCollide: boolean?,
	reflectance: number?,
	castShadow: boolean?,
}

function Build.part(parent: Instance, props: PartProps): Part
	local part = Instance.new("Part")
	part.Name = props.name or "Part"
	part.Anchored = true
	if props.shape then
		part.Shape = props.shape
	end
	part.Size = props.size
	part.CFrame = props.cframe
	part.Color = props.color
	part.Material = props.material or Enum.Material.SmoothPlastic
	part.Transparency = props.transparency or 0
	part.Reflectance = props.reflectance or 0
	part.CanCollide = if props.canCollide == nil then true else props.canCollide
	if props.castShadow ~= nil then
		part.CastShadow = props.castShadow
	end
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Parent = parent
	return part
end

function Build.wedge(parent: Instance, props: PartProps): WedgePart
	local part = Instance.new("WedgePart")
	part.Name = props.name or "Wedge"
	part.Anchored = true
	part.Size = props.size
	part.CFrame = props.cframe
	part.Color = props.color
	part.Material = props.material or Enum.Material.SmoothPlastic
	part.Transparency = props.transparency or 0
	part.CanCollide = if props.canCollide == nil then true else props.canCollide
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Parent = parent
	return part
end

function Build.model(parent: Instance?, name: string): Model
	local model = Instance.new("Model")
	model.Name = name
	if parent then
		model.Parent = parent
	end
	return model
end

function Build.folder(parent: Instance?, name: string): Folder
	local folder = Instance.new("Folder")
	folder.Name = name
	if parent then
		folder.Parent = parent
	end
	return folder
end

-- Senkrechte Scheibe/Säule. center = Mittelpunkt, height entlang Y.
function Build.disc(
	parent: Instance,
	name: string,
	center: CFrame,
	radius: number,
	height: number,
	color: Color3,
	material: Enum.Material?,
	canCollide: boolean?
): Part
	return Build.part(parent, {
		name = name,
		shape = Enum.PartType.Cylinder,
		size = Vector3.new(height, radius * 2, radius * 2),
		cframe = center * CFrame.Angles(0, 0, math.rad(90)),
		color = color,
		material = material,
		canCollide = canCollide,
	})
end

function Build.ball(
	parent: Instance,
	name: string,
	center: CFrame,
	diameter: number,
	color: Color3,
	material: Enum.Material?,
	canCollide: boolean?
): Part
	return Build.part(parent, {
		name = name,
		shape = Enum.PartType.Ball,
		size = Vector3.new(diameter, diameter, diameter),
		cframe = center,
		color = color,
		material = material,
		canCollide = canCollide,
	})
end

-- Zylinder zwischen zwei Punkten (für Stämme, Beine, Tentakel …)
function Build.cylinderBetween(
	parent: Instance,
	name: string,
	from: Vector3,
	to: Vector3,
	diameter: number,
	color: Color3,
	material: Enum.Material?,
	canCollide: boolean?
): Part
	local length = (to - from).Magnitude
	local middle = (from + to) / 2
	return Build.part(parent, {
		name = name,
		shape = Enum.PartType.Cylinder,
		size = Vector3.new(length, diameter, diameter),
		cframe = CFrame.lookAt(middle, to) * CFrame.Angles(0, math.rad(90), 0),
		color = color,
		material = material,
		canCollide = canCollide,
	})
end

-- Schild mit Text auf der Vorderseite (-Z des Brettes)
function Build.sign(
	parent: Instance,
	name: string,
	boardCFrame: CFrame,
	size: Vector3,
	text: string,
	textColor: Color3?
): Part
	local board = Build.part(parent, {
		name = name,
		size = size,
		cframe = boardCFrame,
		color = Color3.fromRGB(150, 104, 64),
		material = Enum.Material.WoodPlanks,
	})
	local gui = Instance.new("SurfaceGui")
	gui.Name = "Text"
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 40
	gui.LightInfluence = 0.2
	gui.Parent = board
	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.TextColor3 = textColor or Color3.fromRGB(255, 248, 230)
	label.Text = text
	label.Parent = gui
	local padding = Instance.new("UIPadding")
	padding.PaddingLeft = UDim.new(0.06, 0)
	padding.PaddingRight = UDim.new(0.06, 0)
	padding.PaddingTop = UDim.new(0.1, 0)
	padding.PaddingBottom = UDim.new(0.1, 0)
	padding.Parent = label
	return board
end

-- Palme: leicht gebogener Stamm, Blätter, Kokosnüsse
function Build.palm(parent: Instance, base: Vector3, height: number, leanDirection: Vector3)
	local model = Build.model(parent, "Palm")
	local trunkColor = Color3.fromRGB(150, 112, 74)
	local lean = if leanDirection.Magnitude > 0 then leanDirection.Unit else Vector3.new(1, 0, 0)
	local segments = 4
	local previous = base - Vector3.new(0, 1, 0)
	local top = previous
	for index = 1, segments do
		local t = index / segments
		local point = base + Vector3.new(0, height * t, 0) + lean * (height * 0.22 * t * t)
		Build.cylinderBetween(
			model,
			"Trunk",
			previous,
			point,
			1.5 - 0.15 * index,
			trunkColor,
			Enum.Material.Wood
		)
		previous = point
		top = point
	end
	local leafColor = Color3.fromRGB(70, 168, 72)
	for index = 0, 6 do
		local angle = math.rad(index * (360 / 7) + 10)
		local direction = Vector3.new(math.cos(angle), 0, math.sin(angle))
		local tip = top + direction * 6.5 - Vector3.new(0, 2.6, 0)
		local leaf = Build.part(model, {
			name = "Leaf",
			size = Vector3.new(2.2, 0.25, (tip - top).Magnitude),
			cframe = CFrame.lookAt((top + tip) / 2, tip),
			color = leafColor,
			material = Enum.Material.Grass,
			canCollide = false,
		})
		leaf.CastShadow = true
	end
	for index = 0, 2 do
		local angle = math.rad(index * 120 + 40)
		Build.ball(
			model,
			"Coconut",
			CFrame.new(top + Vector3.new(math.cos(angle) * 0.8, -0.8, math.sin(angle) * 0.8)),
			0.9,
			Color3.fromRGB(110, 78, 44),
			Enum.Material.SmoothPlastic,
			false
		)
	end
end

return Build
