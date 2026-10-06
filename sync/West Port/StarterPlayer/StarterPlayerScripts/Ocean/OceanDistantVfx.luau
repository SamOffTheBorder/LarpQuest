--!strict
--[[
	OceanDistantVfx

	Fixed reusable visual-only pool for mid and horizon coverage. Build is the
	only place that creates Parts or textures. Update only camera-snaps cells,
	repositions existing Parts through a hidden recycle point, updates material
	response, and applies no gameplay state.
]]

local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local OceanDistantVfx = {}

local OVERLAP = 12
local HIDDEN_RECYCLE_POSITION = Vector3.new(0, -10000, 0)

local function snapToLattice(value: number, tileSize: number, anchor: number): number
	return anchor + math.round((value - anchor) / tileSize) * tileSize
end

export type Patch = {
	center: Vector3,
	size: Vector2,
}

type Tile = {
	part: BasePart,
	column: number,
	row: number,
	baseTransparency: number,
	scroll: Texture?,
}

type CoverageExclusion = {
	center: Vector2,
	size: Vector2,
}

type Instance_ = {
	_model: Model,
	_surfacePart: BasePart,
	_tiles: { Tile },
	_horizonTiles: { Tile },
	_midCenter: Vector3?,
	_horizonCenter: Vector3?,
	_minReflectance: number,
	_maxReflectance: number,
	_midRadius: number,
	_midTileSize: number,
	_horizonRadius: number,
	_horizonTileSize: number,
	_coverageYOffset: number,
	_updateTick: number,
	_midUpdateEvery: number,
	_horizonUpdateEvery: number,
	Update: (self: Instance_, t: number, focus: Vector3?) -> (),
	GetTileCounts: (self: Instance_) -> (number, number),
	Destroy: (self: Instance_) -> (),
}

local function makeVisualPart(
	name: string,
	size: number,
	color: Color3,
	transparency: number,
	reflectance: number,
	parent: Instance
): BasePart
	local part = Instance.new("Part")
	part.Name = name
	part.Size = Vector3.new(size + OVERLAP, 0.1, size + OVERLAP)
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.CastShadow = false
	-- Smooth faces prevent the default Studs/Inlet pattern from showing through
	-- the translucent water as a square grid near the camera.
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Material = Enum.Material.Glass
	part.Color = color
	part.Transparency = transparency
	part.Reflectance = reflectance
	part.Parent = parent
	return part
end

local function recycleAndPlace(tiles: { Tile }, center: Vector3, tileSize: number, y: number)
	-- Hide first so a cell change cannot expose a tile at its old visible
	-- position for one frame. No instances are allocated or destroyed here.
	for _, tile in tiles do
		tile.part.CFrame = CFrame.new(HIDDEN_RECYCLE_POSITION)
	end
	for _, tile in tiles do
		tile.part.CFrame = CFrame.new(
			center.X + tile.column * tileSize,
			y,
			center.Z + tile.row * tileSize
		)
	end
end

