--!strict
--[[
	OceanRegions

	Map-authored gameplay water boundaries. This module is deliberately independent
	of WaterProfiles so every consumer can resolve the same membership result
	without importing renderer code or inspecting Workspace geometry.

	The region's `waterLevel` is the absolute rest-plane Y. `visualHorizonExtent`
	is visual-only coverage outside the gameplay rectangle; it never makes that
	area navigable. HighQualityPatches are marker-backed renderer configuration,
	not gameplay geometry.
]]

local OceanRegions = {}

export type Exclusion = {
	minX: number,
	maxX: number,
	minZ: number,
	maxZ: number,
	name: string?,
}

export type Region = {
	name: string,
	center: Vector3,
	size: Vector2,
	profileName: string,
	waterLevel: number,
	gameplayEnabled: boolean,
	exclusions: { Exclusion },
	visualHorizonExtent: number,
}

export type HighQualityPatch = {
	id: string,
	markerName: string,
	markerOrder: number,
	footprint: Vector2,
	profileName: string,
	visibleRange: number,
	surfaceOffset: number,
}

-- WestPort's seven existing High Quality marker Parts are intentionally kept
-- as marker-order entries because the exported DataModel preserves their
-- authored transforms but not unique names. The runtime inventory report
-- records each marker's resolved world center on startup.
OceanRegions.HighQualityPatches = {
	WestPortHarbor = {
		{
			id = "WestPortHarbor_HighQuality_01",
			markerName = "Part",
			markerOrder = 1,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
		{
			id = "WestPortHarbor_HighQuality_02",
			markerName = "Part",
			markerOrder = 2,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
		{
			id = "WestPortHarbor_HighQuality_03",
			markerName = "Part",
			markerOrder = 3,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
		{
			id = "WestPortHarbor_HighQuality_04",
			markerName = "Part",
			markerOrder = 4,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
		{
			id = "WestPortHarbor_HighQuality_05",
			markerName = "Part",
			markerOrder = 5,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
		{
			id = "WestPortHarbor_HighQuality_06",
			markerName = "Part",
			markerOrder = 6,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
		{
			id = "WestPortHarbor_HighQuality_07",
			markerName = "Part",
			markerOrder = 7,
			footprint = Vector2.new(384, 500),
			profileName = "Harbor",
			visibleRange = 600,
			surfaceOffset = 0.05,
		},
	},
} :: { [string]: { HighQualityPatch } }

-- The gameplay rectangle is the reviewed WestPort harbor basin. Its Y value
-- is explicit rather than inferred from marker Parts or terrain geometry.
OceanRegions.Regions = {
	WestPortHarbor = {
		name = "WestPortHarbor",
		center = Vector3.new(10, 12.5, 215),
		size = Vector2.new(1520, 370),
		profileName = "Harbor",
		waterLevel = 12.5,
		gameplayEnabled = true,
		-- No reviewed islands or land cutouts currently sit inside the
		-- authored harbor rectangle. Add explicit entries here when they do;
		-- never infer them from visual Parts.
		exclusions = {},
		-- Keep the visual horizon beyond the camera's shallow-angle view so the
		-- pooled coverage edge does not read as a hard ocean cutoff.
		visualHorizonExtent = 10000,
	},
} :: { [string]: Region }

local function isExcluded(region: Region, x: number, z: number): boolean
	for _, exclusion in region.exclusions do
		if x >= exclusion.minX and x <= exclusion.maxX
			and z >= exclusion.minZ and z <= exclusion.maxZ then
			return true
		end
	end
	return false
end

--- Returns whether a point belongs to a region's authored rectangle and is not
--- inside one of its authored land exclusions.
function OceanRegions.Contains(region: Region, x: number, z: number): boolean
	local halfX = region.size.X / 2
	local halfZ = region.size.Y / 2
	return math.abs(x - region.center.X) <= halfX
		and math.abs(z - region.center.Z) <= halfZ
		and not isExcluded(region, x, z)
end

--- Returns the one authored region that owns a point, or nil. Set
--- `gameplayOnly` to true for swimming/boats; visual horizon extents never
--- participate in this rectangle membership check.
function OceanRegions.Find(x: number, z: number, gameplayOnly: boolean?): Region?
	for _, region in OceanRegions.Regions do
		if (not gameplayOnly or region.gameplayEnabled) and OceanRegions.Contains(region, x, z) then
			return region
		end
	end
	return nil
end

--- Returns whether a point may be covered by the client-only distant illusion.
--- This helper is intentionally separate from Find so it cannot accidentally
--- make a horizon tile a gameplay-water source.
function OceanRegions.IsWithinVisualHorizon(x: number, z: number): boolean
	for _, region in OceanRegions.Regions do
		local halfX = region.size.X / 2
		local halfZ = region.size.Y / 2
		local outsideX = math.max(math.abs(x - region.center.X) - halfX, 0)
		local outsideZ = math.max(math.abs(z - region.center.Z) - halfZ, 0)
		if math.sqrt(outsideX * outsideX + outsideZ * outsideZ) <= region.visualHorizonExtent then
			return true
		end
	end
	return false
end

function OceanRegions.GetHighQualityPatch(regionName: string, markerOrder: number): HighQualityPatch?
	local patches = OceanRegions.HighQualityPatches[regionName]
	return if patches then patches[markerOrder] else nil
end

return OceanRegions
