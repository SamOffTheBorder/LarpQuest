--!strict
--[[
	OceanMesh.Bones

	Concrete imported-tile ocean renderer for this change: a runtime
	SkinnedMeshPart whose bones are driven directly by OceanField lookups.

	Each bone's rest (x, z) is looked up against OceanField.Height/Normal once
	per Update(t) tick and written straight to Bone.Transform — a lookup, not
	a physics simulation. This intentionally does NOT use the repository's
	SmartBone module: that module simulates secondary motion (wind, gravity,
	spring/verlet constraints) for things like cloth and hair, which is the
	wrong tool for a surface whose exact position at any (x, z, t) is already
	known analytically, and would break the client/client determinism the
	whole ocean design depends on (design.md Decision D2, specs/ocean-visual-
	mesh/spec.md "Wave bones are computed, not physically simulated").

	Foam is deliberately NOT vertex-colored here (bones/SkinnedMeshPart have
	no per-vertex color channel) — see Foam.luau for the texture/decal layer
	that reads the same OceanField instead.

	Bone count must be sized to the patch passed in, not to an unrelated
	horizon-scale reference (the researched mesh-deformation DevForum article
	used ~200 bones for a patch that tiled toward the horizon at an 85-stud
	wavelength; MTO's bounded harbor patch needs far fewer for equivalent
	density — see specs/ocean-visual-mesh/spec.md).
]]

local OceanField = require(game:GetService("ReplicatedStorage").Modules.Ocean.OceanField)
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")
local RendererConfig = require(game:GetService("ReplicatedStorage").Modules.Ocean.OceanRendererConfig)
local TileValidator = require(game:GetService("ReplicatedStorage").Modules.Ocean.OceanTileValidator)

local OceanMeshBones = {}
local renderMetrics: any = nil
local textureController: any = nil
local MAX_WATER_TRANSPARENCY = 0.5

function OceanMeshBones.SetTextureController(controller: any?)
	textureController = controller
end

function OceanMeshBones.SetMetrics(metrics: any?)
	renderMetrics = metrics
end

export type WavePatch = {
	center: Vector3,
	cframe: CFrame?,
	size: Vector2,
	resolution: Vector2,
	kind: string?,
	updateEveryNTicks: number?,
	backend: string?,
	instanceName: string?,
	assetTemplateName: string?,
	assetFolderName: string?,
	assetSourceWidth: number?,
	assetSourceDepth: number?,
	assetExpectedRevision: string?,
	assetManifestSchemaVersion: number?,
	strictSingleMeshDepth: boolean?,
	transitionEnabled: boolean?,
	textureTier: string?,
	motionReadability: {
		amplitudeScale: number?,
		shortWaveScale: number?,
		rippleNormalStrength: number?,
		grazingTransparency: number?,
		irregularityStrength: number?,
	}?,
	skinnedFlipbookOverlay: {
		heightOffset: number?,
		transparency: number?,
	}?,
	shallowCaustic: {
		depth: number?,
		transparency: number?,
		grazingTransparency: number?,
		grazingFadeStart: number?,
		grazingFadeEnd: number?,
		frameOffset: number?,
		colorBodyEnabled: boolean?,
		colorBodyDepthOffset: number?,
		colorBodyTransparency: number?,
		colorBodyGrazingTransparency: number?,
	}?,
}

type BoneEntry = {
	bone: Bone,
	restX: number,
	restZ: number,
	restFrame: CFrame?,
	-- Wave amplitude multiplier that falls to 0 at the patch edge, so this
	-- mesh meets the flat distant-coverage tiles flush instead of standing a
	-- few studs proud of them. Fixed per vertex; see edgeFalloff.
	edgeFade: number,
}

type Instance_ = {
	_model: Model,
	_meshPart: MeshPart,
	_transitionParts: { BasePart },
	_bones: { BoneEntry },
	_preparedProfile: any,
	_updateTick: number,
	_updateEveryNTicks: number,
	_visible: boolean,
	_baseTransparency: number,
	_baseCastShadow: boolean,
	_baseTransitionTransparency: number,
	_motionVisual: any?,
	_flipbookMesh: MeshPart,
	_skinnedFlipbookOverlay: MeshPart?,
	_overlayBones: { Bone }?,
	_overlayTransparency: number?,
	_shallowCaustic: MeshPart?,
	_shallowCausticTransparency: number?,
	_shallowCausticGrazingTransparency: number?,
	_shallowCausticGrazingFadeStart: number?,
	_shallowCausticGrazingFadeEnd: number?,
	_shallowCausticFrameOffset: number?,
	_waterColorBody: MeshPart?,
	_waterColorBodyTransparency: number?,
	_waterColorBodyGrazingTransparency: number?,
	_waterColorBodyGrazingFadeStart: number?,
	_waterColorBodyGrazingFadeEnd: number?,
	Update: (self: Instance_, t: number, maxBoneUpdates: number?) -> number,
	SetVisible: (self: Instance_, visible: boolean) -> (),
	GetBoneCount: (self: Instance_) -> number,
	Destroy: (self: Instance_) -> (),
}