function OceanDistantVfx.Build(patch: Patch, preparedProfile: any, parent: Instance, options: any?): Instance_
	local visual = preparedProfile.visual
	local settings = options or {}
	local midRadius = math.max(0, math.floor(settings.midRadius or 2))
	local midTileSize = math.max(64, settings.midTileSize or 900)
	local horizonRadius = math.max(1, math.floor(settings.horizonRadius or 3))
	local horizonTileSize = math.min(2000, math.max(64, settings.horizonTileSize or 2000))
	local coverageYOffset = settings.coverageYOffset or -7.55
	local tileOverlap = settings.tileOverlap or OVERLAP
	local midUpdateEvery = math.max(1, math.floor(settings.midUpdateEvery or 2))
	local horizonUpdateEvery = math.max(1, math.floor(settings.horizonUpdateEvery or 4))
	local coverageGridAnchor = if typeof(settings.coverageGridAnchor) == "Vector2"
		then settings.coverageGridAnchor
		else nil
	local coverageCutoutSize = if typeof(settings.coverageCutoutSize) == "Vector2"
		then settings.coverageCutoutSize
		else nil
	local coverageGridAnchorAttribute = if typeof(settings.coverageGridAnchorEnabledAttribute) == "string"
		then settings.coverageGridAnchorEnabledAttribute
		else nil
	local coverageGridAnchorDefaultEnabled = settings.coverageGridAnchorDefaultEnabled == true
	local coverageExclusionRegions: { CoverageExclusion } = {}
	if typeof(settings.coverageExclusionRegions) == "table" then
		for _, region in settings.coverageExclusionRegions do
			if typeof(region) == "table"
				and typeof(region.center) == "Vector2"
				and typeof(region.size) == "Vector2"
			then
				table.insert(coverageExclusionRegions, {
					center = region.center,
					size = Vector2.new(math.max(1, region.size.X), math.max(1, region.size.Y)),
				})
			end
		end
	end
	local coverageExclusionEnabledAttribute = if typeof(settings.coverageExclusionEnabledAttribute) == "string"
		then settings.coverageExclusionEnabledAttribute
		else coverageGridAnchorAttribute

	local model = Instance.new("Model")
	model.Name = "OceanWorldCoverage"
	model:SetAttribute("OceanPatchKind", "WorldCoverage")
	model:SetAttribute("VisualOnly", true)
	if coverageGridAnchor then
		model:SetAttribute("OceanCoverageGridAnchorX", coverageGridAnchor.X)
		model:SetAttribute("OceanCoverageGridAnchorZ", coverageGridAnchor.Y)
	end
	model:SetAttribute("OceanCoverageExclusionCount", #coverageExclusionRegions)
	CollectionService:AddTag(model, "OceanWaterVfx")

	local nearRestColor = visual.baseColor:Lerp(visual.surfaceColor, 0.55)
	local submergedColor = nearRestColor
	local nearReflectance = visual.fresnelMinReflectance or visual.surfaceReflectance or 0.1
	local midTransparency = math.clamp(visual.surfaceTransparency + 0.11, 0.2, 0.34)
	local tiles: { Tile } = {}
	local foamSurface: BasePart? = nil
	local midCutoutParts: { BasePart } = {}
	local horizonCutoutParts: { BasePart } = {}
	local midCutoutScrolls: { Texture } = {}

	local function overlapsCoverageExclusion(part: BasePart, enabled: boolean): boolean
		if not enabled then
			return false
		end
		for _, region in coverageExclusionRegions do
			local overlapsX = math.abs(part.Position.X - region.center.X)
				< (part.Size.X + region.size.X) * 0.5 - 0.05
			local overlapsZ = math.abs(part.Position.Z - region.center.Y)
				< (part.Size.Z + region.size.Y) * 0.5 - 0.05
			if overlapsX and overlapsZ then
				return true
			end
		end
		return false
	end

	local function makePart(name: string, size: number, color: Color3, transparency: number, reflectance: number): BasePart
		local part = makeVisualPart(name, size, color, transparency, reflectance, model)
		part.Size = Vector3.new(size + tileOverlap, 0.1, size + tileOverlap)
		return part
	end

	local function addMidScroll(part: BasePart): Texture?
		if visual.scrollTextureEnabled == false then
			return nil
		end
		local scroll = Instance.new("Texture")
		scroll.Name = "OceanMidScroll"
		scroll.Texture = "rbxasset://textures/water/wave_middle.png"
		scroll.Face = Enum.NormalId.Top
		scroll.Color3 = visual.detailColor or visual.surfaceColor
		scroll.StudsPerTileU = visual.scrollTileSize or 140
		scroll.StudsPerTileV = (visual.scrollTileSize or 140) * 0.72
		scroll.Transparency = visual.scrollTextureTransparency or 0.94
		scroll.Parent = part
		return scroll
	end

	local function buildCutoutRing(
		namePrefix: string,
		tileSize: number,
		y: number,
		color: Color3,
		transparency: number,
		reflectance: number,
		withScroll: boolean
	): { BasePart }
		local parts: { BasePart } = {}
		if not coverageGridAnchor or not coverageCutoutSize then
			return parts
		end
		local outerSize = tileSize + tileOverlap
		local holeX = math.clamp(coverageCutoutSize.X, 1, outerSize - 2)
		local holeZ = math.clamp(coverageCutoutSize.Y, 1, outerSize - 2)
		local sideX = (outerSize - holeX) * 0.5
		local sideZ = (outerSize - holeZ) * 0.5
		local rectangles = {
			{sizeX = sideX, sizeZ = outerSize, x = -(holeX + sideX) * 0.5, z = 0},
			{sizeX = sideX, sizeZ = outerSize, x = (holeX + sideX) * 0.5, z = 0},
			{sizeX = holeX, sizeZ = sideZ, x = 0, z = -(holeZ + sideZ) * 0.5},
			{sizeX = holeX, sizeZ = sideZ, x = 0, z = (holeZ + sideZ) * 0.5},
		}
		for index, rectangle in rectangles do
			local part = makeVisualPart(
				string.format("%s_%d", namePrefix, index),
				1,
				color,
				transparency,
				reflectance,
				model
			)
			part.Size = Vector3.new(rectangle.sizeX, 0.1, rectangle.sizeZ)
			part.CFrame = CFrame.new(
				coverageGridAnchor.X + rectangle.x,
				y,
				coverageGridAnchor.Y + rectangle.z
			)
			part.LocalTransparencyModifier = 1
			if withScroll then
				local scroll = addMidScroll(part)
				if scroll then
					table.insert(midCutoutScrolls, scroll)
				end
			end
			table.insert(parts, part)
		end
		return parts
	end

	for row = -midRadius, midRadius do
		for column = -midRadius, midRadius do
			local part = makePart(
				string.format("OceanMid_%d_%d", column, row),
				midTileSize,
				submergedColor,
				midTransparency,
				nearReflectance
			)
			if row == 0 and column == 0 then
				foamSurface = part
			end
			local scroll = addMidScroll(part)
			table.insert(tiles, {
				part = part,
				column = column,
				row = row,
				baseTransparency = midTransparency,
				scroll = scroll,
			})
		end
	end

	local horizonTiles: { Tile } = {}
	local horizonTransparency = math.clamp(visual.surfaceTransparency + 0.16, 0.28, 0.42)
	local horizonColor = nearRestColor:Lerp(visual.depthColor, 0.35)
	for row = -horizonRadius, horizonRadius do
		for column = -horizonRadius, horizonRadius do
			local part = makePart(
				string.format("OceanHorizon_%d_%d", column, row),
				horizonTileSize,
				horizonColor,
				horizonTransparency,
				nearReflectance * 0.7
			)
			table.insert(horizonTiles, {
				part = part,
				column = column,
				row = row,
				baseTransparency = horizonTransparency,
				scroll = nil,
			})
		end
	end
	if coverageGridAnchor and coverageCutoutSize then
		midCutoutParts = buildCutoutRing(
			"OceanMidCutout",
			midTileSize,
			patch.center.Y + coverageYOffset,
			submergedColor,
			midTransparency,
			nearReflectance,
			true
		)
		horizonCutoutParts = buildCutoutRing(
			"OceanHorizonCutout",
			horizonTileSize,
			patch.center.Y + coverageYOffset - 0.12,
			horizonColor,
			horizonTransparency,
			nearReflectance * 0.7,
			false
		)
		model:SetAttribute("OceanCoverageCutoutSizeX", coverageCutoutSize.X)
		model:SetAttribute("OceanCoverageCutoutSizeZ", coverageCutoutSize.Y)
		model:SetAttribute("OceanCoverageCutoutPartCount", #midCutoutParts + #horizonCutoutParts)
	end

	model.Parent = parent
	local self: Instance_ = {
		_model = model,
		_surfacePart = foamSurface :: BasePart,
		_tiles = tiles,
		_horizonTiles = horizonTiles,
		_midCenter = nil,
		_horizonCenter = nil,
		_minReflectance = nearReflectance,
		_maxReflectance = visual.fresnelMaxReflectance or (nearReflectance + 0.3),
		_midRadius = midRadius,
		_midTileSize = midTileSize,
		_horizonRadius = horizonRadius,
		_horizonTileSize = horizonTileSize,
		_coverageYOffset = coverageYOffset,
		_updateTick = 0,
		_midUpdateEvery = midUpdateEvery,
		_horizonUpdateEvery = horizonUpdateEvery,
		Update = nil :: any,
		GetTileCounts = nil :: any,
		Destroy = nil :: any,
	}
	local coverageGridAnchorWasActive: boolean? = nil
	local coverageExclusionsWereActive: boolean? = nil

	function self.Update(self: Instance_, t: number, focus: Vector3?)
		self._updateTick += 1
		local point = focus or patch.center
		local camera = Workspace.CurrentCamera
		local reflectance = self._minReflectance
		if camera then
			local cameraLook = camera.CFrame.LookVector
			local grazing = 1 - math.clamp(math.abs(cameraLook.Y), 0, 1)
			local fresnel = grazing * grazing
			reflectance = self._minReflectance + (self._maxReflectance - self._minReflectance) * fresnel
		end

		local anchorEnabled = coverageGridAnchorDefaultEnabled
		if coverageGridAnchorAttribute then
			local attributeValue = Workspace:GetAttribute(coverageGridAnchorAttribute)
			if typeof(attributeValue) == "boolean" then
				anchorEnabled = attributeValue
			end
		end
		local gridAnchor = if anchorEnabled then coverageGridAnchor else nil
		local anchorX = if gridAnchor then gridAnchor.X else 0
		local anchorZ = if gridAnchor then gridAnchor.Y else 0
		local gridAnchorActive = gridAnchor ~= nil
		if gridAnchorActive ~= coverageGridAnchorWasActive then
			coverageGridAnchorWasActive = gridAnchorActive
			model:SetAttribute("OceanCoverageGridAnchorActive", gridAnchorActive)
		end
		local exclusionsEnabled = coverageGridAnchorDefaultEnabled
		if coverageExclusionEnabledAttribute then
			local attributeValue = Workspace:GetAttribute(coverageExclusionEnabledAttribute)
			if typeof(attributeValue) == "boolean" then
				exclusionsEnabled = attributeValue
			end
		end
		if exclusionsEnabled ~= coverageExclusionsWereActive then
			coverageExclusionsWereActive = exclusionsEnabled
			model:SetAttribute("OceanCoverageExclusionsActive", exclusionsEnabled)
		end
		local midCenter = Vector3.new(
			snapToLattice(point.X, self._midTileSize, anchorX),
			patch.center.Y + self._coverageYOffset,
			snapToLattice(point.Z, self._midTileSize, anchorZ)
		)
		if self._midCenter ~= midCenter then
			self._midCenter = midCenter
			recycleAndPlace(self._tiles, midCenter, self._midTileSize, midCenter.Y)
		end

		local horizonCenter = Vector3.new(
			snapToLattice(point.X, self._horizonTileSize, anchorX),
			patch.center.Y + self._coverageYOffset - 0.12,
			snapToLattice(point.Z, self._horizonTileSize, anchorZ)
		)
		if self._horizonCenter ~= horizonCenter then
			self._horizonCenter = horizonCenter
			recycleAndPlace(self._horizonTiles, horizonCenter, self._horizonTileSize, horizonCenter.Y)
		end

		-- Apply ownership after recycling so a snap cannot expose the newly
		-- centered full tile for one frame before its replacement ring is active.
		if (coverageGridAnchor and coverageCutoutSize) or #coverageExclusionRegions > 0 then
			for _, tile in self._tiles do
				local ownsCutout = gridAnchorActive
					and math.abs(tile.part.Position.X - coverageGridAnchor.X) < 0.1
					and math.abs(tile.part.Position.Z - coverageGridAnchor.Y) < 0.1
				tile.part.LocalTransparencyModifier = if ownsCutout
					or overlapsCoverageExclusion(tile.part, exclusionsEnabled) then 1 else 0
			end
			for _, tile in self._horizonTiles do
				local ownsCutout = gridAnchorActive
					and math.abs(tile.part.Position.X - coverageGridAnchor.X) < 0.1
					and math.abs(tile.part.Position.Z - coverageGridAnchor.Y) < 0.1
				tile.part.LocalTransparencyModifier = if ownsCutout
					or overlapsCoverageExclusion(tile.part, exclusionsEnabled) then 1 else 0
			end
			for _, part in midCutoutParts do
				part.LocalTransparencyModifier = if gridAnchorActive
					and not overlapsCoverageExclusion(part, exclusionsEnabled) then 0 else 1
			end
			for _, part in horizonCutoutParts do
				part.LocalTransparencyModifier = if gridAnchorActive
					and not overlapsCoverageExclusion(part, exclusionsEnabled) then 0 else 1
			end
			model:SetAttribute("OceanCoverageCutoutActive", gridAnchorActive or exclusionsEnabled)
		end

		if self._updateTick % self._midUpdateEvery == 0 then
			local scrollU = (visual.scrollSpeedU or 2.4) * t
			local scrollV = (visual.scrollSpeedV or 1.1) * t
			for _, tile in self._tiles do
				tile.part.Reflectance = reflectance
				local distance = (Vector3.new(tile.part.Position.X, 0, tile.part.Position.Z)
					- Vector3.new(point.X, 0, point.Z)).Magnitude
				local fade = math.clamp((distance - (settings.nearFadeStart or 180))
					/ math.max(self._midTileSize * (self._midRadius + 0.65), 1), 0, 1)
				tile.part.Transparency = tile.baseTransparency + (1 - tile.baseTransparency) * (1 - fade) * 0.45
				if tile.scroll then
					tile.scroll.OffsetStudsU = scrollU
					tile.scroll.OffsetStudsV = scrollV
				end
			end
			if coverageGridAnchor then
				local distance = (coverageGridAnchor - Vector2.new(point.X, point.Z)).Magnitude
				local fade = math.clamp((distance - (settings.nearFadeStart or 180))
					/ math.max(self._midTileSize * (self._midRadius + 0.65), 1), 0, 1)
				local transparency = midTransparency + (1 - midTransparency) * (1 - fade) * 0.45
				for _, part in midCutoutParts do
					part.Reflectance = reflectance
					part.Transparency = transparency
				end
				for _, scroll in midCutoutScrolls do
					scroll.OffsetStudsU = scrollU
					scroll.OffsetStudsV = scrollV
				end
			end
		end
		if self._updateTick % self._horizonUpdateEvery == 0 then
			for _, tile in self._horizonTiles do
				tile.part.Reflectance = reflectance * 0.7
				local distance = (Vector3.new(tile.part.Position.X, 0, tile.part.Position.Z)
					- Vector3.new(point.X, 0, point.Z)).Magnitude
				local fade = math.clamp((distance - self._midTileSize * (self._midRadius + 0.25))
					/ math.max(self._horizonTileSize * math.max(1, self._horizonRadius - 0.5), 1), 0, 1)
				tile.part.Transparency = tile.baseTransparency + (1 - tile.baseTransparency) * (1 - fade) * 0.3
			end
			if coverageGridAnchor then
				local distance = (coverageGridAnchor - Vector2.new(point.X, point.Z)).Magnitude
				local fade = math.clamp((distance - self._midTileSize * (self._midRadius + 0.25))
					/ math.max(self._horizonTileSize * math.max(1, self._horizonRadius - 0.5), 1), 0, 1)
				local transparency = horizonTransparency
					+ (1 - horizonTransparency) * (1 - fade) * 0.3
				for _, part in horizonCutoutParts do
					part.Reflectance = reflectance * 0.7
					part.Transparency = transparency
				end
			end
		end
	end

	function self.GetTileCounts(self: Instance_): (number, number)
		return #self._tiles, #self._horizonTiles
	end

	function self.Destroy(self: Instance_)
		self._model:Destroy()
	end

	return self
end

return OceanDistantVfx
