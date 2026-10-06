--!strict
--[[
	OceanQuality

	Client visual budgets only. The tier changes patch density, pooled coverage,
	foam allocation, and update cadence; it never changes OceanField inputs or
	OceanRegions membership. Keep the numbers here explicit so profiling reports
	can identify the exact release candidate being measured.
]]

local OceanQuality = {}

export type Tier = {
	name: string,
	nearResolution: Vector2,
	nearMeshScale: number,
	nearVisibleRange: number,
	nearUpdateEveryNTicks: number,
	midRadius: number,
	midTileSize: number,
	horizonRadius: number,
	horizonTileSize: number,
	foamDensity: number,
	foamMaxCrestBlobs: number,
	foamMaxShoreSegments: number,
	foamMaxSprayEmitters: number,
	midUpdateEveryNTicks: number,
	farUpdateEveryNTicks: number,
	behindUpdateEveryNTicks: number,
}

OceanQuality.Tiers = {
	High = {
		name = "High",
		nearResolution = Vector2.new(6, 6),
		nearMeshScale = 3,
		nearVisibleRange = 600,
		nearUpdateEveryNTicks = 1,
		midRadius = 2,
		midTileSize = 900,
		horizonRadius = 5,
		horizonTileSize = 2000,
		foamDensity = 1,
		-- Per-cell ceilings. The 300-stud lattice naturally uses 25 samples;
		-- leave headroom without multiplying a large unused pool per tile.
		foamMaxCrestBlobs = 48,
		foamMaxShoreSegments = 110,
		foamMaxSprayEmitters = 12,
		midUpdateEveryNTicks = 2,
		farUpdateEveryNTicks = 4,
		behindUpdateEveryNTicks = 6,
	},
	Medium = {
		name = "Medium",
		nearResolution = Vector2.new(5, 5),
		nearMeshScale = 5,
		nearVisibleRange = 1000,
		nearUpdateEveryNTicks = 1,
		midRadius = 2,
		midTileSize = 820,
		horizonRadius = 4,
		horizonTileSize = 2000,
		foamDensity = 0.65,
		-- Medium carries restrained crest accents across its larger footprint.
		foamMaxCrestBlobs = 20,
		foamMaxShoreSegments = 72,
		foamMaxSprayEmitters = 8,
		midUpdateEveryNTicks = 3,
		farUpdateEveryNTicks = 6,
		behindUpdateEveryNTicks = 8,
	},
	Low = {
		name = "Low",
		nearResolution = Vector2.new(4, 4),
		nearMeshScale = 10,
		nearVisibleRange = 5000,
		nearUpdateEveryNTicks = 2,
		midRadius = 1,
		midTileSize = 760,
		horizonRadius = 3,
		horizonTileSize = 1600,
		foamDensity = 0.3,
		-- Low is distant coverage: a handful of white specks preserves scale
		-- without filling every 1000-stud tile with close-range foam geometry.
		foamMaxCrestBlobs = 6,
		foamMaxShoreSegments = 32,
		foamMaxSprayEmitters = 0,
		midUpdateEveryNTicks = 4,
		farUpdateEveryNTicks = 8,
		behindUpdateEveryNTicks = 10,
	},
} :: { [string]: Tier }

function OceanQuality.Get(name: string?): Tier
	return OceanQuality.Tiers[name or "High"] or OceanQuality.Tiers.High
end

function OceanQuality.IsValid(name: string?): boolean
	return name ~= nil and OceanQuality.Tiers[name] ~= nil
end

--- Applies only the tier's renderer cadence to a cloned visual table.
function OceanQuality.ApplyVisualBudget(visual: any, tier: Tier): any
	local result = table.clone(visual)
	result.visualMidUpdateEvery = tier.midUpdateEveryNTicks
	result.visualFarUpdateEvery = tier.farUpdateEveryNTicks
	result.visualBehindUpdateEvery = tier.behindUpdateEveryNTicks
	return result
end

return OceanQuality