local function buildTransitionBands(patch: WavePatch, visual: any, parent: Instance): { BasePart }
	if patch.transitionEnabled == false then
		return {}
	end
	local halfW = patch.size.X / 2
	local halfL = patch.size.Y / 2
	-- Keep the renderer fallback aligned with the authored Harbor ramp so a
	-- missing visual field cannot silently recreate the old shallow seam.
	local width = math.max(8, visual.transitionWidth or 180)
	local drop = math.max(0.1, visual.transitionDrop or 7.55)
	local slopeLength = math.sqrt(width * width + drop * drop)
	local angle = math.atan2(drop, width)
	local centerY = -(drop + 0.03) / 2
	local transparency = math.clamp(
		visual.surfaceTransparency + (visual.transitionTransparencyOffset or 0.04),
		0,
		MAX_WATER_TRANSPARENCY
	)
	local color = visual.baseColor:Lerp(visual.surfaceColor, 0.55)
	local reflectance = visual.fresnelMinReflectance or visual.surfaceReflectance or 0.1
	local parts: { BasePart } = {}
	local patchCFrame = patch.cframe or CFrame.new(patch.center)

	local function band(name: string, size: Vector3, localCFrame: CFrame)
		local part = Instance.new("Part")
		part.Name = name
		part.Size = size
		part.Anchored = true
		-- Transition geometry is a depth fade, not a second reflective water
		-- surface. SmoothPlastic avoids four glossy panels around every cell.
		part.Material = Enum.Material.SmoothPlastic
		part.Color = color
		part.Transparency = transparency
		part.Reflectance = 0
		part.CastShadow = false
		part.CanCollide = false
		part.CanQuery = false
		part.CanTouch = false
		part.CFrame = patchCFrame * localCFrame
		part.Parent = parent
		table.insert(parts, part)
	end

	-- Bands meet at their corners without stacking translucent Glass over a
	-- width-sized square. That overlap was visible as four dark/light blocks
	-- around every cell, especially from a shallow camera angle.
	band("OceanTransitionNorth", Vector3.new(patch.size.X, 0.08, slopeLength), CFrame.new(0, centerY, -halfL - width / 2) * CFrame.Angles(-angle, 0, 0))
	band("OceanTransitionSouth", Vector3.new(patch.size.X, 0.08, slopeLength), CFrame.new(0, centerY, halfL + width / 2) * CFrame.Angles(angle, 0, 0))
	band("OceanTransitionWest", Vector3.new(slopeLength, 0.08, patch.size.Y), CFrame.new(-halfW - width / 2, centerY, 0) * CFrame.Angles(0, 0, angle))
	band("OceanTransitionEast", Vector3.new(slopeLength, 0.08, patch.size.Y), CFrame.new(halfW + width / 2, centerY, 0) * CFrame.Angles(0, 0, -angle))
	return parts
end

local DEFAULT_VISUAL = {
	baseColor = Color3.fromHex("1C5B67"),
	surfaceColor = Color3.fromHex("237789"),
	depthColor = Color3.fromHex("0D3440"),
	surfaceTransparency = 0.18,
	surfaceReflectance = 0.22,
	depthOffset = 2.4,
	visualLodNearDistance = 110,
	visualLodFarDistance = 520,
	distantSwellScale = 1.75,
	shortWaveFade = 0.12,
	visualFullRateDistance = 175,
	visualFarUpdateDistance = 420,
	visualMidUpdateEvery = 2,
	visualFarUpdateEvery = 4,
	visualBehindUpdateEvery = 6,
}

local function visualFor(preparedProfile: any): any
	return preparedProfile.visual or DEFAULT_VISUAL
end

local function smoothstep(edge0: number, edge1: number, value: number): number
	local x = math.clamp((value - edge0) / math.max(edge1 - edge0, 0.001), 0, 1)
	return x * x * (3 - 2 * x)
end

-- This is intentionally visual-only. A profile may attenuate wave components
-- too short for its mesh spacing; distance LOD further removes short chop and
-- emphasizes the longest swell. Gameplay consumers always query OceanField.
local function sampleVisualSurface(
	x: number,
	z: number,
	t: number,
	preparedProfile: any,
	visual: any,
	cameraPosition: Vector3?
): (number, Vector3)
	local lod = 0
	if cameraPosition then
		local dx = x - cameraPosition.X
		local dz = z - cameraPosition.Z
		local distance = math.sqrt(dx * dx + dz * dz)
		lod = smoothstep(visual.visualLodNearDistance, visual.visualLodFarDistance, distance)
	end

	local shortWaveScale = math.clamp(visual.visualShortWaveScale or 1, 0, 1)
	local amplitudeScale = math.max(0, visual.visualAmplitudeScale or 1)
	local irregularityStrength = math.clamp(visual.visualMotionIrregularity or 0, 0, 0.5)
	if lod <= 0 and shortWaveScale >= 1 and amplitudeScale == 1 and irregularityStrength <= 0 then
		return OceanField.Height(x, z, t, preparedProfile), OceanField.Normal(x, z, t, preparedProfile)
	end

	-- Broad, overlapping wave sets make the prototype rise and settle in
	-- irregular groups instead of repeating one mechanically even cycle. This
	-- remains deterministic and world-space continuous, so neighboring bones
	-- cannot jitter apart and gameplay OceanField sampling remains untouched.
	local slowSet = math.sin(t * 0.73 + x * 0.010 + z * 0.006)
	local crossSet = math.sin(t * 1.17 - x * 0.006 + z * 0.012)
	local irregularScale = math.clamp(
		1 + irregularityStrength * (slowSet * 0.65 + crossSet * 0.35),
		0.55,
		1.45
	)

	local height, dHdx, dHdz = 0, 0, 0
	for _, component in preparedProfile.components do
		local visualWaveScale = shortWaveScale + (1 - shortWaveScale) * smoothstep(
			visual.visualShortWaveFadeStart or 0,
			visual.visualShortWaveFullStrength or 0.001,
			component.wavelength
		)
		-- 40+ stud swells remain and grow in the distance. Short components fade,
		-- so the apparent wave frequency lowers without phase discontinuities.
		local longWave = math.clamp((component.wavelength - 20) / 25, 0, 1)
		local farScale = visual.shortWaveFade + (visual.distantSwellScale - visual.shortWaveFade) * longWave
		local amplitude = OceanField.ComponentAmplitude(component, t)
			* visualWaveScale
			* amplitudeScale
			* irregularScale
			* (1 + (farScale - 1) * lod)
		local phaseWobble = irregularityStrength
			* 0.55
			* math.sin(t * 0.41 + x * 0.007 - z * 0.005 + component.phase * 0.37)
		local theta = component.k * (component.dirX * x + component.dirY * z)
			- component.w * t
			+ component.phase
			+ phaseWobble
		height += amplitude * math.cos(theta)
		local slope = amplitude * component.k * math.sin(theta)
		dHdx += slope * component.dirX
		dHdz += slope * component.dirY
	end

	local normalSlopeScale = math.max(0, visual.normalSlopeScale or 1)
	return height, Vector3.new(-dHdx * normalSlopeScale, 1, -dHdz * normalSlopeScale).Unit
