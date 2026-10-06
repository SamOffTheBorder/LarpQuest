-- Shared developer identity/passcode gate.
--
-- Extracted from Server/Dev.legacy.luau so the dev list and passcode live in
-- exactly one place — Dev.legacy.luau (the dev console) and HostPermissions
-- (the private-server host panel) both consult this rather than keeping their
-- own drifting copies of the same UserId table.
--
-- SECURITY (carried over from Dev.legacy.luau, unchanged in substance):
-- identity is the gate. UserId is assigned by Roblox and cannot be spoofed over
-- a remote, so a non-listed player cannot get in regardless of what they send.
-- The passcode is a SECOND factor for listed developers only (so a hijacked or
-- shared session still needs it), never the sole check. An empty DEV_USER_IDS
-- fails closed — unconfigured can never mean "open to all".

local DevAccess = {}

local DEV_USER_IDS = {
	[118694830] = true, -- ImSlackboy / project owner
	[11176056321] = true, -- Kana0_0Berry / Programmer
	[89878628] = true, -- Battezone / Animator
	[1224711024] = true, -- Jackpot / Programmer
	[5093558961] = true, -- Ari / Builder
	[121289720] = true, -- Marii / Admin
	[495996635] = true, -- Skull / Admin
}

DevAccess.Passcode = "177013"

-- Players who have passed BOTH factors this session (listed UserId + correct
-- passcode). In-memory per server instance, keyed by UserId so a mid-session
-- rejoin doesn't silently drop access for the same person — same reasoning as
-- HostPermissions' coHosts table.
local unlocked = {}

function DevAccess.IsDeveloper(player: Player): boolean
	return DEV_USER_IDS[player.UserId] == true
end

-- Second factor. Returns false for non-developers no matter what they send, so
-- the passcode branch is unreachable (and unprobeable) for them.
function DevAccess.Unlock(player: Player, passcode: string): boolean
	if not DevAccess.IsDeveloper(player) then return false end
	if passcode ~= DevAccess.Passcode then return false end
	unlocked[player.UserId] = true
	return true
end

-- True only once a listed developer has entered the passcode this session.
function DevAccess.HasUnlocked(player: Player): boolean
	return unlocked[player.UserId] == true
end

function DevAccess.Lock(player: Player)
	unlocked[player.UserId] = nil
end

game:GetService("Players").PlayerRemoving:Connect(function(player)
	unlocked[player.UserId] = nil
end)

return DevAccess
