--!strict
-- Pet-Modelle. Eigenes Modell vorhanden (ServerStorage/Assets/Pets/<PetId>)? Dann wird es geklont.
-- Sonst wird ein Platzhalter aus Parts gebaut.
--
-- Konvention für eigene Modelle: Pivot unten in der Mitte (Boden), Blickrichtung -Z.
-- Ohne PrimaryPart setzt der Server den Pivot automatisch auf die Unterseite der Bounding Box.

local Assets = require(script.Parent.Assets)
local Build = require(script.Parent.Build)

local PetModels = {}

local function finalize(model: Model)
	for _, descendant in model:GetDescendants() do
		if descendant:IsA("BasePart") then
			descendant.Anchored = true
			descendant.CanCollide = false
			descendant.CanTouch = false
			descendant.CanQuery = false
			descendant.Massless = true
		end
	end
end

local function newPetModel(name: string): (Model, Part)
	local model = Build.model(nil, name)
	local root = Build.part(model, {
		name = "Root",
		size = Vector3.new(0.4, 0.4, 0.4),
		cframe = CFrame.new(0, 0, 0),
		color = Color3.new(1, 1, 1),
		transparency = 1,
		canCollide = false,
	})
	model.PrimaryPart = root
	return model, root
end

local function sphereMesh(part: BasePart, scale: Vector3)
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Sphere
	mesh.Scale = scale
	mesh.Parent = part
end

local function eyes(model: Model, y: number, z: number, spacing: number, size: number)
	for _, side in { -1, 1 } do
		Build.ball(model, "Eye", CFrame.new(side * spacing, y, z), size, Color3.new(1, 1, 1))
		Build.ball(
			model,
			"Pupil",
			CFrame.new(side * spacing, y, z - size * 0.42),
			size * 0.5,
			Color3.fromRGB(25, 25, 35)
		)
	end
end

local function buildBubbleCrab(): Model
	local model = newPetModel("BubbleCrab")
	local shell = Color3.fromRGB(255, 112, 72)
	local claw = Color3.fromRGB(232, 82, 52)
	local body = Build.part(model, {
		name = "Body",
		size = Vector3.new(2, 2, 2),
		cframe = CFrame.new(0, 1.1, 0),
		color = shell,
	})
	sphereMesh(body, Vector3.new(1.3, 0.75, 1.05))
	for _, side in { -1, 1 } do
		Build.cylinderBetween(
			model,
			"EyeStalk",
			Vector3.new(side * 0.35, 1.5, -0.55),
			Vector3.new(side * 0.35, 2.05, -0.6),
			0.16,
			claw
		)
		Build.ball(model, "Claw", CFrame.new(side * 1.45, 1.0, -0.95), 0.95, claw)
		Build.ball(model, "Pincer", CFrame.new(side * 1.6, 1.15, -1.4), 0.5, claw)
		for leg = 0, 2 do
			local z = -0.2 + leg * 0.5
			Build.cylinderBetween(
				model,
				"Leg",
				Vector3.new(side * 0.9, 0.9, z),
				Vector3.new(side * 1.6, 0.05, z + 0.15),
				0.16,
				claw
			)
		end
	end
	eyes(model, 2.2, -0.6, 0.35, 0.42)
	local bubbleColor = Color3.fromRGB(190, 236, 255)
	local bubbles: { { number } } =
		{ { 0.3, 2.8, -0.2, 0.5 }, { 0.65, 3.35, 0.05, 0.36 }, { 0.4, 3.8, 0.25, 0.26 } }
	for _, bubble in bubbles do
		local part = Build.ball(
			model,
			"Bubble",
			CFrame.new(bubble[1], bubble[2], bubble[3]),
			bubble[4],
			bubbleColor,
			Enum.Material.Glass
		)
		part.Transparency = 0.35
	end
	return model
end

