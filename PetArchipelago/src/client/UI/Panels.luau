--!strict
-- Verwaltet die Fenster (Reisen, Pets, Shop): Es ist immer höchstens eines offen.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Signal = require(Shared.Util.Signal)

export type PanelName = "Travel" | "Inventory" | "Shop"

type Entry = {
	open: () -> (),
	close: () -> (),
}

local Panels = {}

-- Feuert mit dem Namen des offenen Fensters (oder nil)
Panels.changed = Signal.new() :: Signal.Signal<PanelName?>

local entries: { [PanelName]: Entry } = {}
local current: PanelName? = nil

function Panels.register(name: PanelName, open: () -> (), close: () -> ())
	entries[name] = { open = open, close = close }
end

function Panels.current(): PanelName?
	return current
end

function Panels.isOpen(name: PanelName): boolean
	return current == name
end

function Panels.close(name: PanelName?)
	local open: PanelName? = current
	if open == nil or (name ~= nil and name ~= open) then
		return
	end
	current = nil
	local entry = entries[open]
	if entry then
		entry.close()
	end
	Panels.changed.fire(nil)
end

function Panels.open(name: PanelName)
	if current == name then
		return
	end
	Panels.close()
	local entry = entries[name]
	if entry == nil then
		return
	end
	current = name
	entry.open()
	Panels.changed.fire(name)
end

function Panels.toggle(name: PanelName)
	if current == name then
		Panels.close(name)
	else
		Panels.open(name)
	end
end

return Panels
