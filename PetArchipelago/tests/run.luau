--!strict
-- Unit-Tests für die reine Spiellogik – laufen ohne Roblox Studio mit Lune:
--
--     lune run tests/run.luau          (im Ordner PetArchipelago)
--
-- Der Lauf baut den Instanzbaum aus default.project.json nach (ReplicatedStorage.Shared,
-- ServerScriptService.Server), damit die Module unverändert mit script.Parent / GetService /
-- WaitForChild geladen werden. Getestet wird nur Logik ohne Roblox-Dienste; alles andere
-- (Welt, UI, Remotes, DataStore) wird in Studio geprüft (siehe README).

local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local task = require("@lune/task")

local ROOT = "src"
local SPECS = "tests/specs"

-- Virtueller Instanzbaum -------------------------------------------------------------------------

type VNode = {
	name: string,
	parent: VNode?,
	children: { [string]: VNode },
	file: string?,
}

local proxies: { [VNode]: any } = {}
local nodeOf: { [any]: VNode } = {}

local function fullName(node: VNode): string
	local parent = node.parent
	return if parent then fullName(parent) .. "." .. node.name else node.name
end

local function proxy(node: VNode): any
	local existing = proxies[node]
	if existing then
		return existing
	end
	local object = setmetatable({}, {
		__index = function(_, key: string): any
			if key == "Name" then
				return node.name
			elseif key == "Parent" then
				return if node.parent then proxy(node.parent) else nil
			elseif key == "WaitForChild" or key == "FindFirstChild" then
				return function(_self: any, childName: string): any
					local child = node.children[childName]
					if child == nil and key == "WaitForChild" then
						error(`WaitForChild: {fullName(node)}.{childName} fehlt im Testbaum`)
					end
					return if child then proxy(child) else nil
				end
			end
			local child = node.children[key]
			if child == nil then
				error(`{key} is not a valid member of {fullName(node)}`, 2)
			end
			return proxy(child)
		end,
		__tostring = function(): string
			return fullName(node)
		end,
	})
	proxies[node] = object
	nodeOf[object] = node
	return object
end

local function newNode(name: string, parent: VNode?, file: string?): VNode
	local node: VNode = { name = name, parent = parent, children = {}, file = file }
	if parent then
		parent.children[name] = node
	end
	return node
end

-- Ordner wie Rojo abbilden: X.luau -> ModuleScript X, Unterordner -> Folder, init.*.luau gehört zum Ordner
local function mapDirectory(path: string, node: VNode)
	for _, entry in fs.readDir(path) do
		local full = `{path}/{entry}`
		if fs.isDir(full) then
			mapDirectory(full, newNode(entry, node, nil))
		elseif string.match(entry, "%.luau$") and not string.match(entry, "^init%.") then
			local name = string.gsub(entry, "%.luau$", "")
			newNode(name, node, full)
		end
	end
end

local gameNode = newNode("game", nil, nil)
local replicatedStorage = newNode("ReplicatedStorage", gameNode, nil)
local serverScriptService = newNode("ServerScriptService", gameNode, nil)
mapDirectory(`{ROOT}/shared`, newNode("Shared", replicatedStorage, nil))
mapDirectory(`{ROOT}/server`, newNode("Server", serverScriptService, nil))

local game = setmetatable({}, {
	__index = function(_, key: string): any
		if key == "GetService" then
			return function(_self: any, serviceName: string): any
				local service = gameNode.children[serviceName]
				if service == nil then
					error(
						`GetService("{serviceName}") ist im Testbaum nicht verfügbar (nur reine Logik testen)`
					)
				end
				return proxy(service)
			end
		end
		return proxy(gameNode)[key]
	end,
})

-- require für virtuelle Module ---------------------------------------------------------------------

local cache: { [VNode]: any } = {}
local loading: { [VNode]: boolean } = {}
local requireModule: (target: any) -> any

local function environmentFor(node: VNode): { [string]: any }
	return {
		script = proxy(node),
		game = game,
		require = function(target: any): any
			return requireModule(target)
		end,
		task = task,
		Vector3 = roblox.Vector3,
		Vector2 = roblox.Vector2,
		CFrame = roblox.CFrame,
		Color3 = roblox.Color3,
		UDim2 = roblox.UDim2,
		Enum = roblox.Enum,
	}