local function buildCoralRay(): Model
	local model = newPetModel("CoralRay")
	local coral = Color3.fromRGB(255, 124, 150)
	local light = Color3.fromRGB(255, 176, 190)
	Build.part(model, {
		name = "Body",
		size = Vector3.new(3.2, 0.35, 3.2),
		cframe = CFrame.Angles(0, math.rad(45), 0),
		color = coral,
	})
	Build.part(model, {
		name = "Back",
		size = Vector3.new(2.3, 0.25, 2.3),
		cframe = CFrame.new(0, 0.22, 0.1) * CFrame.Angles(0, math.rad(45), 0),
		color = light,
	})
	Build.cylinderBetween(model, "Tail", Vector3.new(0, 0, 1.6), Vector3.new(0, 0.15, 4.6), 0.18, coral)
	Build.ball(model, "TailTip", CFrame.new(0, 0.15, 4.6), 0.32, Color3.fromRGB(255, 214, 92))
	for spotIndex, spot in { { -0.5, 0.2 }, { 0.55, 0.45 }, { 0, -0.55 } } do
		local part = Build.ball(
			model,
			"Spot",
			CFrame.new(spot[1], 0.32, spot[2]),
			0.45 - spotIndex * 0.05,
			Color3.fromRGB(255, 150, 70)
		)
		sphereMesh(part, Vector3.new(1, 0.35, 1))
	end
	eyes(model, 0.35, -1.3, 0.45, 0.34)
	return model
end

local function buildCrownOctopus(): Model
	local model = newPetModel("CrownOctopus")
	local purple = Color3.fromRGB(150, 82, 214)
	local gold = Color3.fromRGB(255, 205, 64)
	local head = Build.part(model, {
		name = "Head",
		size = Vector3.new(2.6, 2.6, 2.6),
		cframe = CFrame.new(0, 2.3, 0),
		color = purple,
	})
	sphereMesh(head, Vector3.new(1, 1.15, 1))
	for tentacle = 0, 7 do
		local angle = math.rad(tentacle * 45 + 22.5)
		local direction = Vector3.new(math.cos(angle), 0, math.sin(angle))
		local start = Vector3.new(0, 1.4, 0) + direction * 0.7
		local finish = Vector3.new(0, 0.15, 0) + direction * 1.9
		Build.cylinderBetween(model, "Tentacle", start, finish, 0.45, purple)
		Build.ball(model, "TentacleTip", CFrame.new(finish), 0.45, Color3.fromRGB(190, 130, 240))
	end
	eyes(model, 2.55, -1.12, 0.5, 0.7)
	Build.disc(model, "Crown", CFrame.new(0, 3.75, 0), 0.85, 0.45, gold).Reflectance = 0.25
	for spike = 0, 4 do
		local angle = math.rad(spike * 72 - 90)
		Build.ball(
			model,
			"CrownSpike",
			CFrame.new(math.cos(angle) * 0.72, 4.15, math.sin(angle) * 0.72),
			0.38,
			gold
		).Reflectance =
			0.25
	end
	Build.ball(
		model,
		"Gem",
		CFrame.new(0, 3.85, -0.82),
		0.38,
		Color3.fromRGB(230, 40, 80),
		Enum.Material.Glass
	)
	return model
end

local function buildGeneric(petId: string): Model
	local model = newPetModel(petId)
	Build.ball(model, "Body", CFrame.new(0, 1.2, 0), 2.2, Color3.fromRGB(120, 200, 255))
	eyes(model, 1.5, -0.95, 0.4, 0.45)
	return model
end

local BUILDERS: { [string]: () -> Model } = {
	BubbleCrab = buildBubbleCrab,
	CoralRay = buildCoralRay,
	CrownOctopus = buildCrownOctopus,
}

-- Neues Modell für ein Pet (noch ohne Parent)
function PetModels.create(petId: string): Model
	local custom = Assets.findModel("Pets", petId)
	local model: Model
	if custom then
		model = custom:Clone() :: Model
		if model.PrimaryPart == nil then
			local boxCFrame, boxSize = model:GetBoundingBox()
			model.WorldPivot = CFrame.new(boxCFrame.Position - Vector3.new(0, boxSize.Y / 2, 0))
		end
	else
		local builder = BUILDERS[petId]
		model = if builder then builder() else buildGeneric(petId)
	end
	finalize(model)
	return model
end

return PetModels
