--!strict
-- Hinweistexte an einen Spieler (erscheinen oben im Bildschirm).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Types = require(Shared.Types)
local Net = require(Shared.Net)

local Notify = {}

function Notify.send(player: Player, text: string, kind: Types.NotifyKind?)
	if player.Parent ~= Players then
		return
	end
	local resolvedKind: Types.NotifyKind = kind or "Info"
	local payload: Types.NotifyPayload = { text = text, kind = resolvedKind }
	Net.event("Notify"):FireClient(player, payload)
end

return Notify