end

-- Fine surface detail below the mesh's vertex spacing. Grid vertices sit ~18-35
-- studs apart, so ripples shorter than that CANNOT be represented as geometry --
-- adding them as wave components just aliases into per-vertex jitter. Shading
-- has no such limit: tilting the normal produces moving highlights at any scale.
-- This is the ripple detail that keeps a large calm surface from reading as one
-- flat mirror, and it costs two sines per bone.
local function rippleNormal(normal: Vector3, x: number, z: number, t: number, strength: number): Vector3
	if strength <= 0 then
		return normal
	end
	local a = math.sin(x * 0.62 + z * 0.24 + t * 1.7)
	local b = math.sin(z * 0.55 - x * 0.31 + t * 1.3)
	return Vector3.new(normal.X + a * strength, normal.Y, normal.Z + b * strength).Unit
end

-- A single MeshPart cannot cull individual triangles, but it can avoid
-- expensive wave sampling and Bone.Transform writes where the player cannot
-- currently see the result. Stagger by bone index so the mesh never updates
-- as a single obvious band when the camera turns.
local function updateInterval(
	worldPoint: Vector3,
	cameraPosition: Vector3?,
	cameraLook: Vector3?,
	visual: any
): number
	if not cameraPosition or not cameraLook then
		return 1
	end

	local dx = worldPoint.X - cameraPosition.X
	local dz = worldPoint.Z - cameraPosition.Z
	local distance = math.sqrt(dx * dx + dz * dz)
	if distance <= visual.visualFullRateDistance then
		return 1
	end

	local horizontalLook = Vector3.new(cameraLook.X, 0, cameraLook.Z)
	local horizontalToPoint = Vector3.new(dx, 0, dz)
	local facing = 1
	if horizontalLook.Magnitude > 0.001 and horizontalToPoint.Magnitude > 0.001 then
		facing = horizontalLook.Unit:Dot(horizontalToPoint.Unit)
	end
	if facing < -0.25 then
		return visual.visualBehindUpdateEvery
	end
	if distance >= visual.visualFarUpdateDistance then
		return visual.visualFarUpdateEvery
	end
	return visual.visualMidUpdateEvery
end

local function cadenceName(
	worldPoint: Vector3,
	cameraPosition: Vector3?,
	cameraLook: Vector3?,
	visual: any,
	interval: number
): string
	if interval == 1 then
		return "Full"
	end
	if not cameraPosition or not cameraLook then
		return "Mid"
	end
	local dx = worldPoint.X - cameraPosition.X
	local dz = worldPoint.Z - cameraPosition.Z
	local distance = math.sqrt(dx * dx + dz * dz)
	local horizontalLook = Vector3.new(cameraLook.X, 0, cameraLook.Z)
	local horizontalToPoint = Vector3.new(dx, 0, dz)
	local facing = 1
	if horizontalLook.Magnitude > 0.001 and horizontalToPoint.Magnitude > 0.001 then
		facing = horizontalLook.Unit:Dot(horizontalToPoint.Unit)
	end
	if facing < -0.25 then
		return "Behind"
	elseif distance >= visual.visualFarUpdateDistance then
		return "Far"
	end
	return "Mid"
end

