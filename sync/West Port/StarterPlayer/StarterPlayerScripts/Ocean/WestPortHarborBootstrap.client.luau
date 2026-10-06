--!strict
--[[
	WestPortHarborBootstrap

	Client-only production ocean bootstrap. It resolves one authored
	OceanRegions entry, builds a bounded pool of static near patches from the
	High Quality marker/grid references, and uses the bounded OceanDistantVfx
	pool for mid/horizon coverage. Near patches never recenter or merge.
	Gameplay continues to query OceanRegions/OceanField on the server and never
	reads these visual instances.

	The legacy per-vertex EditableMesh renderer is archived. This bootstrap
	uses imported skinned tiles and static fallback coverage only.
]]

local Workspace = game:GetService("Workspace")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local OceanField = require(ReplicatedStorage.Modules.Ocean.OceanField)
local OceanRegions = require(ReplicatedStorage.Modules.Ocean.OceanRegions)
local WaterProfiles = require(ReplicatedStorage.Modules.Ocean.WaterProfiles)
local OceanQuality = require(ReplicatedStorage.Modules.Ocean.OceanQuality)
local Clock = require(ReplicatedStorage.Modules.Ocean.Clock)
local OceanMeshBones = require(script.Parent.OceanMeshBones)
local OceanDistantVfx = require(script.Parent.OceanDistantVfx)
local OceanFoam = require(script.Parent.OceanFoam)
local OceanRenderMetrics = require(script.Parent.OceanRenderMetrics)
local OceanRendererConfig = require(ReplicatedStorage.Modules.Ocean.OceanRendererConfig)
local OceanTextureFlipbook = require(script.Parent.OceanTextureFlipbook)
local OceanTextureFrames = require(ReplicatedStorage.Modules.Ocean.OceanTextureFrames)

local CONTAINER_NAMES = {
	WestPort_Greybox = true,
	WestPort_WaveA = true,
}
local CONFIG_NAME = "HarborWaterPatch"
local DEBUG_OCEAN_COVERAGE = false
-- Imported MeshParts do not use the old EditableMesh topology budget. Their
-- workload is controlled by the shared Bone-transform scheduler.

type NearPatchEntry = {
	id: string,
	mesh: any,
	foam: any,
	center: Vector3,
	footprint: Vector2,
	resolution: Vector2,
	profileName: string,
	visibleRange: number,
	visible: boolean,
}

local activeDistantVfx: any = nil
local activeShoreFoam: any = nil
local activeNearPatches: { NearPatchEntry } = {}
local activeStaticGridCells: { BasePart } = {}
local activeMarkerGrid = false
local activeRenderConnection: RBXScriptConnection? = nil
local activeContainerConnection: RBXScriptConnection? = nil
local activeDebugFolder: Folder? = nil
local activeTextures: any = nil
local textureFlagConnection: RBXScriptConnection? = nil

local function buildDebugOutline(center: Vector3, size: Vector2, parent: Instance)
	if not DEBUG_OCEAN_COVERAGE then
		return
	end
	local folder = Instance.new("Folder")
	folder.Name = "OceanCoverageDebug"
	folder.Parent = parent
	local function edge(name: string, edgeSize: Vector3, position: Vector3)
		local part = Instance.new("Part")
		part.Name = name
		part.Size = edgeSize
		part.Position = position
		part.Anchored = true
		part.CanCollide = false
		part.CanQuery = false
		part.CanTouch = false
		part.CastShadow = false
		part.Material = Enum.Material.Neon
		part.Color = Color3.fromRGB(255, 180, 50)
		part.Transparency = 0.35
		part.Parent = folder
	end
	local y = center.Y + 0.35
	edge("North", Vector3.new(size.X, 0.12, 1), Vector3.new(center.X, y, center.Z - size.Y / 2))
	edge("South", Vector3.new(size.X, 0.12, 1), Vector3.new(center.X, y, center.Z + size.Y / 2))
	edge("West", Vector3.new(1, 0.12, size.Y), Vector3.new(center.X - size.X / 2, y, center.Z))
	edge("East", Vector3.new(1, 0.12, size.Y), Vector3.new(center.X + size.X / 2, y, center.Z))
	activeDebugFolder = folder
end

local function numberAttribute(instance: Instance, name: string, fallback: number): number
	local value = instance:GetAttribute(name)
	return if typeof(value) == "number" then value else fallback
end

local function stringAttribute(instance: Instance, name: string, fallback: string): string
	local value = instance:GetAttribute(name)
	return if typeof(value) == "string" then value else fallback
end

