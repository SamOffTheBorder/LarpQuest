--!strict
-- Imported skinned tiles are the active renderer. The previous runtime
-- EditableMesh implementation is retained only in the dated source archive.

local OceanRendererConfig = {
	Backend = "ImportedSkinnedMesh",
	-- Studio-only art-direction selector. It affects the visual Harbor profile
	-- only; wave math, collision, swimming, and the V8 texture contract stay
	-- unchanged. Set Workspace.OceanWaterColorPreset before Play to compare.
	ColorTuning = table.freeze({
		Enabled = true,
		WorkspaceAttribute = "OceanWaterColorPreset",
		DefaultPreset = "HarborTealRich",
		Presets = table.freeze({
			Baseline = table.freeze({
				baseColor = Color3.fromHex("195764"),
				surfaceColor = Color3.fromHex("237789"),
				depthColor = Color3.fromHex("062733"),
				surfaceTransparency = 0.26,
				surfaceReflectance = 0.07,
				depthColorStrength = 0.44,
				fresnelMinReflectance = 0.03,
				fresnelMaxReflectance = 0.28,
				fresnelGrazingTransparency = 0.14,
			}),
			HarborTealRich = table.freeze({
				baseColor = Color3.fromHex("0C6174"),
				surfaceColor = Color3.fromHex("2493A8"),
				depthColor = Color3.fromHex("04313F"),
				surfaceTransparency = 0.18,
				surfaceReflectance = 0.05,
				depthColorStrength = 0.58,
				fresnelMinReflectance = 0.02,
				fresnelMaxReflectance = 0.20,
				fresnelGrazingTransparency = 0.10,
			}),
			DeepBlue = table.freeze({
				baseColor = Color3.fromHex("0B4F72"),
				surfaceColor = Color3.fromHex("197DA3"),
				depthColor = Color3.fromHex("03253A"),
				surfaceTransparency = 0.21,
				surfaceReflectance = 0.06,
				depthColorStrength = 0.62,
				fresnelMinReflectance = 0.02,
				fresnelMaxReflectance = 0.22,
				fresnelGrazingTransparency = 0.12,
			}),
		}),
	}),
	-- Map Design handoff: prototype tile, range, revision, and tier policy.
	TextureFlipbook = table.freeze({
		Enabled = false,
		ExpectedRevision = "westport-ripples-v8-surface-depth",
		-- SurfaceAppearance maps cannot be authored by an ordinary LocalScript.
		-- Run assets/ocean/create_v8_surface_appearances.luau once in Studio Edit
		-- mode; playback then swaps those pre-authored cutout maps by parenting.
		SurfaceAppearanceFolderName = "OceanV8SurfaceAppearances",
		SurfaceAppearanceFramePrefix = "OceanV8Frame_",
		-- Current West Port blockout uses the five authored Medium cells. High is
		-- reserved for future rivers/special water and remains unrequired here.
		-- Empty allowlist admits every placed tile in the enabled tier.
		PrototypeTileName = "",
		PrototypeSourceMarkerName = "Cell_01",
		PrototypeSourcePosition = Vector2.new(-440, 100),
		PrototypeTier = "Medium",
		PrototypeEdgeFadeFraction = 0.16,
		-- Clear world-coverage geometry slightly beyond the 500-stud prototype
		-- so it cannot sort over the animated surface at shallow camera angles.
		PrototypeCoverageCutoutPadding = 32,
		-- Medium-cell readability pass: make the authored harbor mesh motion
		-- easier to perceive without changing OceanField or gameplay water.
		PrototypeMotion = table.freeze({
			Enabled = true,
			AmplitudeScale = 1.65,
			ShortWaveScale = 0.24,
			RippleNormalStrength = 0.040,
			GrazingTransparency = 0.22,
			IrregularityStrength = 0.28,
		}),
		-- Additive art-direction experiment: retain the complete feature-disabled
		-- presentation, then render the shared V8 frame on a second skinned mesh
		-- for each authored Medium cell. Enabling it intentionally doubles those
		-- cells from 36 to 72 active visual bone writes.
		SkinnedFlipbookOverlay = table.freeze({
			Enabled = true,
			Tier = "Medium",
			PrototypeTileName = "",
			PreserveBaselineLayers = true,
			HeightOffset = 0.02,
			-- 0.02 enables soft alpha blending for SurfaceAppearance Transparency.
			-- The PNG alpha controls feature strength; empty pixels are true cutouts,
			-- so this carrier no longer recolors the original Glass water beneath it.
			Transparency = 0.02,
		}),
		ShallowCaustics = table.freeze({
			-- Two rigid visual receivers sit beneath the animated 36-bone surface:
			-- the shared-frame depth echo and a static profile-color body.
			-- Neither has a bone pass, flipbook clock, or gameplay role.
			Enabled = true,
			Depth = -.75,
			Transparency = 0.25,
			GrazingTransparency = 0.97,
			GrazingFadeStart = 0.16,
			GrazingFadeEnd = 0.48,
			-- Matching the surface frame keeps this a stable depth echo instead of
			-- intermittently displaying a visibly different second pattern.
			FrameOffset = 0,
			-- The body deliberately has no image texture. Roblox renders an image
			-- asset as its own color rather than reliably tinting it with MeshPart.Color;
			-- untextured geometry therefore exposes the selected Harbor baseColor.
			ColorBodyEnabled = true,
			ColorBodyDepthOffset = 0.10,
			ColorBodyTransparency = 0.2,
			-- Unlike the animated echo, this static body may remain visible at
			-- oblique angles; it has no divergent texture to sort over the surface.
			ColorBodyGrazingTransparency = 0.55,
		}),
		-- Staged strict asset path. Leave disabled until OceanTile_v2 and all v9
		-- packed frames have been imported and validated in Studio.
		StrictSingleMeshDepth = table.freeze({
			Enabled = false,
			ExpectedRevision = "westport-ripples-v9-single-mesh-depth",
			TierAssetNames = table.freeze({
				High = "OceanTile_High_300_v2",
				Medium = "OceanTile_Medium_500_v2",
				Low = "OceanTile_Low_1000_v2",
			}),
		}),
		MaxTexturedTiles = 16,
		MaxDistance = 420,
		PreloadTimeoutSeconds = 20,
		Tiers = table.freeze({High = "Off", Medium = "Animated", Low = "Off"}),
	}),
	RollbackBackend = "Static",
	Imported = table.freeze({
		AssetFolderName = "OceanAssets", -- direct child of ReplicatedStorage
		TemplateName = "OceanTile_v1", -- direct MeshPart child of OceanAssets
		-- Real-size authoring templates kept beside the normalized source tile.
		-- These are reusable Studio assets; the runtime clones the selected tier
		-- template and only rescales it when a marker footprint differs.
		TierAssetFolders = table.freeze({
			High = "HighQuality",
			Medium = "MediumQuality",
			Low = "LowQuality",
		}),
		TierAssetNames = table.freeze({
			High = "OceanTile_High_300",
			Medium = "OceanTile_Medium_500",
			Low = "OceanTile_Low_1000",
		}),
		TierAssetSizes = table.freeze({
			High = 300,
			Medium = 500,
			Low = 1000,
		}),
		ExpectedRevision = "ocean-tile-v1",
		ManifestSchemaVersion = 1,
		ManifestPath = "assets/ocean/ocean-tile-v1.manifest.json",
		-- User-imported prototype; discovery remains the runtime source.
		MeshAssetId = "rbxassetid://89848546343097",
		Fallback = "Static", -- imported failures never build runtime topology
	}),
	Scheduling = table.freeze({
		-- Initial client ceiling for the visible ocean. This is a transform
		-- budget, not a tile count: a 6x6 tile consumes at most 36 updates.
		BoneUpdatesPerFrame = 750,
	}),
}

return table.freeze(OceanRendererConfig)