--[[
	Builds a flat grid MeshPart with one bone per grid vertex. Roblox does not
	expose a "build a mesh from a vertex grid at runtime" primitive without
	archived runtime mesh construction (which this change deliberately does not use for per-frame
	mutation, see OceanMesh.luau) — so this uses EditableMesh only as a one-time
	CONSTRUCTION tool to
	author the static grid topology (positions, UVs, triangle winding), then
	hands the result to a MeshPart with skinning applied via bones. No
	per-frame motion goes through Bone.Transform, which is the cheap,
	non-beta-gated path; EditableMesh is never mutated after construction.
]]
--- Build(patch, preparedProfile, parent) -> OceanMeshInstance
local function buildImportedMeshPart(patch: WavePatch, preparedProfile: any, parent: Instance): (MeshPart, { BoneEntry }, any)
	assert(Workspace:GetAttribute("OceanForceImportedFailure") ~= true,
		"Ocean imported tile failure forced by Workspace.OceanForceImportedFailure")
	local expectedWidth = if patch.assetTemplateName then patch.assetSourceWidth else nil
	local expectedDepth = if patch.assetTemplateName then patch.assetSourceDepth else nil
	local template, reason, validation = TileValidator.Discover(
		game:GetService("ReplicatedStorage"),
		patch.assetTemplateName,
		patch.assetFolderName,
		expectedWidth,
		expectedDepth,
		patch.assetExpectedRevision,
		patch.assetManifestSchemaVersion
	)
	assert(template, "Ocean imported template rejected: " .. reason)
	if patch.strictSingleMeshDepth then
		assert(template:GetAttribute("OceanSingleMeshDepth") == true,
			"Ocean strict depth template missing OceanSingleMeshDepth metadata")
		local authoredDepth = template:GetAttribute("OceanDepthStuds")
		assert(typeof(authoredDepth) == "number" and authoredDepth > 0,
			"Ocean strict depth template missing OceanDepthStuds metadata")
		assert(math.abs(template.Size.Y - authoredDepth) <= 0.05,
			"Ocean strict depth template thickness does not match OceanDepthStuds")
	end
	local mesh = (template :: MeshPart):Clone()
	local ok, result = pcall(function()
		local bones: { BoneEntry } = {}
		local visual = visualFor(preparedProfile)
		mesh.Size = Vector3.new(patch.size.X, template.Size.Y, patch.size.Y)
		local sourceWidth = if validation and validation.sourceWidth then validation.sourceWidth else 100
		local sourceDepth = if validation and validation.sourceDepth then validation.sourceDepth else 100
		for index = 0, 35 do
			local bone = mesh:FindFirstChild("WaveBone_" .. index) :: Bone
			local rest = bone.CFrame
			local position = Vector3.new(rest.X * patch.size.X / sourceWidth, rest.Y, rest.Z * patch.size.Y / sourceDepth)
			bone.CFrame = CFrame.new(position) * rest.Rotation
			local edgeDistance = 1 - math.max(math.abs(position.X) / (patch.size.X / 2), math.abs(position.Z) / (patch.size.Y / 2))
			table.insert(bones, {bone=bone, restX=position.X, restZ=position.Z, restFrame=bone.CFrame,
				edgeFade=smoothstep(0, math.clamp(visual.edgeFadeFraction or 0.28, 0.01, 0.5), edgeDistance)})
		end
		mesh.Name = "OceanSurface"
		mesh.Material = Enum.Material.Glass
		mesh.Color = visual.baseColor:Lerp(visual.surfaceColor, 0.55)
		mesh.Transparency = math.clamp(visual.surfaceTransparency, 0, MAX_WATER_TRANSPARENCY)
		mesh.Reflectance = visual.surfaceReflectance
		mesh.DoubleSided = true
		mesh.CFrame = patch.cframe or CFrame.new(patch.center)
		mesh.Parent = parent
		return bones
	end)
	if not ok then mesh:Destroy(); error(result) end
	return mesh, result, nil
end