local function applyHarborColorPreset(profile: any): (any, string)
	local tuning = OceanRendererConfig.ColorTuning
	if tuning.Enabled ~= true or profile.name ~= "Harbor" then
		return profile, "Profile"
	end
	local requested = Workspace:GetAttribute(tuning.WorkspaceAttribute)
	local presetName = if typeof(requested) == "string" and tuning.Presets[requested]
		then requested
		else tuning.DefaultPreset
	local preset = tuning.Presets[presetName]
	if not preset then
		warn("WestPortHarborBootstrap: color preset configuration is invalid; using the authored Harbor visual.")
		return profile, "Profile"
	end
	local tuned = table.clone(profile)
	local visual = table.clone(profile.visual)
	for key, value in preset do
		visual[key] = value
	end
	tuned.visual = visual
	tuned.name = profile.name .. "_Color_" .. presetName
	return tuned, presetName
end

local function playerRootPosition(): Vector3?
	local character = Players.LocalPlayer.Character
	local root = if character then character:FindFirstChild("HumanoidRootPart") else nil
	return if root and root:IsA("BasePart") then root.Position else nil
end

local function destroyActive()
	if textureFlagConnection then textureFlagConnection:Disconnect(); textureFlagConnection = nil end
	if activeTextures then activeTextures:Destroy(); activeTextures = nil end
	OceanMeshBones.SetTextureController(nil)
	OceanRenderMetrics.SetTextureController(nil)
	if activeRenderConnection then
		activeRenderConnection:Disconnect()
		activeRenderConnection = nil
	end
	if activeContainerConnection then
		activeContainerConnection:Disconnect()
		activeContainerConnection = nil
	end
	if activeDebugFolder then
		activeDebugFolder:Destroy()
		activeDebugFolder = nil
	end
	if activeShoreFoam then
		activeShoreFoam:Destroy()
		activeShoreFoam = nil
	end
	for _, entry in activeNearPatches do
		entry.foam:Destroy()
		entry.mesh:Destroy()
	end
	table.clear(activeNearPatches)
	for _, cell in activeStaticGridCells do
		cell:Destroy()
	end
	table.clear(activeStaticGridCells)
	if activeDistantVfx then
		activeDistantVfx:Destroy()
		activeDistantVfx = nil
	end
	OceanMeshBones.SetMetrics(nil)
end

local function buildStaticGridCell(marker: BasePart, region: any, profile: any, quality: any, fallbackReason: string?): BasePart
	local footprint = Vector2.new(math.max(marker.Size.X, 64), math.max(marker.Size.Z, 64))
	local visual = OceanQuality.ApplyVisualBudget(table.clone(profile.visual), quality)
	local cell = Instance.new("Part")
	cell.Name = "OceanStaticFallback_" .. marker.Name
	cell:SetAttribute("OceanFallback", true)
	cell:SetAttribute("OceanFallbackReason", fallbackReason or "Static coverage selected")
	cell:SetAttribute("OceanFallbackBackend", "Static")
	cell.Size = Vector3.new(footprint.X, 0.2, footprint.Y)
	cell.CFrame = CFrame.new(marker.Position.X, region.waterLevel + 0.05, marker.Position.Z) * marker.CFrame.Rotation
	cell.Material = Enum.Material.Glass
	cell.Color = visual.baseColor:Lerp(visual.surfaceColor, 0.55)
	cell.Transparency = math.clamp(visual.surfaceTransparency + 0.04, 0, 0.8)
	cell.Reflectance = visual.fresnelMinReflectance or visual.surfaceReflectance or 0.1
	cell.Anchored = true
	cell.CanCollide = false
	cell.CanQuery = false
	cell.CanTouch = false
	cell.CastShadow = false
	cell.Parent = Workspace
	table.insert(activeStaticGridCells, cell)
	return cell
end

local function waitForChildBounded(parent: Instance?, name: string): Instance?
	return if parent then parent:WaitForChild(name, 15) else nil
end

local function findQualityMarkers(center: Vector3, qualityName: string, allowSafetyPatch: boolean?): ({ BasePart }, boolean)
	local requestOk, requestErr = pcall(function()
		Players.LocalPlayer:RequestStreamAroundAsync(center, 10)
	end)
	if not requestOk then
		warn(string.format("WestPortHarborBootstrap: RequestStreamAroundAsync failed: %s", tostring(requestErr)))
	end

	local markerFolder: Instance? = nil
	local publishedGrid = Workspace:FindFirstChild("OceanGridReferences")
	if publishedGrid then
		local harborGrid = publishedGrid:FindFirstChild("WestPortHarbor")
		markerFolder = harborGrid and harborGrid:FindFirstChild(qualityName .. " Quality")
	end
	if not markerFolder then
		local terrain = if allowSafetyPatch == false
			then Workspace:FindFirstChild("TerrainPart")
			else Workspace:WaitForChild("TerrainPart", 15)
		local water = if allowSafetyPatch == false
			then terrain and terrain:FindFirstChild("Water")
			else waitForChildBounded(terrain, "Water")
		markerFolder = if allowSafetyPatch == false
			then water and water:FindFirstChild(qualityName .. " Quality")
			else waitForChildBounded(water, qualityName .. " Quality")
	end
	local markers: { BasePart } = {}
	if markerFolder then
		for _, child in markerFolder:GetChildren() do
			if child:IsA("BasePart") then
				table.insert(markers, child)
			end
		end
	end
	table.sort(markers, function(a, b)
		local aOrder = a:GetAttribute("MarkerOrder")
		local bOrder = b:GetAttribute("MarkerOrder")
		if typeof(aOrder) == "number" and typeof(bOrder) == "number" and aOrder ~= bOrder then
			return aOrder < bOrder
		end
		if a.Position.X ~= b.Position.X then
			return a.Position.X < b.Position.X
		end
		return a.Position.Z < b.Position.Z
	end)

	if #markers > 0 then
		return markers, false
	end
	if allowSafetyPatch == false then
		return {}, false
	end
	warn(string.format("WestPortHarborBootstrap: no BasePart markers found under Workspace.TerrainPart.Water['%s Quality']; using a center safety patch until authored markers stream in.", qualityName))
	local fallback = Instance.new("Part")
	fallback.Name = "HighQualityFallback"
	fallback.Position = center
	return { fallback }, true
