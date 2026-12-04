--!strict
-- Client-Einstieg (das einzige LocalScript). Initialisiert alle Controller in fester Reihenfolge
-- und startet danach ihre Schleifen. Der Client stellt nur dar und schickt Eingaben an den Server.

local Controllers = script.Controllers

type Controller = {
	init: (() -> ...any)?,
	start: (() -> ())?,
}

local controllers: { { name: string, module: Controller } } = {
	{ name = "State", module = require(Controllers.State) :: Controller },
	{ name = "Notifications", module = require(Controllers.Notifications) :: Controller },
	{ name = "Spots", module = require(Controllers.Spots) :: Controller },
	{ name = "HUD", module = require(Controllers.HUD) :: Controller },
	{ name = "TravelMenu", module = require(Controllers.TravelMenu) :: Controller },
	{ name = "Inventory", module = require(Controllers.Inventory) :: Controller },
	{ name = "Shop", module = require(Controllers.Shop) :: Controller },
	{ name = "Fishing", module = require(Controllers.Fishing) :: Controller },
	{ name = "PetAnimator", module = require(Controllers.PetAnimator) :: Controller },
	{ name = "WorldMarkers", module = require(Controllers.WorldMarkers) :: Controller },
	{ name = "DevPanel", module = require(Controllers.DevPanel) :: Controller },
}

for _, entry in controllers do
	local init = entry.module.init
	if init then
		local ok, err = pcall(init)
		if not ok then
			warn(`[Client] {entry.name}.init fehlgeschlagen: {err}`)
		end
	end
end

for _, entry in controllers do
	local start = entry.module.start
	if start then
		task.spawn(start)
	end
end