function OceanMeshBones.Build(patch: WavePatch, preparedProfile: any, parent: Instance): Instance_
	-- Keep each ocean SkinnedMeshPart inside its own Model instance — a real
	-- streaming-cost bug was reported (JONSWAP DevForum thread) when
	-- SkinnedMeshParts sit directly in Workspace outside a Model. See vault
	-- §7 and specs/ocean-visual-mesh/spec.md (implicitly covered by keeping
	-- consumers renderer-agnostic; this is a renderer-internal safeguard).
	local model = Instance.new("Model")
	local isImported = (patch.backend or RendererConfig.Backend) == "ImportedSkinnedMesh"
	model.Name = patch.instanceName or (if isImported then "OceanPrototypeCell_Imported_v1" else "OceanPatch")
	model:SetAttribute("OceanPatchKind", patch.kind or "Ocean")
	if patch.instanceName then
		model:SetAttribute("OceanInstanceName", patch.instanceName)
	end
	model:SetAttribute("VisualOnly", true)
	model:SetAttribute("OceanSingleMeshDepth", patch.strictSingleMeshDepth == true)
	CollectionService:AddTag(model, "OceanWaterChunk")

	local started = os.clock()
	local backend = patch.backend or RendererConfig.Backend
	assert(backend == "ImportedSkinnedMesh", "OceanMeshBones: runtime EditableMesh backend is archived; use ImportedSkinnedMesh or static fallback.")
	local builder = buildImportedMeshPart
	local ok, meshPart, bones, editableMesh = pcall(builder, patch, preparedProfile, model)
	if not ok then model:Destroy(); error(meshPart) end
	model:SetAttribute("OceanBackend", backend)
	model:SetAttribute("OceanBoneCount", #bones)
	model:SetAttribute("OceanLoadMs", (os.clock() - started) * 1000)
	if backend == "ImportedSkinnedMesh" then
		model:SetAttribute("OceanAssetRevision", patch.assetExpectedRevision or RendererConfig.Imported.ExpectedRevision)
	end
	local visual = visualFor(preparedProfile)
	local motionVisual: any? = nil
	if patch.motionReadability then
		-- This copy is selected only while the preloaded flipbook presentation is
		-- active. Disabling the feature therefore restores the exact baseline
		-- wave presentation as well as clearing TextureContent.
		motionVisual = table.clone(visual)
		motionVisual.visualAmplitudeScale = patch.motionReadability.amplitudeScale
		motionVisual.visualShortWaveScale = patch.motionReadability.shortWaveScale
		motionVisual.rippleNormalStrength = patch.motionReadability.rippleNormalStrength
		motionVisual.fresnelGrazingTransparency = patch.motionReadability.grazingTransparency
		motionVisual.visualMotionIrregularity = patch.motionReadability.irregularityStrength
		model:SetAttribute("OceanMotionReadabilityPrototype", true)
	end
	local skinnedFlipbookOverlay: MeshPart? = nil
	local overlayBones: { Bone }? = nil
	local overlayTransparency: number? = nil
	if patch.skinnedFlipbookOverlay then
		-- Preserve the pre-flipbook Glass surface as the visible water body, and
		-- give the transparent V8 art its own skinned clone. Each authored Medium
		-- cell receives 36 matching overlay bones, updated beside its source bones
		-- only while the feature is enabled.
		skinnedFlipbookOverlay = meshPart:Clone()
		skinnedFlipbookOverlay.Name = "OceanSkinnedFlipbookOverlay"
		skinnedFlipbookOverlay.CFrame = meshPart.CFrame * CFrame.new(
			0,
			math.max(0.005, patch.skinnedFlipbookOverlay.heightOffset or 0.02),
			0
		)
		-- This mesh is only a carrier for a pre-authored SurfaceAppearance using
		-- AlphaMode.Transparency. Alpha-zero V8 pixels therefore remove the upper
		-- geometry instead of revealing a second Glass sheet and changing the
		-- original water's color/material response.
		for _, child in skinnedFlipbookOverlay:GetChildren() do
			if child:IsA("SurfaceAppearance") then child:Destroy() end
		end
		skinnedFlipbookOverlay.TextureContent = Content.none
		skinnedFlipbookOverlay.Material = Enum.Material.SmoothPlastic
		skinnedFlipbookOverlay.Color = Color3.new(1, 1, 1)
		skinnedFlipbookOverlay.Reflectance = 0
		skinnedFlipbookOverlay.DoubleSided = true
		skinnedFlipbookOverlay.Transparency = 1
		skinnedFlipbookOverlay.CanCollide = false
		skinnedFlipbookOverlay.CanTouch = false
		skinnedFlipbookOverlay.CanQuery = false
		skinnedFlipbookOverlay.CastShadow = false
		skinnedFlipbookOverlay:SetAttribute("VisualOnly", true)
		skinnedFlipbookOverlay:SetAttribute("OceanSkinnedFlipbookOverlay", true)
		overlayBones = table.create(#bones)
		for index = 0, 35 do
			local overlayBone = skinnedFlipbookOverlay:FindFirstChild("WaveBone_" .. index) :: Bone
			assert(overlayBone and overlayBone:IsA("Bone"), "Ocean overlay missing WaveBone_" .. index)
			overlayBones[index + 1] = overlayBone
		end
		skinnedFlipbookOverlay.Parent = model
		overlayTransparency = math.clamp(
			patch.skinnedFlipbookOverlay.transparency or 0,
			0,
			MAX_WATER_TRANSPARENCY
		)
		model:SetAttribute("OceanSkinnedFlipbookOverlay", true)
		model:SetAttribute("OceanSkinnedFlipbookOverlayBoneCount", #overlayBones)
		model:SetAttribute("OceanSkinnedFlipbookOverlayHeightOffset", patch.skinnedFlipbookOverlay.heightOffset or 0.02)
	end
	local transitionParts = buildTransitionBands(patch, visual, model)
	local shallowCaustic: MeshPart? = nil
	local shallowCausticTransparency: number? = nil
	local shallowCausticGrazingTransparency: number? = nil
	local shallowCausticGrazingFadeStart: number? = nil
	local shallowCausticGrazingFadeEnd: number? = nil
	local shallowCausticFrameOffset: number? = nil
	local waterColorBody: MeshPart? = nil
	local waterColorBodyTransparency: number? = nil
	local waterColorBodyGrazingTransparency: number? = nil
	local waterColorBodyGrazingFadeStart: number? = nil
	local waterColorBodyGrazingFadeEnd: number? = nil
	if patch.shallowCaustic then
		-- This is deliberately a clone of the authored UV mesh, not a flat Part:
		-- it preserves the surface UV layout and never registers another flipbook
		-- clock or preload request. It remains rigid (no second bone-update pass)
		-- and samples the same preloaded frames with a small phase offset.
		shallowCaustic = meshPart:Clone()
		shallowCaustic.Name = "OceanShallowCausticReceiver"
		shallowCaustic.CFrame = meshPart.CFrame * CFrame.new(0, -(patch.shallowCaustic.depth or 3.25), 0)
		shallowCaustic.Material = Enum.Material.SmoothPlastic
		-- The receiver is a depth/shadow layer, not another cyan highlight card.
		-- Use the authored absorption color so the surface keeps its blue body
		-- while the lower texture adds darker variation beneath it.
		shallowCaustic.Color = visual.depthColor or visual.surfaceColor
		shallowCaustic.Reflectance = 0
		shallowCaustic.DoubleSided = true
		shallowCaustic.Transparency = 1
		shallowCaustic.CanCollide = false
		shallowCaustic.CanTouch = false
		shallowCaustic.CanQuery = false
		shallowCaustic.CastShadow = false
		shallowCaustic:SetAttribute("VisualOnly", true)
		shallowCaustic:SetAttribute("OceanCausticReceiver", true)
		shallowCaustic.Parent = model
		shallowCausticTransparency = math.clamp(
			patch.shallowCaustic.transparency or 0.75,
			0,
			MAX_WATER_TRANSPARENCY
		)
		shallowCausticGrazingTransparency = math.clamp(
			patch.shallowCaustic.grazingTransparency or 0.97,
			shallowCausticTransparency,
			MAX_WATER_TRANSPARENCY
		)
		shallowCausticGrazingFadeStart = math.clamp(patch.shallowCaustic.grazingFadeStart or 0.16, 0, 0.98)
		shallowCausticGrazingFadeEnd = math.clamp(
			patch.shallowCaustic.grazingFadeEnd or 0.48,
			shallowCausticGrazingFadeStart + 0.01,
			0.99
		)
		shallowCausticFrameOffset = math.floor(patch.shallowCaustic.frameOffset or 5)
		model:SetAttribute("OceanCausticReceiver", true)
		model:SetAttribute("OceanCausticBaseTransparency", shallowCausticTransparency)
		model:SetAttribute("OceanCausticGrazingTransparency", shallowCausticGrazingTransparency)
		model:SetAttribute("OceanCausticGrazingFadeStart", shallowCausticGrazingFadeStart)
		model:SetAttribute("OceanCausticGrazingFadeEnd", shallowCausticGrazingFadeEnd)
		model:SetAttribute("OceanCausticFrameOffset", shallowCausticFrameOffset)
		model:SetAttribute("OceanCausticDeformsWithSurface", false)

		if patch.shallowCaustic.colorBodyEnabled then
			-- The color body fills the V8 image's alpha-zero pixels. It deliberately
			-- stays below the moving texture receiver, is never bone-updated, and
			-- shares the same early grazing fade so it cannot reintroduce the old
			-- transparent sorting failure at side angles.
			waterColorBody = meshPart:Clone()
			waterColorBody.Name = "OceanWaterColorBodyReceiver"
			local bodyDepth = (patch.shallowCaustic.depth or 3.25)
				+ math.max(0.02, patch.shallowCaustic.colorBodyDepthOffset or 0.10)
			waterColorBody.CFrame = meshPart.CFrame * CFrame.new(0, -bodyDepth, 0)
			waterColorBody.Material = Enum.Material.SmoothPlastic
			waterColorBody.Color = visual.baseColor
			waterColorBody.Reflectance = 0
			waterColorBody.DoubleSided = true
			waterColorBody.Transparency = 1
			waterColorBody.CanCollide = false
			waterColorBody.CanTouch = false
			waterColorBody.CanQuery = false
			waterColorBody.CastShadow = false
			waterColorBody:SetAttribute("VisualOnly", true)
			waterColorBody:SetAttribute("OceanWaterColorBody", true)
			waterColorBody:SetAttribute("OceanWaterColorBodyDepth", bodyDepth)
			-- Clear the clone's texture rather than using a white image. A MeshPart
			-- image is rendered at its source color, so the white test asset proved
			-- it cannot serve as a reliable tint mask. Content.none makes this a
			-- true profile-colored water body.
			waterColorBody.TextureContent = Content.none
			waterColorBody:SetAttribute("OceanWaterColorBodyTexture", "None")
			waterColorBody.Parent = model
			waterColorBodyTransparency = math.clamp(
				patch.shallowCaustic.colorBodyTransparency or 0.25,
				0,
				MAX_WATER_TRANSPARENCY
			)
			waterColorBodyGrazingTransparency = math.clamp(
				patch.shallowCaustic.colorBodyGrazingTransparency or shallowCausticGrazingTransparency or 0.97,
				waterColorBodyTransparency,
				1
			)
			waterColorBodyGrazingFadeStart = shallowCausticGrazingFadeStart
			waterColorBodyGrazingFadeEnd = shallowCausticGrazingFadeEnd
			model:SetAttribute("OceanWaterColorBody", true)
			model:SetAttribute("OceanWaterColorBodyBaseTransparency", waterColorBodyTransparency)
			model:SetAttribute("OceanWaterColorBodyGrazingTransparency", waterColorBodyGrazingTransparency)
		end
	end
	model.PrimaryPart = meshPart
	model.Parent = parent
	local textures = textureController
	local flipbookMesh = skinnedFlipbookOverlay or meshPart
	if textures then
		textures:Register(flipbookMesh, patch.textureTier or "Low", model.Name, {
			surfaceAppearance = skinnedFlipbookOverlay ~= nil,
		})
	end

	local self: Instance_ = {
		_model = model,
		_meshPart = meshPart,
		_transitionParts = transitionParts,
		-- Color ramp data is intentionally absent: EditableMesh remains
		-- construction-only in the production renderer.
		_bones = bones,
		_preparedProfile = preparedProfile,
		_updateTick = 0,
		-- Staggered update rate (vault §7 / tasks.md 2.6): every tick for now
		-- (1 = full rate). Raise to 2/4 per-patch if multiple simultaneous
		-- patches ever need to share frame budget.
		_updateEveryNTicks = math.max(1, math.floor(patch.updateEveryNTicks or 1)),
		_visible = true,
		_baseTransparency = visual.surfaceTransparency,
		_baseCastShadow = meshPart.CastShadow,
		_baseTransitionTransparency = math.clamp(
			visual.surfaceTransparency + (visual.transitionTransparencyOffset or 0.04),
			0,
			MAX_WATER_TRANSPARENCY
		),
		_motionVisual = motionVisual,
		_flipbookMesh = flipbookMesh,
		_skinnedFlipbookOverlay = skinnedFlipbookOverlay,
		_overlayBones = overlayBones,
		_overlayTransparency = overlayTransparency,
		_shallowCaustic = shallowCaustic,
		_shallowCausticTransparency = shallowCausticTransparency,
		_shallowCausticGrazingTransparency = shallowCausticGrazingTransparency,
		_shallowCausticGrazingFadeStart = shallowCausticGrazingFadeStart,
		_shallowCausticGrazingFadeEnd = shallowCausticGrazingFadeEnd,
		_shallowCausticFrameOffset = shallowCausticFrameOffset,
		_waterColorBody = waterColorBody,
		_waterColorBodyTransparency = waterColorBodyTransparency,
		_waterColorBodyGrazingTransparency = waterColorBodyGrazingTransparency,
		_waterColorBodyGrazingFadeStart = waterColorBodyGrazingFadeStart,
		_waterColorBodyGrazingFadeEnd = waterColorBodyGrazingFadeEnd,
		Update = nil :: any,
		SetVisible = nil :: any,
		GetBoneCount = nil :: any,
		Destroy = nil :: any,
	}

	function self.Update(self: Instance_, t: number, maxBoneUpdates: number?): number
		local updateStarted = os.clock()
		if not self._visible then
			return 0
		end
		self._updateTick += 1
		if self._updateTick % self._updateEveryNTicks ~= 0 then
			return 0
		end
		local budget = math.max(0, maxBoneUpdates or math.huge)
		local applied = 0

		local meshCFrame = self._meshPart.CFrame
		local camera = Workspace.CurrentCamera
		local cameraPosition = if camera then camera.CFrame.Position else nil
		local cameraLook = if camera then camera.CFrame.LookVector else nil
		local visual = visualFor(self._preparedProfile)
		local overlay = self._skinnedFlipbookOverlay
		local presentationEnabled = textures ~= nil and textures:IsPresentationEnabled()
		local surfaceVisual = if presentationEnabled and overlay == nil and self._motionVisual ~= nil
			then self._motionVisual
			else visual
		-- Transparent self-shadows can make one side of the deformed prototype
		-- look missing at oblique angles. Suppress them only with V8 active;
		-- disabled/failed presentation restores the authored baseline value.
		self._meshPart.CastShadow = if presentationEnabled and overlay == nil then false else self._baseCastShadow

		-- Fresnel: how much the surface mirrors vs. how much you see through it
		-- depends on viewing angle. Looking straight down (grazing = 0) the
		-- water should be clearer and less reflective; looking across it toward
		-- the horizon (grazing -> 1) it should turn bright and mirror-like.
		-- This single per-frame pair of writes is what stops the surface from
		-- reading as a flat pane of glass, and costs nothing per bone.
		local viewFresnel = 0
		local viewGrazing = 0
		if cameraLook then
			local grazing = 1 - math.clamp(math.abs(cameraLook.Y), 0, 1)
			local fresnel = grazing * grazing -- bias toward the horizon look
			viewFresnel = fresnel
			viewGrazing = grazing
			local minR = surfaceVisual.fresnelMinReflectance or 0.02
			local maxR = surfaceVisual.fresnelMaxReflectance or 0.34
			self._meshPart.Reflectance = minR + (maxR - minR) * fresnel
			-- Water absorbs light when viewed into from above and catches the sky
			-- toward the horizon. Tinting by the same Fresnel term supplies that
			-- missing depth cue without adding a second card or tile-edge seams.
			local depthColor = surfaceVisual.depthColor or surfaceVisual.baseColor
			local deepView = surfaceVisual.baseColor:Lerp(depthColor, surfaceVisual.depthColorStrength or 0.55)
			local grazingView = surfaceVisual.baseColor:Lerp(surfaceVisual.surfaceColor, 0.72)
			self._meshPart.Color = deepView:Lerp(grazingView, fresnel)
			-- Clearer when looked into from above, denser at grazing angles.
			local baseT = surfaceVisual.surfaceTransparency
			local grazingT = surfaceVisual.fresnelGrazingTransparency or math.max(baseT - 0.45, 0.05)
			local surfaceTransparency = baseT + (grazingT - baseT) * fresnel
			self._meshPart.Transparency = math.clamp(surfaceTransparency, 0, MAX_WATER_TRANSPARENCY)
			for _, transitionPart in self._transitionParts do
				transitionPart.Reflectance = self._meshPart.Reflectance * 0.92
				transitionPart.Transparency = math.clamp(
					surfaceTransparency + (surfaceVisual.transitionTransparencyOffset or 0.04),
					0,
					MAX_WATER_TRANSPARENCY
				)
			end
		end
		if overlay then
			-- SurfaceAppearance Transparency makes alpha-zero pixels true cutouts.
			-- Keep this carrier angle-independent; the untouched Glass mesh below it
			-- remains the only full-footprint material surface.
			overlay.Transparency = if presentationEnabled then self._overlayTransparency or 0 else 1
			local overlayFrame = overlay:GetAttribute("OceanTextureFrame")
			if overlayFrame then
				self._meshPart:SetAttribute("OceanTextureFrame", overlayFrame)
				self._meshPart:SetAttribute("OceanTextureRevision", overlay:GetAttribute("OceanTextureRevision"))
			end
		end
		local caustic = self._shallowCaustic
		if caustic then
			local surfaceFrame = self._flipbookMesh:GetAttribute("OceanTextureFrame")
			if surfaceFrame and surfaceFrame > 0 then
				local causticTexture = self._flipbookMesh.TextureContent
				local causticFrame = surfaceFrame
				if textures then
					local offsetTexture, resolvedFrame = textures:GetFrameContent(
						surfaceFrame + (self._shallowCausticFrameOffset or 0)
					)
					if offsetTexture and resolvedFrame then
						causticTexture = offsetTexture
						causticFrame = resolvedFrame
					end
				end
				if caustic.TextureContent ~= causticTexture then
					caustic.TextureContent = causticTexture
				end
				local baseTransparency = self._shallowCausticTransparency or 1
				local grazingTransparency = self._shallowCausticGrazingTransparency or 1
				local angleFade = smoothstep(
					self._shallowCausticGrazingFadeStart or 0.16,
					self._shallowCausticGrazingFadeEnd or 0.48,
					viewGrazing
				)
				caustic.Transparency = math.clamp(
					baseTransparency + (grazingTransparency - baseTransparency) * angleFade,
					0,
					MAX_WATER_TRANSPARENCY
				)
				caustic:SetAttribute("OceanCausticFrame", causticFrame)
			else
				caustic.Transparency = 1
				caustic:SetAttribute("OceanCausticFrame", 0)
			end
		end
		local waterColorBody = self._waterColorBody
		if waterColorBody then
			-- The color body is static, so do not wait for the surface's frame
			-- attribute. It should fill the water immediately after the validated
			-- presentation is ready, even if this tile has not received its first
			-- texture assignment yet.
			if textures and textures:IsPresentationEnabled() then
				local baseTransparency = self._waterColorBodyTransparency or 1
				local grazingTransparency = self._waterColorBodyGrazingTransparency or 1
				local angleFade = smoothstep(
					self._waterColorBodyGrazingFadeStart or 0.16,
					self._waterColorBodyGrazingFadeEnd or 0.48,
					viewGrazing
				)
				waterColorBody.Transparency = math.clamp(
					baseTransparency + (grazingTransparency - baseTransparency) * angleFade,
					0,
					MAX_WATER_TRANSPARENCY
				)
			else
				waterColorBody.Transparency = 1
			end
		end

		for index, entry in self._bones do
			local worldPoint = meshCFrame:PointToWorldSpace(Vector3.new(entry.restX, 0, entry.restZ))
			local interval = updateInterval(worldPoint, cameraPosition, cameraLook, visual)
			if interval > 1 and (self._updateTick + index) % interval ~= 0 then
				continue
			end
			local updateOverlayBones = presentationEnabled and self._overlayBones ~= nil
			local writeCost = if updateOverlayBones then 2 else 1
			if applied + writeCost > budget then
				if renderMetrics then
					renderMetrics.RecordBoneDeferred(writeCost)
				end
				continue
			end
			local worldX = worldPoint.X
			local worldZ = worldPoint.Z
			local h, normal = sampleVisualSurface(
				worldX,
				worldZ,
				t,
				self._preparedProfile,
				surfaceVisual,
				cameraPosition
			)
			-- Only heave (Y) drives bone position for the visual surface —
			-- consistent with the boat's heave-only physics; a future pass
			-- could add horizontal Gerstner displacement (choppiness) here
			-- without touching OceanField, since Height/Normal already
			-- expose everything needed.
			-- Flatten toward the patch border so this mesh meets the distant
			-- coverage plane flush (see the imported-tile edgeFade setup).
			h *= entry.edgeFade
			-- Flatten the shading normal toward straight-up by the same amount,
			-- otherwise a held-flat edge vertex keeps a steep wave normal and
			-- lights differently from the flat tiles it is meant to blend into.
			if entry.edgeFade < 1 then
				normal = Vector3.new(normal.X * entry.edgeFade, 1, normal.Z * entry.edgeFade).Unit
			end
			normal = rippleNormal(normal, worldX, worldZ, t, (surfaceVisual.rippleNormalStrength or 0.05) * entry.edgeFade)
			local tangent = Vector3.new(0, 0, 1) - normal * normal:Dot(Vector3.new(0, 0, 1))
			if tangent.Magnitude < 0.0001 then
				tangent = Vector3.new(1, 0, 0) - normal * normal:Dot(Vector3.new(1, 0, 0))
			end
			tangent = tangent.Unit
			local right = normal:Cross(tangent).Unit
			local back = -tangent
			if entry.restFrame then
				-- Convert the world-space normal/heave into the imported bone's
				-- bind frame. The back axis must form a right-handed rotation.
				local localNormal = meshCFrame:VectorToObjectSpace(normal)
				local localBack = Vector3.zAxis - localNormal * localNormal.Z
				localBack = localBack.Unit
				local localRight = localNormal:Cross(localBack).Unit
				local tilt = CFrame.fromMatrix(Vector3.zero, localRight, localNormal, localBack)
				local restRotation = entry.restFrame.Rotation
				local displacement = restRotation:VectorToObjectSpace(meshCFrame:VectorToObjectSpace(Vector3.new(0, h, 0)))
				entry.bone.Transform = CFrame.new(displacement) * restRotation:Inverse() * tilt * restRotation
			else
				entry.bone.Transform = CFrame.fromMatrix(Vector3.new(0, h, 0), right, normal, back)
			end
			local overlayBones = self._overlayBones
			if updateOverlayBones and overlayBones then
				overlayBones[index].Transform = entry.bone.Transform
			end
			if renderMetrics then
				local cadence = cadenceName(worldPoint, cameraPosition, cameraLook, visual, interval)
				renderMetrics.RecordBoneTransform(cadence)
				if updateOverlayBones then renderMetrics.RecordBoneTransform(cadence) end
			end
			applied += writeCost
		end
		if backend == "ImportedSkinnedMesh" then
			self._model:SetAttribute("OceanLastUpdateMs", (os.clock() - updateStarted) * 1000)
		end
		return applied
	end

	function self.SetVisible(self: Instance_, visible: boolean)
		self._visible = visible
		if textures then textures:SetVisible(self._flipbookMesh, visible) end
		if not visible then
			self._meshPart.Transparency = 1
			if self._skinnedFlipbookOverlay then self._skinnedFlipbookOverlay.Transparency = 1 end
			if self._shallowCaustic then self._shallowCaustic.Transparency = 1 end
			if self._waterColorBody then self._waterColorBody.Transparency = 1 end
			for _, transitionPart in self._transitionParts do
				transitionPart.Transparency = 1
			end
		else
			self._meshPart.Transparency = self._baseTransparency
			if self._skinnedFlipbookOverlay then self._skinnedFlipbookOverlay.Transparency = 1 end
			if self._shallowCaustic then self._shallowCaustic.Transparency = 1 end
			if self._waterColorBody then self._waterColorBody.Transparency = 1 end
			for _, transitionPart in self._transitionParts do
				transitionPart.Transparency = self._baseTransitionTransparency
			end
		end
	end

	function self.GetBoneCount(self: Instance_): number
		local overlayBoneCount = if self._overlayBones and textures and textures:IsPresentationEnabled()
			then #self._overlayBones
			else 0
		return #self._bones + overlayBoneCount
	end

	function self.Destroy(self: Instance_)
		if textures then textures:Unregister(self._flipbookMesh) end
		self._model:Destroy()
	end

	return self
end

return OceanMeshBones