end

local function hideMarkerGeometry(markers: { BasePart })
	for _, marker in markers do
		-- The authored Parts are reference cells, not a second water renderer.
		-- LocalTransparencyModifier keeps this client-only and leaves the
		-- blockout available in Edit mode for continued authoring.
		marker.LocalTransparencyModifier = 1
		marker.CanCollide = false
		marker.CanQuery = false
		marker.CanTouch = false
		marker.CastShadow = false
	end
end

local function hideStreamedSourceMarkers(qualityName: string)
	local terrainPart = Workspace:FindFirstChild("TerrainPart")
	local water = terrainPart and terrainPart:FindFirstChild("Water")
	local sourceFolder = water and water:FindFirstChild(qualityName .. " Quality")
	if not sourceFolder then
		return
	end
	for _, child in sourceFolder:GetChildren() do
		if child:IsA("BasePart") then
			hideMarkerGeometry({ child })
		end
	end
end

local function hideSourceMarker(instance: Instance)
	if not activeMarkerGrid or not instance:IsA("BasePart") then return end
	local terrain = Workspace:FindFirstChild("TerrainPart")
	local water = terrain and terrain:FindFirstChild("Water")
	if not water or not instance:IsDescendantOf(water) then return end
	local ancestor = instance.Parent
	while ancestor and ancestor.Parent ~= water do ancestor = ancestor.Parent end
	if ancestor and (ancestor.Name == "High Quality" or ancestor.Name == "Medium Quality" or ancestor.Name == "Low Quality") then
		hideMarkerGeometry({ instance })
	end
end

-- Source geometry can stream in after the persistent marker references.
Workspace.DescendantAdded:Connect(hideSourceMarker)