end

requireModule = function(target: any): any
	local node = nodeOf[target]
	if node == nil then
		error(`require: kein Modul im Testbaum ({tostring(target)})`, 2)
	end
	if cache[node] ~= nil then
		return cache[node]
	end
	local file = node.file
	if file == nil then
		error(`require: {fullName(node)} ist kein ModuleScript`, 2)
	end
	if loading[node] then
		error(`require: Zyklus bei {fullName(node)}`, 2)
	end
	loading[node] = true
	local chunk = luau.load(fs.readFile(file), { debugName = file, environment = environmentFor(node) })
	local result = chunk()
	loading[node] = nil
	cache[node] = result
	return result
end

-- Pfad wie "ReplicatedStorage/Shared/Logic/LootTable"
local function use(path: string): any
	local node = gameNode
	for part in string.gmatch(path, "[^/]+") do
		local child = node.children[part]
		if child == nil then
			error(`use: {path} nicht gefunden`, 2)
		end
		node = child
	end
	return requireModule(proxy(node))
end

-- Mini-Testframework ---------------------------------------------------------------------------------

local function describe(value: any): string
	if type(value) == "string" then
		return `"{value}"`
	end
	return tostring(value)
end

local function deepEqual(a: any, b: any): boolean
	if a == b then
		return true
	end
	if type(a) ~= "table" or type(b) ~= "table" then
		return false
	end
	for key, value in a do
		if not deepEqual(value, b[key]) then
			return false
		end
	end
	for key in b do
		if a[key] == nil then
			return false
		end
	end
	return true
end

local function fail(message: string, extra: string?)
	error(if extra then `{message} ({extra})` else message, 3)
end

local t = {}

function t.eq(actual: any, expected: any, message: string?)
	if actual ~= expected then
		fail(`erwartet {describe(expected)}, erhalten {describe(actual)}`, message)
	end
end

function t.deepEq(actual: any, expected: any, message: string?)
	if not deepEqual(actual, expected) then
		fail("Tabellen unterscheiden sich", message)
	end
end

function t.near(actual: number, expected: number, tolerance: number, message: string?)
	if not (math.abs(actual - expected) <= tolerance) then
		fail(`erwartet {expected} ± {tolerance}, erhalten {actual}`, message)
	end
end

function t.ok(value: any, message: string?)
	if not value then
		fail(`erwartet wahr, erhalten {describe(value)}`, message)
	end
end

function t.no(value: any, message: string?)
	if value then
		fail(`erwartet falsch/nil, erhalten {describe(value)}`, message)
	end
end

function t.fails(fn: () -> (), message: string?)
	local ok = pcall(fn)
	if ok then
		fail("erwartet einen Fehler", message)
	end
end

t.use = use
t.deepCopy = function(value: any): any
	if type(value) ~= "table" then
		return value
	end
	local copy = {}
	for key, child in value do
		copy[key] = t.deepCopy(child)
	end
	return copy
end

type Case = { name: string, fn: () -> () }
local cases: { Case } = {}
local currentGroup = ""

function t.test(name: string, fn: () -> ())
	table.insert(cases, { name = `{currentGroup} › {name}`, fn = fn })
end

-- Specs laden und ausführen --------------------------------------------------------------------------

local filter = process.args[1]
local specFiles = fs.readDir(SPECS)
table.sort(specFiles)
for _, entry in specFiles do
	if string.match(entry, "%.spec%.luau$") and (filter == nil or string.find(entry, filter, 1, true)) then
		local path = `{SPECS}/{entry}`
		currentGroup = string.gsub(entry, "%.spec%.luau$", "")
		local chunk = luau.load(fs.readFile(path), {
			debugName = path,
			environment = { task = task, Vector3 = roblox.Vector3, CFrame = roblox.CFrame },
		})
		local register = chunk()
		register(t)
	end
end

local passed, failed = 0, 0
for _, case in cases do
	local ok, err = pcall(case.fn)
	if ok then
		passed += 1
		print(`  ok    {case.name}`)
	else
		failed += 1
		print(`  FAIL  {case.name}\n        {err}`)
	end
end
print(`\n{passed} bestanden, {failed} fehlgeschlagen ({#cases} Tests)`)
process.exit(if failed == 0 then 0 else 1)
