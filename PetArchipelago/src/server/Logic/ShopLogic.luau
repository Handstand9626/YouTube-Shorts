--!strict
-- Kaufregeln als reine Funktionen (testbar mit Lune). Der Shop-Dienst ruft canPurchase und
-- applyPurchase direkt nacheinander ohne yield auf, damit kein Doppelkauf möglich ist.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)

local ShopLogic = {}

function ShopLogic.findItem(shop: Types.ShopDef, itemId: string): Types.ShopItem?
	for _, item in shop.items do
		if item.id == itemId then
			return item
		end
	end
	return nil
end

function ShopLogic.canPurchase(
	data: Types.PlayerData,
	item: Types.ShopItem,
	tools: { [string]: Types.ToolDef }
): (boolean, string?)
	if item.kind == "Tool" then
		if tools[item.toolId] == nil then
			return false, "Diesen Artikel gibt es nicht."
		end
		if data.ownedTools[item.toolId] then
			return false, "Du besitzt diese Angel bereits."
		end
	end
	if not (item.price >= 0) then
		return false, "Ungültiger Preis."
	end
	if data.coins < item.price then
		local missing = item.price - data.coins
		return false, `Dir fehlen noch {missing} {if missing == 1 then "Münze" else "Münzen"}.`
	end
	return true, nil
end

-- Bucht den Kauf. Vorher immer canPurchase prüfen.
function ShopLogic.applyPurchase(data: Types.PlayerData, item: Types.ShopItem)
	data.coins -= item.price
	if item.kind == "Tool" then
		data.ownedTools[item.toolId] = true
		-- Gekaufte Angel automatisch ausrüsten
		data.equippedTool = item.toolId
	end
end

return ShopLogic