local function buildNearPatch(
	marker: BasePart,
	markerIndex: number,
	region: any,
	profile: any,
	quality: any,
	useMarkerGrid: boolean,
	backend: string?,
	prototypeOptions: any?
): NearPatchEntry?
	local authored: any = OceanRegions.GetHighQualityPatch(region.name, markerIndex)
	if not authored and useMarkerGrid then
		authored = {
			id = string.format("%s_Grid_%02d", region.name, markerIndex),
			markerName = marker.Name,
			markerOrder = markerIndex,
			footprint = Vector2.new(math.max(marker.Size.X, 64), math.max(marker.Size.Z, 64)),
			profileName = region.profileName,
			visibleRange = quality.nearVisibleRange,
			surfaceOffset = 0.05,
		}
	end
	if not authored then
		warn(string.format("WestPortHarborBootstrap: marker %d has no authored HighQualityPatches entry; skipping it.", markerIndex))
		return nil
	end

	local patchId = if useMarkerGrid
		then stringAttribute(marker, "PatchId", string.format("%s_Grid_%02d", quality.name, markerIndex))
		else stringAttribute(marker, "PatchId", authored.id)
	local authoredProfileName = stringAttribute(marker, "ProfileName", authored.profileName)
	if authoredProfileName ~= region.profileName then
		warn(string.format(
			"WestPortHarborBootstrap: patch %q profile %q disagrees with region profile %q; skipping it.",
			patchId,
			authoredProfileName,
			region.profileName
		))
		return nil
	end
	local profileName = region.profileName
	local patchProfile = profile
	local strictDepth = if prototypeOptions then prototypeOptions.StrictSingleMeshDepth else nil
	local strictDepthEnabled = strictDepth ~= nil and strictDepth.Enabled == true

	local tierFootprint = OceanRendererConfig.Imported.TierAssetSizes[quality.name]
	local markerGridFootprint = if useMarkerGrid and backend == "ImportedSkinnedMesh" and tierFootprint
		then Vector2.new(tierFootprint, tierFootprint)
		else Vector2.new(math.max(marker.Size.X, 64), math.max(marker.Size.Z, 64))
	local authoredFootprint = Vector2.new(
		numberAttribute(marker, "FootprintX", if useMarkerGrid then markerGridFootprint.X else authored.footprint.X),
		numberAttribute(marker, "FootprintZ", if useMarkerGrid then markerGridFootprint.Y else authored.footprint.Y)
	)
	-- Marker-grid assets are already authored at their real tier footprint.
	-- Applying nearMeshScale again doubled the intended High 300-stud tile.
	local meshScale = if useMarkerGrid and backend == "ImportedSkinnedMesh"
		then 1
		else math.max(0.1, quality.nearMeshScale or 1)
	local footprint = authoredFootprint * meshScale
	local resolution = Vector2.new(
		numberAttribute(marker, "ResolutionX", quality.nearResolution.X),
		numberAttribute(marker, "ResolutionZ", quality.nearResolution.Y)
	)
	local visibleRange = if useMarkerGrid
		then quality.nearVisibleRange
		else numberAttribute(marker, "VisibleRange", math.min(authored.visibleRange, quality.nearVisibleRange))
	local surfaceOffset = numberAttribute(marker, "SurfaceOffset", authored.surfaceOffset)
	local center = Vector3.new(marker.Position.X, region.waterLevel + surfaceOffset, marker.Position.Z)

	local visual = OceanQuality.ApplyVisualBudget(table.clone(patchProfile.visual), quality)
	if prototypeOptions and prototypeOptions.EdgeFadeFraction then
		visual.edgeFadeFraction = prototypeOptions.EdgeFadeFraction
	end
	-- Motion readability is selected at runtime by OceanMeshBones only after the
	-- V8 texture preload is ready, so disabled mode retains the baseline mesh.
	visual.shoreFoamEnabled = false
	if useMarkerGrid then
		-- The blockout Parts are grid cells, so each cell only needs a short
		-- shared-edge blend. Keeping the old 720-stud ring here would recreate
		-- the overlap that the grid is intended to remove.
		visual.transitionWidth = math.min(
			visual.transitionWidth or 180,
			math.max(24, math.min(footprint.X, footprint.Y) * 0.45)
		)
	end
	local visualProfile = table.clone(patchProfile)
	visualProfile.name = patchProfile.name .. "_NearDetail_" .. patchId
	visualProfile.visual = visual
	-- Use the exact authored waves. A per-marker direction rotation would make
	-- the visual result disagree with the shared profile used by boats/swimming.
	local preparedProfile = OceanField.PrepareProfile(visualProfile)
	local instanceName = if backend == "ImportedSkinnedMesh"
		then string.format("OceanImported%sCell_%02d", quality.name, markerIndex)
		else nil
	local overlayOptions = if prototypeOptions then prototypeOptions.SkinnedFlipbookOverlay else nil
	local overlayTileName = if overlayOptions then overlayOptions.PrototypeTileName or "" else ""
	local skinnedFlipbookOverlay = if overlayOptions and overlayOptions.Enabled
		and quality.name == (overlayOptions.Tier or "Medium")
		and (overlayTileName == "" or instanceName == overlayTileName)
		then {
			heightOffset = overlayOptions.HeightOffset,
			transparency = overlayOptions.Transparency,
		}
		else nil

	local mesh = OceanMeshBones.Build({
		center = center,
		cframe = CFrame.new(center) * marker.CFrame.Rotation,
		size = footprint,
		resolution = resolution,
		kind = "NearDetail",
		textureTier = quality.name,
		updateEveryNTicks = quality.nearUpdateEveryNTicks,
		backend = backend,
		instanceName = instanceName,
		assetTemplateName = if backend == "ImportedSkinnedMesh"
			then if strictDepthEnabled
				then strictDepth.TierAssetNames[quality.name]
				else OceanRendererConfig.Imported.TierAssetNames[quality.name]
			else nil,
		assetFolderName = if backend == "ImportedSkinnedMesh"
			then OceanRendererConfig.Imported.TierAssetFolders[quality.name]
			else nil,
		assetSourceWidth = if backend == "ImportedSkinnedMesh"
			then OceanRendererConfig.Imported.TierAssetSizes[quality.name]
			else nil,
		assetSourceDepth = if backend == "ImportedSkinnedMesh"
			then OceanRendererConfig.Imported.TierAssetSizes[quality.name]
			else nil,
		assetExpectedRevision = if strictDepthEnabled
			then strictDepth.ExpectedRevision
			else nil,
		assetManifestSchemaVersion = if strictDepthEnabled then 2 else nil,
		strictSingleMeshDepth = strictDepthEnabled,
		-- Authored grid tiles meet directly; per-cell transition panels caused
		-- a visible color shift at every shared edge.
		transitionEnabled = not useMarkerGrid,
		motionReadability = if prototypeOptions and prototypeOptions.Motion
			and prototypeOptions.Motion.Enabled
			then {
				amplitudeScale = prototypeOptions.Motion.AmplitudeScale,
				shortWaveScale = prototypeOptions.Motion.ShortWaveScale,
				rippleNormalStrength = prototypeOptions.Motion.RippleNormalStrength,
				grazingTransparency = prototypeOptions.Motion.GrazingTransparency,
				irregularityStrength = prototypeOptions.Motion.IrregularityStrength,
			}
			else nil,
		skinnedFlipbookOverlay = skinnedFlipbookOverlay,
		-- The overlay trial intentionally replaces both rigid receivers on Medium,
		-- keeping the experiment to exactly two synchronized skinned layers instead
		-- of stacking three or four transparent meshes.
		shallowCaustic = if not strictDepthEnabled and not skinnedFlipbookOverlay
			and prototypeOptions and prototypeOptions.ShallowCaustics
			and prototypeOptions.ShallowCaustics.Enabled
			then {
				depth = prototypeOptions.ShallowCaustics.Depth,
				transparency = prototypeOptions.ShallowCaustics.Transparency,
				grazingTransparency = prototypeOptions.ShallowCaustics.GrazingTransparency,
				grazingFadeStart = prototypeOptions.ShallowCaustics.GrazingFadeStart,
				grazingFadeEnd = prototypeOptions.ShallowCaustics.GrazingFadeEnd,
				frameOffset = prototypeOptions.ShallowCaustics.FrameOffset,
				colorBodyEnabled = prototypeOptions.ShallowCaustics.ColorBodyEnabled,
				colorBodyDepthOffset = prototypeOptions.ShallowCaustics.ColorBodyDepthOffset,
				colorBodyTransparency = prototypeOptions.ShallowCaustics.ColorBodyTransparency,
				colorBodyGrazingTransparency = prototypeOptions.ShallowCaustics.ColorBodyGrazingTransparency,
			}
			else nil,
	}, preparedProfile, Workspace)
	mesh._model:SetAttribute("OceanMeshScale", meshScale)
	mesh._model:SetAttribute("OceanAuthoredFootprintX", authoredFootprint.X)
	mesh._model:SetAttribute("OceanAuthoredFootprintZ", authoredFootprint.Y)
	local foam = OceanFoam.Attach(mesh._meshPart, preparedProfile, nil, {
		maxCrestBlobs = quality.foamMaxCrestBlobs,
		maxShoreSegments = 0,
		maxSprayEmitters = quality.foamMaxSprayEmitters,
	})
	local rootPosition = playerRootPosition()
	local startsVisible = false
	if rootPosition then
		local dx = center.X - rootPosition.X
		local dz = center.Z - rootPosition.Z
		startsVisible = math.sqrt(dx * dx + dz * dz) <= visibleRange
	end
	mesh:SetVisible(startsVisible)
	foam:SetVisible(startsVisible)

	return {
		id = patchId,
		mesh = mesh,
		foam = foam,
		center = center,
		footprint = footprint,
		resolution = resolution,
		profileName = profileName,
		visibleRange = visibleRange,
		visible = startsVisible,
	}
