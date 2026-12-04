--!strict
-- Minimales Signal für Ereignisse zwischen Modulen (statt _G oder BindableEvents).

export type Signal<T...> = {
	-- Gibt eine Funktion zum Trennen der Verbindung zurück.
	connect: (handler: (T...) -> ()) -> () -> (),
	fire: (T...) -> (),
}

local Signal = {}

function Signal.new<T...>(): Signal<T...>
	local handlers: { (T...) -> () } = {}

	local function connect(handler: (T...) -> ()): () -> ()
		table.insert(handlers, handler)
		local connected = true
		return function()
			if not connected then
				return
			end
			connected = false
			local index = table.find(handlers, handler)
			if index then
				table.remove(handlers, index)
			end
		end
	end

	local function fire(...: T...)
		-- Kopie, damit Handler sich beim Feuern trennen dürfen; task.spawn isoliert Fehler.
		for _, handler in table.clone(handlers) do
			task.spawn(handler, ...)
		end
	end

	return {
		connect = connect,
		fire = fire,
	}
end

return Signal
