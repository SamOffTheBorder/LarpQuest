--!strict
--[[
	OceanRenderMetrics

	Client-only observability for the production ocean. It records renderer work
	without feeding back into field, region, swim, or boat decisions. Reports are
	periodic and intentionally compact so enabling this module cannot become a
	per-frame logging cost.
]]

local Stats = game:GetService("Stats")

local OceanRenderMetrics = {}
local textureController: any = nil

function OceanRenderMetrics.SetTextureController(controller: any?)
	textureController = controller
end

local REPORT_INTERVAL = 2
local reportClock = 0
local frameStart = 0
local boneTransformsByCadence: { [string]: number } = {
	Full = 0,
	Mid = 0,
	Far = 0,
	Behind = 0,
}

local snapshot = {
	activeNearPatches = 0,
	totalNearPatches = 0,
	boneTransformsByCadence = boneTransformsByCadence,
	midTiles = 0,
	horizonTiles = 0,
	foamInstances = 0,
	boneTransformsAttempted = 0,
	boneTransformsApplied = 0,
	boneTransformsDeferred = 0,
	frameTimeMs = 0,
	memoryMb = 0,
}

function OceanRenderMetrics.BeginFrame()
	frameStart = os.clock()
	for cadence, _ in snapshot.boneTransformsByCadence do
		snapshot.boneTransformsByCadence[cadence] = 0
	end
	snapshot.boneTransformsAttempted = 0
	snapshot.boneTransformsApplied = 0
	snapshot.boneTransformsDeferred = 0
end

function OceanRenderMetrics.RecordBoneTransform(cadence: string)
	local counts = snapshot.boneTransformsByCadence
	counts[cadence] = (counts[cadence] or 0) + 1
	snapshot.boneTransformsAttempted += 1
	snapshot.boneTransformsApplied += 1
end

function OceanRenderMetrics.RecordBoneDeferred(count: number)
	snapshot.boneTransformsAttempted += count
	snapshot.boneTransformsDeferred += count
end

function OceanRenderMetrics.SetNearPatches(total: number, active: number)
	snapshot.totalNearPatches = total
	snapshot.activeNearPatches = active
end

function OceanRenderMetrics.SetCoverage(midTiles: number, horizonTiles: number)
	snapshot.midTiles = midTiles
	snapshot.horizonTiles = horizonTiles
end

function OceanRenderMetrics.SetFoamInstances(count: number)
	snapshot.foamInstances = count
end

local function readMemoryMb(): number
	local ok, value = pcall(function()
		return Stats:GetTotalMemoryUsageMb()
	end)
	return if ok and typeof(value) == "number" then value else 0
end

function OceanRenderMetrics.EndFrame(now: number?)
	if frameStart > 0 then
		snapshot.frameTimeMs = (os.clock() - frameStart) * 1000
	end
	reportClock += now or 0
	if reportClock < REPORT_INTERVAL then
		return
	end
	reportClock = 0
	snapshot.memoryMb = readMemoryMb()
	local counts = snapshot.boneTransformsByCadence
	print(string.format(
		"OceanMetrics: near %d/%d, bones attempted=%d applied=%d deferred=%d full=%d mid=%d far=%d behind=%d, tiles mid=%d horizon=%d, foam=%d, frame=%.2fms, memory=%.1fMB",
		snapshot.activeNearPatches,
		snapshot.totalNearPatches,
		snapshot.boneTransformsAttempted,
		snapshot.boneTransformsApplied,
		snapshot.boneTransformsDeferred,
		counts.Full,
		counts.Mid,
		counts.Far,
		counts.Behind,
		snapshot.midTiles,
		snapshot.horizonTiles,
		snapshot.foamInstances,
		snapshot.frameTimeMs,
		snapshot.memoryMb
	))
end

function OceanRenderMetrics.GetSnapshot(): any
	return {
		textureFlipbook = if textureController then textureController:GetSnapshot() else nil,
		activeNearPatches = snapshot.activeNearPatches,
		totalNearPatches = snapshot.totalNearPatches,
		boneTransformsByCadence = table.clone(snapshot.boneTransformsByCadence),
		midTiles = snapshot.midTiles,
		horizonTiles = snapshot.horizonTiles,
		foamInstances = snapshot.foamInstances,
		boneTransformsAttempted = snapshot.boneTransformsAttempted,
		boneTransformsApplied = snapshot.boneTransformsApplied,
		boneTransformsDeferred = snapshot.boneTransformsDeferred,
		frameTimeMs = snapshot.frameTimeMs,
		memoryMb = snapshot.memoryMb,
	}
end

return OceanRenderMetrics