end

local function nearestNearPatch(rootPosition: Vector3): NearPatchEntry?
	local nearestEntry: NearPatchEntry? = nil
	local nearestDistance = math.huge
	for _, entry in activeNearPatches do
		local dx = entry.center.X - rootPosition.X
		local dz = entry.center.Z - rootPosition.Z
		local distance = math.sqrt(dx * dx + dz * dz)
		if distance <= entry.visibleRange and distance < nearestDistance then
			nearestDistance = distance
			nearestEntry = entry
		end
	end
	return nearestEntry
end

local function nearPatchInRange(entry: NearPatchEntry, rootPosition: Vector3): boolean
	local dx = entry.center.X - rootPosition.X
	local dz = entry.center.Z - rootPosition.Z
	return math.sqrt(dx * dx + dz * dz) <= entry.visibleRange
end

local function updatePriority(entry: NearPatchEntry, camera: Camera?): number
	if not camera then
		return math.huge
	end
	local point, onScreen = camera:WorldToViewportPoint(entry.center)
	local offset = entry.center - camera.CFrame.Position
	local distance = offset.Magnitude
	-- The tile footprint lets an edge remain eligible shortly after its center
	-- leaves the viewport. Behind-camera water ranks after all visible water.
	local radius = math.max(entry.footprint.X, entry.footprint.Y) * 0.5
	local facing = if distance > 0 then camera.CFrame.LookVector:Dot(offset / distance) else 1
	if (onScreen and point.Z > 0) or (facing > 0.1 and distance <= radius * 1.5) then
		return distance
	end
	return 1000000 + distance
end

