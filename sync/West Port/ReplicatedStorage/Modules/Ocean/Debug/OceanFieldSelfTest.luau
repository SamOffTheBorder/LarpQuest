--!strict
--[[
	OceanFieldSelfTest

	Debug/verification harness for OceanField (tasks.md 1.5, 1.6). Not part of
	the runtime game loop — run from the Studio command bar:

		require(game.ReplicatedStorage.Modules.Ocean.Debug.OceanFieldSelfTest).run()

	Verifies two spec requirements from specs/ocean-field/spec.md:

	1. "Same inputs produce same output across machines" — since Height/Normal
	   are pure functions of (x, z, t, profile) with no internal state, calling
	   them twice (simulating two independent call sites / clients) at the
	   same inputs must return bit-identical results. This is the whole basis
	   for "client is truth" (design.md Decision D1): there is no state to
	   desync, only a shared formula, so if this test ever fails the
	   determinism guarantee is broken and nothing downstream (mesh, boat
	   buoyancy, swim trigger) can be trusted to agree between clients.

	2. "Query cost stays bounded regardless of caller" — per-query cost should
	   scale with component count (<=8), not with how many times the field is
	   queried per frame (hundreds of mesh bones, several boat probes, many
	   players). This is a spot-check microbenchmark, not a formal perf suite.
]]

local OceanField = require(script.Parent.Parent.OceanField)
local WaterProfiles = require(script.Parent.Parent.WaterProfiles)
local OceanRegions = require(script.Parent.Parent.OceanRegions)

local OceanFieldSelfTest = {}

local function checkDeterminism(): boolean
	local prepared = OceanField.PrepareProfile(WaterProfiles.Harbor)
	local samples = {
		{ x = 0, z = 0, t = 0 },
		{ x = 123.5, z = -87.25, t = 42.75 },
		{ x = -400, z = 600, t = 9001.125 },
	}

	local ok = true
	for _, s in samples do
		-- Simulate two independent call sites (e.g. "client A" and "server")
		-- by calling twice with identical inputs and nothing shared but the
		-- prepared profile table — no cache, no memoization to cheat with.
		local h1 = OceanField.Height(s.x, s.z, s.t, prepared)
		local h2 = OceanField.Height(s.x, s.z, s.t, prepared)
		local n1 = OceanField.Normal(s.x, s.z, s.t, prepared)
		local n2 = OceanField.Normal(s.x, s.z, s.t, prepared)

		if h1 ~= h2 then
			warn(string.format(
				"OceanFieldSelfTest: Height NOT deterministic at (%.2f, %.2f, %.3f): %.10f vs %.10f",
				s.x, s.z, s.t, h1, h2))
			ok = false
		end
		if n1 ~= n2 then
			warn(string.format(
				"OceanFieldSelfTest: Normal NOT deterministic at (%.2f, %.2f, %.3f)",
				s.x, s.z, s.t))
			ok = false
		end
	end

	if ok then
		print("OceanFieldSelfTest: determinism OK — Height/Normal agree across repeated calls at identical inputs.")
	end
	return ok
end

local function checkQueryCost(): boolean
	local prepared = OceanField.PrepareProfile(WaterProfiles.Harbor)
	local componentCount = #prepared.components

	-- Simulate realistic simultaneous callers in one frame: a mesh patch's
	-- worth of bones, several boats' worth of probes, and a few players'
	-- swim-state checks. Cost per query should not grow with total callers.
	local meshBoneSamples = 200
	local boatProbeSamples = 8 * 4 -- 4 boats * 8 probes
	local swimCheckSamples = 20 -- players

	local totalCalls = meshBoneSamples + boatProbeSamples + swimCheckSamples

	local start = os.clock()
	for i = 1, totalCalls do
		local x = (i * 37) % 1000
		local z = (i * 53) % 1000
		OceanField.Height(x, z, 12.34, prepared)
	end
	local elapsed = os.clock() - start
	local perCall = elapsed / totalCalls

	print(string.format(
		"OceanFieldSelfTest: %d component(s), %d total queries in %.4f ms (%.6f ms/query).",
		componentCount, totalCalls, elapsed * 1000, perCall * 1000))

	-- Not a hard perf gate (per tasks.md 1.6, "spot-check ... not a formal
	-- perf suite") — just flag if a query is unexpectedly expensive, which
	-- would indicate an accidental O(n) dependency crept in (e.g. table
	-- allocation per call, or a component list growing unbounded).
	local ok = perCall < 0.01 -- 10 microseconds/query is a generous ceiling
	if not ok then
		warn("OceanFieldSelfTest: per-query cost looks unexpectedly high — check for allocations or unbounded loops inside Height/Normal.")
	end
	return ok
end

local function checkRegionContract(): boolean
	local region = OceanRegions.Regions.WestPortHarbor
	if not region or not region.gameplayEnabled or region.waterLevel == nil then
		warn("OceanFieldSelfTest: WestPortHarbor region is missing required authored fields.")
		return false
	end

	local center = OceanRegions.Find(region.center.X, region.center.Z, true)
	local edgeX = region.center.X + region.size.X / 2 + 1
	local outside = OceanRegions.Find(edgeX, region.center.Z, true)
	local horizonPoint = region.center.X + region.size.X / 2 + region.visualHorizonExtent / 2
	local horizonVisible = OceanRegions.IsWithinVisualHorizon(horizonPoint, region.center.Z)
	local horizonGameplay = OceanRegions.Find(horizonPoint, region.center.Z, true)

	local exclusionProbe: any = {
		name = "ExclusionProbe",
		center = Vector3.zero,
		size = Vector2.new(100, 100),
		profileName = "Harbor",
		waterLevel = 0,
		gameplayEnabled = true,
		exclusions = { { minX = -5, maxX = 5, minZ = -5, maxZ = 5 } },
		visualHorizonExtent = 100,
	}
	local exclusionHandled = not OceanRegions.Contains(exclusionProbe, 0, 0)
	local profile = WaterProfiles.GetProfileForRegion(region.name)
	local preparedA = OceanField.PrepareProfile(profile)
	local preparedB = OceanField.PrepareProfile(profile)
	local x, z, t = region.center.X + 31.25, region.center.Z - 17.5, 123.75
	local sameHeight = OceanField.Height(x, z, t, preparedA) == OceanField.Height(x, z, t, preparedB)
	local sameNormal = OceanField.Normal(x, z, t, preparedA) == OceanField.Normal(x, z, t, preparedB)

	local ok = center == region and outside == nil and horizonVisible and horizonGameplay == nil
		and exclusionHandled and sameHeight and sameNormal
	if ok then
		print("OceanFieldSelfTest: OceanRegions contract OK — profile selection, exits, exclusions, visual-only horizon, and client/server field parity agree.")
	else
		warn("OceanFieldSelfTest: OceanRegions contract failed — check boundary, profile, exclusion, or horizon semantics.")
	end
	return ok
end

function OceanFieldSelfTest.run()
	local determinismOk = checkDeterminism()
	local costOk = checkQueryCost()
	local regionsOk = checkRegionContract()
	if determinismOk and costOk and regionsOk then
		print("OceanFieldSelfTest: ALL CHECKS PASSED.")
	else
		warn("OceanFieldSelfTest: one or more checks FAILED — see warnings above.")
	end
	return determinismOk and costOk and regionsOk
end

return OceanFieldSelfTest
