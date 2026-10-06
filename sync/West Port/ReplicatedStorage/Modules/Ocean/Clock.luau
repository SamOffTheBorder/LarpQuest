--!strict
--[[
	Clock
	
	absavs

	The single time source every OceanField caller must use. Wraps
	Workspace:GetServerTimeNow(), which both the server and every client
	resolve to the same value (Roblox keeps client clocks synced to the
	server for this API) — this is what lets OceanField.Height/Normal produce
	identical results everywhere with zero replication (see OceanField.luau's
	header and design.md Decision D1).

	Never substitute os.clock(), tick(), or DateTime.now() for ocean queries:
	those are per-machine and would desync the wave field between clients.
]]

local Workspace = game:GetService("Workspace")

local Clock = {}

function Clock.Now(): number
	return Workspace:GetServerTimeNow()
end

return Clock