local function bootstrap(container: Instance)
	local config = container:WaitForChild(CONFIG_NAME, 30) :: Configuration?
	if not config then
		warn("WestPortHarborBootstrap: no HarborWaterPatch appeared under the WestPort container.")
		return
	end

	local regionName = stringAttribute(config, "RegionName", "WestPortHarbor")
	local region = OceanRegions.Regions[regionName]
	if not region then
		warn(string.format("WestPortHarborBootstrap: unknown authored region %q.", regionName))
		return
	end
	local center = Vector3.new(
		numberAttribute(config, "CenterX", region.center.X),
		numberAttribute(config, "WaterLevel", region.waterLevel),
		numberAttribute(config, "CenterZ", region.center.Z)
	)
	local size = Vector2.new(
		numberAttribute(config, "SizeX", region.size.X),
		numberAttribute(config, "SizeZ", region.size.Y)
	)
	local configuredProfileName = stringAttribute(config, "ProfileName", region.profileName)
	if configuredProfileName ~= region.profileName then
		warn(string.format(
			"WestPortHarborBootstrap: config profile %q disagrees with region profile %q; using the region profile.",
			configuredProfileName,
			region.profileName
		))
	end
	local profileName = region.profileName
	local profile = WaterProfiles.GetProfileForRegion(regionName)
	if not profile then
		warn(string.format("WestPortHarborBootstrap: unknown water profile %q.", profileName))
		return
	end
	local colorPreset: string
	profile, colorPreset = applyHarborColorPreset(profile)
	local qualityName = stringAttribute(config, "QualityTier", "High")
	local quality = OceanQuality.Get(qualityName)
	activeMarkerGrid = config:GetAttribute("UseMarkerGrid") == true
	if quality.name ~= qualityName then
		warn(string.format("WestPortHarborBootstrap: invalid quality tier %q; using %s.", qualityName, quality.name))
	end
	local validationStatus = stringAttribute(config, "QualityValidationStatus", "PendingEvidence")
	if validationStatus ~= "Validated" then
		warn(string.format(
			"WestPortHarborBootstrap: quality tier %s is provisional (%s); release requires validation evidence for High/Medium/Low.",
			quality.name,
			validationStatus
		))
	end
	if config:GetAttribute("UseWorldCoverage") == false then
		warn("WestPortHarborBootstrap: UseWorldCoverage=false is deprecated; fixed pooled coverage remains enabled.")
	end

	destroyActive()
	print(string.format("WestPortHarborBootstrap: water color preset %s.", colorPreset))
	OceanMeshBones.SetMetrics(OceanRenderMetrics)
	activeTextures = OceanTextureFlipbook.new(OceanRendererConfig.TextureFlipbook, OceanTextureFrames)
	OceanMeshBones.SetTextureController(activeTextures)
	OceanRenderMetrics.SetTextureController(activeTextures)
	local function refreshTextureFlag()
		local flag = Workspace:GetAttribute("OceanTextureFlipbookEnabled")
		activeTextures:SetEnabled(if typeof(flag) == "boolean" then flag else OceanRendererConfig.TextureFlipbook.Enabled)
	end
	refreshTextureFlag()
	textureFlagConnection = Workspace:GetAttributeChangedSignal("OceanTextureFlipbookEnabled"):Connect(refreshTextureFlag)
	buildDebugOutline(center, size, Workspace)

	local visual = OceanQuality.ApplyVisualBudget(table.clone(profile.visual), quality)
	local distantProfile = table.clone(profile)
	distantProfile.name = profile.name .. "_Distant_" .. quality.name
	distantProfile.visual = visual
	local preparedDistant = OceanField.PrepareProfile(distantProfile)
	local coveragePatch = { center = center, size = size }
	local textureSettings = OceanRendererConfig.TextureFlipbook
	local strictDepthSettings = textureSettings.StrictSingleMeshDepth
	local overlaySettings = textureSettings.SkinnedFlipbookOverlay
	local preserveBaselineCoverage = overlaySettings ~= nil
		and overlaySettings.Enabled == true
		and overlaySettings.PreserveBaselineLayers == true
	local prototypeCoverageSize = OceanRendererConfig.Imported.TierAssetSizes[textureSettings.PrototypeTier]
	local coverageCutoutPadding = math.max(0, textureSettings.PrototypeCoverageCutoutPadding or 32)
	-- Replacement-style trials can still request transparent-coverage cutouts.
	-- The additive overlay path deliberately leaves this list empty so the
	-- complete disabled-state coverage remains unchanged.
	local coverageExclusionRegions = {}
	if not preserveBaselineCoverage and activeMarkerGrid and (textureSettings.Tiers.Medium or "Off") ~= "Off" then
		local mediumMarkers = findQualityMarkers(center, "Medium", false)
		local minimumMediumFootprint = OceanRendererConfig.Imported.TierAssetSizes.Medium or 64
		for _, marker in mediumMarkers do
			table.insert(coverageExclusionRegions, {
				center = Vector2.new(marker.Position.X, marker.Position.Z),
				size = Vector2.new(
					math.max(marker.Size.X, minimumMediumFootprint) + coverageCutoutPadding * 2,
					math.max(marker.Size.Z, minimumMediumFootprint) + coverageCutoutPadding * 2
				),
			})
		end
	end
	activeDistantVfx = OceanDistantVfx.Build(coveragePatch, preparedDistant, Workspace, {
		midRadius = quality.midRadius,
		midTileSize = quality.midTileSize,
		horizonRadius = math.min(
			quality.horizonRadius,
			math.max(1, math.ceil(region.visualHorizonExtent / quality.horizonTileSize))
		),
		horizonTileSize = quality.horizonTileSize,
		coverageYOffset = -7.55,
		nearFadeStart = quality.nearVisibleRange * 0.7,
		tileOverlap = 12,
		midUpdateEvery = quality.midUpdateEveryNTicks,
		horizonUpdateEvery = quality.horizonUpdateEveryNTicks,
		-- The additive overlay preserves the disabled presentation's pooled
		-- coverage exactly. The older cutout path remains available for trials
		-- which intentionally replace the baseline instead.
		coverageGridAnchor = if preserveBaselineCoverage then nil else textureSettings.PrototypeSourcePosition,
		coverageCutoutSize = if preserveBaselineCoverage then nil else Vector2.new(
			prototypeCoverageSize + coverageCutoutPadding * 2,
			prototypeCoverageSize + coverageCutoutPadding * 2
		),
		coverageGridAnchorEnabledAttribute = if preserveBaselineCoverage then nil else "OceanTextureFlipbookEnabled",
		coverageGridAnchorDefaultEnabled = textureSettings.Enabled,
		coverageExclusionRegions = coverageExclusionRegions,
		coverageExclusionEnabledAttribute = if preserveBaselineCoverage then nil else "OceanTextureFlipbookEnabled",
	})
	activeShoreFoam = OceanFoam.Attach(activeDistantVfx._surfacePart, preparedDistant, {
		center = center,
		size = size,
	}, {
		maxCrestBlobs = 0,
		maxShoreSegments = quality.foamMaxShoreSegments,
	})

	if activeMarkerGrid then
		local terrain = Workspace:FindFirstChild("TerrainPart")
		local water = terrain and terrain:FindFirstChild("Water")
		if water then
			for _, descendant in water:GetDescendants() do hideSourceMarker(descendant) end
		end
	end
	local tierNames = if activeMarkerGrid then { "High", "Medium", "Low" } else { quality.name }
	for _, tierName in tierNames do
		local tierQuality = OceanQuality.Get(tierName)
		local markers, usedFallback = findQualityMarkers(center, tierQuality.name, not activeMarkerGrid)
		if #markers == 0 then
			continue
		end
		if activeMarkerGrid then
			hideMarkerGeometry(markers)
			hideStreamedSourceMarkers(tierQuality.name)
		end
		local importedCount, importedFallbacks = 0, 0
		for markerIndex, marker in markers do
			local isDepthPrototype = activeMarkerGrid
				and tierQuality.name == "Medium"
				and marker.Name == textureSettings.PrototypeSourceMarkerName
				and (Vector2.new(marker.Position.X, marker.Position.Z) - textureSettings.PrototypeSourcePosition).Magnitude < 0.1
			local renderQuality = if isDepthPrototype then OceanQuality.Get(textureSettings.PrototypeTier) else tierQuality
			local prototypeOptions = if isDepthPrototype then {
				EdgeFadeFraction = textureSettings.PrototypeEdgeFadeFraction,
				Motion = textureSettings.PrototypeMotion,
				SkinnedFlipbookOverlay = textureSettings.SkinnedFlipbookOverlay,
				ShallowCaustics = if textureSettings.ShallowCaustics.Enabled
					then textureSettings.ShallowCaustics else nil,
				StrictSingleMeshDepth = if strictDepthSettings and strictDepthSettings.Enabled
					then strictDepthSettings else nil,
			} elseif tierQuality.name == "Medium" and textureSettings.Tiers.Medium == "Animated" then {
				SkinnedFlipbookOverlay = textureSettings.SkinnedFlipbookOverlay,
				-- Every authored Medium cell gets the same rigid shared-frame depth
				-- echo and lower static color body. Neither adds bones or a clock.
				ShallowCaustics = if textureSettings.ShallowCaustics.Enabled
					then textureSettings.ShallowCaustics else nil,
				StrictSingleMeshDepth = if strictDepthSettings and strictDepthSettings.Enabled
					then strictDepthSettings else nil,
			} else nil
			local success, entry = pcall(buildNearPatch, marker, markerIndex, region, profile, renderQuality, activeMarkerGrid,
				"ImportedSkinnedMesh", prototypeOptions)
			if not success then
				warn(string.format("Ocean %s cell %d failed: %s; static fallback", renderQuality.name, markerIndex, tostring(entry)))
				buildStaticGridCell(marker, region, profile, tierQuality, tostring(entry))
				importedFallbacks += 1
				continue
			end
			if entry then
				importedCount += 1
				table.insert(activeNearPatches, entry)
				print(string.format(
					"OceanInventory: tier=%s %s center=(%.1f, %.1f, %.1f) footprint=(%.0f, %.0f) resolution=(%.0f, %.0f) profile=%s visibleRange=%.0f",
					renderQuality.name, entry.id, entry.center.X, entry.center.Y, entry.center.Z,
					entry.footprint.X, entry.footprint.Y, entry.resolution.X, entry.resolution.Y,
					entry.profileName, entry.visibleRange
				))
			end
		end
		print(string.format("OceanImportedGrid: tier=%s requested=%d active=%d bones=%d fallback=%d skipped=%d",
			tierQuality.name, #markers, importedCount, importedCount * 36, importedFallbacks,
			math.max(0, #markers - importedCount - importedFallbacks)))
		if usedFallback then
			warn("WestPortHarborBootstrap: fallback near patch is not an authored location and must not be used for release evidence.")
		end
	end
	if activeMarkerGrid then
		print(string.format("WestPortHarborBootstrap: marker-grid built %d imported cells and %d static fallback cell(s).",
			#activeNearPatches, #activeStaticGridCells))
	end
	-- Resolve the initial owner immediately. RenderStepped will re-evaluate this
	-- as the player travels, but initialization must not briefly show every patch
	-- whose center happens to be inside the visibility range.
	local initialRootPosition = playerRootPosition() or center
	local initialOwner = if activeMarkerGrid then nil else nearestNearPatch(initialRootPosition)
	for _, entry in activeNearPatches do
		local shouldBeVisible = if activeMarkerGrid
			then nearPatchInRange(entry, initialRootPosition)
			else entry == initialOwner
		entry.visible = shouldBeVisible
		entry.mesh:SetVisible(shouldBeVisible)
		entry.foam:SetVisible(shouldBeVisible)
	end

	activeRenderConnection = RunService.RenderStepped:Connect(function(deltaTime: number)
		OceanRenderMetrics.BeginFrame()
		local t = Clock.Now()
		local rootPosition = playerRootPosition() or center
		activeDistantVfx:Update(t, rootPosition)
		activeShoreFoam:Update(t)

		-- Adjacent authored patches are intentionally close together. Their
		-- translucent meshes and 720-stud blend bands can overlap heavily, which
		-- causes stacked Glass to read as large abstract dark/light polygons.
		-- Choose one nearest patch as the visual owner of this area; patches stay
		-- static and each becomes the owner naturally as the player travels.
		local nearestEntry = if activeMarkerGrid then nil else nearestNearPatch(rootPosition)

		local activeCount = 0
		local foamCount = activeShoreFoam:GetInstanceCount()
		local scheduledEntries: { NearPatchEntry } = {}
		for _, entry in activeNearPatches do
			local shouldBeVisible = if activeMarkerGrid
				then nearPatchInRange(entry, rootPosition)
				else entry == nearestEntry
			if shouldBeVisible ~= entry.visible then
				entry.visible = shouldBeVisible
				entry.mesh:SetVisible(shouldBeVisible)
				entry.foam:SetVisible(shouldBeVisible)
			end
			if shouldBeVisible then
				activeCount += 1
				table.insert(scheduledEntries, entry)
			end
		end
		-- Enforce one transform allowance across every visible near tile. Sorting
		-- by camera visibility and distance means a future larger grid spends the
		-- frame on the water the player is actually looking at first.
		local camera = Workspace.CurrentCamera
		table.sort(scheduledEntries, function(a, b)
			return updatePriority(a, camera) < updatePriority(b, camera)
		end)
		-- All admitted textures use this frame's shared time, independently of bones.
		activeTextures:Update(t, if camera then camera.CFrame.Position else nil)
		local remainingBoneUpdates = OceanRendererConfig.Scheduling.BoneUpdatesPerFrame
		for _, entry in scheduledEntries do
			local applied = entry.mesh:Update(t, remainingBoneUpdates)
			remainingBoneUpdates = math.max(0, remainingBoneUpdates - applied)
			entry.foam:Update(t)
			foamCount += entry.foam:GetInstanceCount()
		end
		local midTiles, horizonTiles = activeDistantVfx:GetTileCounts()
		OceanRenderMetrics.SetNearPatches(#activeNearPatches, activeCount)
		OceanRenderMetrics.SetCoverage(midTiles, horizonTiles)
		OceanRenderMetrics.SetFoamInstances(foamCount)
		OceanRenderMetrics.EndFrame(deltaTime)
	end)

	activeContainerConnection = container.AncestryChanged:Connect(function(_, parent)
		if parent == nil then
			destroyActive()
		end
	end)

	local midTiles, horizonTiles = activeDistantVfx:GetTileCounts()
	print(string.format(
		"WestPortHarborBootstrap: %s fixed-pool coverage (%d mid + %d horizon tiles) with %d imported grid cell(s), profile %s.",
		quality.name,
		midTiles,
		horizonTiles,
		#activeNearPatches,
		profileName
	))
end

local initialContainer = Workspace:FindFirstChild("WestPort_Greybox") or Workspace:FindFirstChild("WestPort_WaveA")
if initialContainer then
	task.spawn(bootstrap, initialContainer)
end

Workspace.ChildAdded:Connect(function(child)
	if CONTAINER_NAMES[child.Name] then
		task.spawn(bootstrap, child)
	end
end)
