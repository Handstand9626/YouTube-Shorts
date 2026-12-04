--!strict
-- Eigene Modelle (z. B. aus Blender) liegen in ServerStorage/Assets/<Kategorie>/<Name>.
--   Assets/Locations/CoralBay | Harbor | HomeIsland   Insel-Modelle (Pivot = Inselmitte auf Wasserhöhe)
--   Assets/Pets/<PetId>                                Pet-Modelle (Pivot unten in der Mitte)
--   Assets/Rods/<ToolId>                               Angeln als Tool mit Part "Handle"
-- Fehlt ein Modell, baut der Server einen Platzhalter aus Parts.

local ServerStorage = game:GetService("ServerStorage")

local Assets = {}

function Assets.find(category: string, name: string): Instance?
	local root = ServerStorage:FindFirstChild("Assets")
	local folder = root and root:FindFirstChild(category)
	return folder and folder:FindFirstChild(name)
end

function Assets.findModel(category: string, name: string): Model?
	local asset = Assets.find(category, name)
	if asset and asset:IsA("Model") then
		return asset
	end
	return nil
end

return Assets
