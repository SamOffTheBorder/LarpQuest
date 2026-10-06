local DevAccess = require(script.Parent.DevAccess)

local HostPermissions = {}

-- In-memory only, per server instance — never persisted (design.md Decision 1).
-- Keyed by UserId rather than Player so a mid-session rejoin doesn't silently
-- drop co-host status while the same person is still in the same server.
local coHosts = {}

function HostPermissions.IsOwner(player: Player): boolean
	return player.UserId == game.PrivateServerOwnerId
end

-- Developer override: a listed developer who has entered the dev passcode this
-- session gets host access on ANY server, public or private — the host panel is
-- the most convenient way to drive the same match settings the dev console
-- already exposes. Deliberately requires the passcode second factor (not just a
-- listed UserId), matching Dev.legacy.luau's own two-factor gate, so merely
-- being on the dev list isn't enough to hand out live match controls.
function HostPermissions.IsDevHost(player: Player): boolean
	return DevAccess.HasUnlocked(player)
end

function HostPermissions.HasAccess(player: Player): boolean
	return HostPermissions.IsOwner(player)
		or coHosts[player.UserId] == true
		or HostPermissions.IsDevHost(player)
end

function HostPermissions.Promote(player: Player, target: Player): boolean
	if not HostPermissions.IsOwner(player) then return false end
	coHosts[target.UserId] = true
	return true
end

function HostPermissions.Demote(player: Player, target: Player): boolean
	if not HostPermissions.IsOwner(player) then return false end
	coHosts[target.UserId] = nil
	return true
end

game:GetService("Players").PlayerRemoving:Connect(function(player)
	coHosts[player.UserId] = nil
end)

return HostPermissions
