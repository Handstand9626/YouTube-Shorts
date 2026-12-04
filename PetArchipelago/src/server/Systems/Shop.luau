--!strict
-- Hafen-Shop: Käufe prüfen und buchen.
-- Preis, Wirkung und Artikel kommen ausschließlich aus ShopConfig/ToolConfig auf dem Server.
-- Geprüft wird: Artikel existiert, Spielstand geladen, Spieler steht an der Ladentheke,
-- genug Münzen, Angel noch nicht gekauft. Prüfung und Buchung laufen ohne Unterbrechung (kein yield).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)
local ShopConfig = require(Shared.Config.ShopConfig)
local ToolConfig = require(Shared.Config.ToolConfig)

local Logic = script.Parent.Parent.Logic
local Guard = require(Logic.Guard)
local RateLimiter = require(Logic.RateLimiter)
local ShopLogic = require(Logic.ShopLogic)
local PlayerData = require(script.Parent.PlayerData)
local StateSync = require(script.Parent.StateSync)
local Locations = require(script.Parent.Locations)
local Rods = require(script.Parent.Rods)
local Notify = require(script.Parent.Notify)

-- Erlaubter Höhenunterschied zwischen Spieler und Ladentheke
local MAX_HEIGHT_DIFFERENCE = 12

local Shop = {}

local purchaseLimiter = RateLimiter.new(2, 4)

local function fail(reason: string): Types.ActionResult
	return { ok = false, reason = reason }
end

local function isNearCounter(player: Player, shopId: string): boolean
	local counter = Locations.shopCounter(shopId)
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if counter == nil or root == nil or not root:IsA("BasePart") then
		return false
	end
	return Guard.withinHorizontal(root.Position, counter, ShopConfig.interactRadius, MAX_HEIGHT_DIFFERENCE)
end

local function onRequestPurchase(player: Player, shopArg: unknown, itemArg: unknown): Types.ActionResult
	if not purchaseLimiter.allow(player) then
		return fail("Bitte etwas langsamer.")
	end
	local shopId = Guard.shortString(shopArg, 32)
	local itemId = Guard.shortString(itemArg, 32)
	if shopId == nil or itemId == nil then
		return fail("Diesen Artikel gibt es nicht.")
	end
	local shop = ShopConfig.shops[shopId]
	if shop == nil then
		return fail("Diesen Shop gibt es nicht.")
	end
	local item = ShopLogic.findItem(shop, itemId)
	if item == nil then
		return fail("Diesen Artikel gibt es nicht.")
	end
	local profile = PlayerData.get(player)
	if profile == nil then
		return fail("Dein Spielstand lädt noch …")
	end
	if not isNearCounter(player, shopId) then
		return fail("Geh näher an die Ladentheke im Hafen.")
	end
	local ok, reason = ShopLogic.canPurchase(profile.data, item, ToolConfig.tools)
	if not ok then
		return fail(reason or "Kauf nicht möglich.")
	end
	ShopLogic.applyPurchase(profile.data, item)

	-- Gekaufte Angel ersetzen und direkt in die Hand nehmen
	Rods.refresh(player, true)
	StateSync.coinsChanged(player)
	StateSync.markDirty(player)
	local tool = ToolConfig.tools[item.toolId]
	Notify.send(
		player,
		`Gekauft: {if tool then tool.displayName else item.id}! Jetzt ausgerüstet.`,
		"Success"
	)
	return { ok = true }
end

function Shop.init()
	Net.func("RequestPurchase").OnServerInvoke = onRequestPurchase
	Players.PlayerRemoving:Connect(function(player: Player)
		purchaseLimiter.remove(player)
	end)
end

return Shop
