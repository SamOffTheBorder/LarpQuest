--!strict
--[[
	WaterProfiles

	Authored WaterProfile data â€” harbor vs. strait vs. storm is a difference
	in these tables, not in separate code. Every profile feeds the same
	OceanField.Height/Normal functions (see OceanField.luau).

	Component amplitudes/wavelengths/directions are chosen the way the
	research settled on: think in JONSWAP-spectrum terms offline (what sea
	state/wind fetch is this?) and pick 4-8 Gerstner components that read as
	that sea state, rather than sampling a full spectrum at runtime. See:
		openspec/changes/ocean-water-system/design.md (Decision D1)
		World Systems/Water & Large Bodies of Water.md (Â§3C-1, Â§5)

	Only Harbor is wired into WestPort in this change (see WestPortGreybox
	integration). Strait and Storm exist as data now to prove the
	profile-as-data shape generalizes, per tasks.md 1.3 â€” they are not yet
	consumed anywhere.

	Raw tables here are author-facing (readable wavelength/amplitude/degrees).
	Call OceanField.PrepareProfile() once per profile before querying it at
	runtime; do not query these raw tables directly.

	QUICK EDITING GUIDE
	- amplitude: wave height. Increase the first one for a larger main swell;
	  increase the last small waves for more visible chop.
	- wavelength: distance between crests. Larger = broader, slower-looking
	  waves; smaller = tighter, more frequent chop.
	- degrees: travel direction in the X/Z plane. 0 travels +X; 90 travels +Z.
	- steepness: crest sharpness. Keep this between 0.05 and 0.65.
	- phaseDegrees: where that component starts. Different phases stop all
	  waves from cresting together and are the safest form of randomness.
	- speedScale: art-direction speed multiplier. 1 is physical deep-water
	  speed; use roughly 0.15-0.45 for the slower, weightier harbor look.
	- amplitudePulse / amplitudePulsePeriod: a deterministic slow "breathing"
	  of a component's height. Use 0.10-0.30 over 8-20 seconds to make sets
	  build and relax rather than looking mechanically uniform.
	- randomness: deterministic seeded variation applied once when the profile
	  loads. It changes direction, wavelength, amplitude, and phase while every
	  client receives the same result. Set enabled=false for exact authored
	  values; change seed for a different repeatable water pattern.
	- visual: color, foam, reflection, distance swell, and update-cost controls.
	  * foamStrength / foamTileSize / detailTileSize control the subtle scrolling
	    texture breakup across the whole surface.
	  * whitecap* controls the visible white foam outlines at actual crests:
	    strength is opacity, threshold is how selective it is (lower = more
	    foam), grid is the minimum density, spacing is the maximum distance
	    between outline samples on large water, and length/width shape each
	    outline segment.
	  * shoreFoam* makes breaking strips where a collidable map part crosses
	    the waterline. It raycasts only once when the patch is built, then
	    animates cached points; scanSpacing is the main quality/cost control.
]]

type AuthorWave = {
	wavelength: number,
	amplitude: number,
	degrees: number,
	steepness: number,
	phaseDegrees: number?,
	speedScale: number?,
	amplitudePulse: number?,
	amplitudePulsePeriod: number?,
	amplitudePulsePhaseDegrees: number?,
}

type Randomness = {
	enabled: boolean,
	seed: number,
	directionJitterDegrees: number,
	wavelengthJitterPercent: number,
	amplitudeJitterPercent: number,
	phaseJitterDegrees: number,
}

-- Current ocean art pass: faster travel and substantially larger wave energy.
-- These are applied while authoring prepared components so all consumers share
-- the exact same tuned field.
local OCEAN_SPEED_MULTIPLIER = 1.5
local OCEAN_AMPLITUDE_MULTIPLIER = 1.5

-- Deterministic hash-like noise. This deliberately avoids math.random and
-- Random.new state: every client derives the same authored wave set from the
-- same seed before OceanField begins evaluating it.
local function seededSigned(seed: number, index: number, salt: number): number
	local value = math.sin(seed * 12.9898 + index * 78.233 + salt * 37.719) * 43758.5453
	return (value - math.floor(value)) * 2 - 1
end

local function componentsFromDegrees(specs: { AuthorWave }, randomness: Randomness)
	local out = table.create(#specs)
	for i, s in specs do
		local variationEnabled = randomness.enabled
		local directionJitter = if variationEnabled
			then seededSigned(randomness.seed, i, 1) * randomness.directionJitterDegrees
			else 0
		local wavelengthJitter = if variationEnabled
			then seededSigned(randomness.seed, i, 2) * randomness.wavelengthJitterPercent
			else 0
		local amplitudeJitter = if variationEnabled
			then seededSigned(randomness.seed, i, 3) * randomness.amplitudeJitterPercent
			else 0
		local phaseJitter = if variationEnabled
			then seededSigned(randomness.seed, i, 4) * randomness.phaseJitterDegrees
			else 0
		local rad = math.rad(s.degrees + directionJitter)
		out[i] = {
			wavelength = s.wavelength * math.max(0.25, 1 + wavelengthJitter),
			amplitude = s.amplitude * OCEAN_AMPLITUDE_MULTIPLIER * math.max(0, 1 + amplitudeJitter),
			direction = Vector2.new(math.cos(rad), math.sin(rad)),
			steepness = s.steepness,
			phase = math.rad((s.phaseDegrees or 0) + phaseJitter),
			speedScale = (s.speedScale or 1) * OCEAN_SPEED_MULTIPLIER,
			amplitudePulse = s.amplitudePulse,
			amplitudePulsePeriod = s.amplitudePulsePeriod,
			amplitudePulsePhase = math.rad(s.amplitudePulsePhaseDegrees or 0),
		}
	end
	return out
end

local WaterProfiles = {}
local OceanRegions = require(script.Parent.OceanRegions)

-- Visual values travel with the wave profile so a region's motion and art
-- direction stay one authored choice. WestPort's sea color is the exact
-- #1C5B67 palette anchor from the Map Design note; the brighter surface and
-- dark depth layer reproduce the cyan-lit facets and deep troughs in the
-- WestPort visual reference set while keeping gameplay consumers on the same
-- authored wave field.
local WESTPORT_HARBOR_VISUAL = {
	baseColor = Color3.fromHex("195764"),
	surfaceColor = Color3.fromHex("237789"),
	depthColor = Color3.fromHex("062733"),
	highlightColor = Color3.fromHex("D7F2EE"),
	detailColor = Color3.fromHex("83C7CA"),
	-- 0.8 transparency + a mirror material was the main "glassy" culprit: a
	-- near-invisible surface carrying a uniform sheen. A denser surface with
	-- angle-dependent reflection (see OceanMeshBones Fresnel block) reads as
	-- water with body instead of a clear pane.
	-- A little more body for the approved shallow-water depth prototype while
	-- retaining the existing Fresnel response at grazing angles.
	surfaceTransparency = 0.26,
	surfaceReflectance = 0.07,
	-- At steep camera angles, pull the surface toward the absorption color.
	-- This keeps an overhead harbor view from reading as a uniformly blue floor.
	depthColorStrength = 0.44,
	-- Fresnel range driven per-frame by camera angle in OceanMeshBones.
	fresnelMinReflectance = 0.03,
	fresnelMaxReflectance = 0.28,
	fresnelGrazingTransparency = 0.14,
	-- Sub-vertex ripple detail applied to the shading normal, not the geometry
	-- (mesh vertices are ~18-35 studs apart, far too coarse for real ripples).
	-- Raise toward 0.10 for a busier, more agitated surface; 0 disables it.
	rippleNormalStrength = 0.020,
	-- The 6x6 rig needs gentler shading normals than its geometric slope;
	-- otherwise each large skinned face reads as a separate reflective panel.
	normalSlopeScale = 0.70,
	-- Preserve the broad authored swells while keeping wavelengths below the
	-- 6x6 mesh's useful spatial resolution from becoming faceted visual noise.
	-- This filter is renderer-only: OceanField gameplay queries still use every
	-- component at its original amplitude and phase.
	visualShortWaveScale = 0.12,
	visualShortWaveFadeStart = 35,
	visualShortWaveFullStrength = 90,
	-- Waves taper to flat over the outer 28% of the near patch so it meets
	-- the long-form blend ring seamlessly. Raise for a softer, wider
	-- transition; lower to keep waves closer to the patch border (at the
	-- cost of a more visible step where the two surfaces meet).
	edgeFadeFraction = 0.28,
	-- Static low-poly blend ring from the near rest edge to the pooled plane.
	-- Keep this at least 10x the old 72-stud ramp: the large, shallow slope
	-- hides the custom-to-fake water boundary over a much longer sightline
	-- without multiplying the renderer's part count.
	transitionWidth = 180,
	-- OceanWorldCoverage sits 6 studs below the near water after the visual
	-- depth correction. The ramp uses the same drop so it meets that plane.
	transitionDrop = 7.55,
	transitionTransparencyOffset = 0.30,
	-- Keep the mid-distance plane visually quiet. Its job is continuity into
	-- the horizon; the repeating ripple texture made that layer read as tiles.
	scrollTextureEnabled = false,
	scrollTileSize = 140,
	scrollTextureTransparency = 0.94,
	scrollSpeedU = 2.4,
	scrollSpeedV = 1.1,
	depthOffset = 2.4,
	-- The built-in scrolling texture is deliberately disabled for Harbor: its
	-- blotchy tiled pattern fights the art direction. Crest/shore foam is
	-- still rendered by the geometric whitecap and breaker layers.
	foamStrength = 0,
	foamTileSize = 34,
	detailTileSize = 15,
	whitecapColor = Color3.fromHex("FFFFFF"),
	-- Crests begin as a soft sea-foam shoulder, then approach white only at
	-- the strongest amplitude peaks. OceanFoam also rotates each highlight
	-- across the local wave slope so these read as broken ribbons, not dots.
	whitecapShoulderColor = Color3.fromHex("9EDDE0"),
	-- Whitecap blobs are a bounded crest accent sampled from OceanField; they
	-- remain separate from the water mesh and never mutate vertex color.
	whitecapStrength = 0.58,
	-- CrestFactor now gates foam by crest height (troughs read 0 instead of
	-- ~0.36 of haze), so a lower threshold no longer smears foam across flat
	-- water -- it just lets more of the actual crests light up.
	whitecapThreshold = 0.48,
	whitecapPeakStart = 0.62,
	whitecapPeakFull = 0.86,
	whitecapEdgeFadeFraction = 0.14,
	whitecapGrid = 6,
	-- Sparse samples keep whitecaps as occasional accents on the broad swells.
	-- The profile cap and tier cap both apply in OceanFoam.
	whitecapSpacing = 68,
	whitecapLength = 24,
	whitecapWidth = 1.35,
	foamBlobCount = 3,
	foamBlobSize = 1.5,
	whitecapMaxBlobs = 96,
	-- Crest spray VFX. Emitters are repositioned each frame onto the strongest
	-- crests rather than being placed per cluster, so this count is the total
	-- particle-emitter budget for the whole patch, not a per-wave figure.
	-- sprayThreshold is how strong a crest must be to mist at all: raise it for
	-- calmer water, lower it for a more agitated sea.
	sprayEmitterCount = 2,
	sprayThreshold = 0.82,
	sprayRate = 6,
	whitecapHeightOffset = 0.09,
	shoreFoamEnabled = true,
	shoreFoamScanSpacing = 48,
	shoreFoamRayLength = 34,
	shoreFoamMaxSegments = 110,
	shoreFoamLength = 15,
	shoreFoamWidth = 2.2,
	shoreFoamStrength = 0.86,
	shoreFoamHeightOffset = 0.11,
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

local HARBOR_RANDOMNESS: Randomness = {
	enabled = true,
	seed = 48177,
	directionJitterDegrees = 8,
	wavelengthJitterPercent = 0.12,
	amplitudeJitterPercent = 0.16,
	phaseJitterDegrees = 180,
}

--[[
	Harbor â€” sheltered, low-amplitude. Per the vault's Â§5 harbor profile:
	"Sheltered, low-amplitude motion inside the berth. Stronger swell around
	the harbor mouth and breakwater." This is the calm-basin baseline; the
	harbor-mouth swell-up is a future profile-blend refinement, not this
	change's scope (single flat profile across the harbor patch for v1).
]]
WaterProfiles.Harbor = {
	name = "Harbor",
	description = "Sheltered working harbor: broad low swell, broken chop, and irregular crest timing.",
	authoring = {
	seaState = "Sheltered / layered visible swell",
	dominantWave = "220 studs, 1.30 amplitude, roughly northeast travel",
		editAdvice = "Raise wave 1 amplitude for swell; raise waves 5-8 for busier dockside chop. Lower speedScale to slow any wave; alter pulse timing so swell sets do not synchronize.",
		colorAnchor = "#195764 Milis sea",
		visualNote = "Calm inside the berth; stronger-feeling water should come from the mouth/breakwater pass later.",
	},
	randomness = HARBOR_RANDOMNESS,
	visual = WESTPORT_HARBOR_VISUAL,
	waves = componentsFromDegrees({
		{ wavelength = 220, amplitude = 1.30, degrees = 15, steepness = 0.28, phaseDegrees = 15, speedScale = 0.18, amplitudePulse = 0.22, amplitudePulsePeriod = 19, amplitudePulsePhaseDegrees = 20 },
		{ wavelength = 110, amplitude = 0.64, degrees = 70, steepness = 0.29, phaseDegrees = 105, speedScale = 0.22, amplitudePulse = 0.28, amplitudePulsePeriod = 13, amplitudePulsePhaseDegrees = 155 },
		{ wavelength = 52, amplitude = 0.34, degrees = 200, steepness = 0.30, phaseDegrees = 230, speedScale = 0.25, amplitudePulse = 0.32, amplitudePulsePeriod = 9, amplitudePulsePhaseDegrees = 280 },
		{ wavelength = 26, amplitude = 0.19, degrees = 320, steepness = 0.32, phaseDegrees = 300, speedScale = 0.28, amplitudePulse = 0.24, amplitudePulsePeriod = 7, amplitudePulsePhaseDegrees = 70 },
		{ wavelength = 85, amplitude = 0.23, degrees = 42, steepness = 0.27, phaseDegrees = 55, speedScale = 0.20, amplitudePulse = 0.30, amplitudePulsePeriod = 15, amplitudePulsePhaseDegrees = 230 },
		{ wavelength = 38, amplitude = 0.16, degrees = 145, steepness = 0.30, phaseDegrees = 175, speedScale = 0.24, amplitudePulse = 0.35, amplitudePulsePeriod = 11, amplitudePulsePhaseDegrees = 310 },
		{ wavelength = 18, amplitude = 0.105, degrees = 255, steepness = 0.34, phaseDegrees = 285, speedScale = 0.30, amplitudePulse = 0.28, amplitudePulsePeriod = 8, amplitudePulsePhaseDegrees = 115 },
		{ wavelength = 150, amplitude = 0.035, degrees = 95, steepness = 0.15, phaseDegrees = 345, speedScale = 0.18, amplitudePulse = 0.18, amplitudePulsePeriod = 17, amplitudePulsePhaseDegrees = 200 },
	}, HARBOR_RANDOMNESS),
}

--- Open Strait â€” deeper, larger readable swell. Data-only for this change;
--- not yet wired into any place. See vault Â§5 "Open Strait â€” target profile".
local STRAIT_RANDOMNESS: Randomness = {
	enabled = true,
	seed = 82104,
	directionJitterDegrees = 5,
	wavelengthJitterPercent = 0.08,
	amplitudeJitterPercent = 0.12,
	phaseJitterDegrees = 180,
}

WaterProfiles.Strait = {
	name = "Strait",
	description = "Open strait: long directional swell with visible cross-chop.",
	authoring = {
		seaState = "Open water / medium swell",
		dominantWave = "140 studs, 3.2 amplitude, strong prevailing direction",
		editAdvice = "Raise the first two amplitudes for larger swell; lower wavelengths 3-4 for sharper chop.",
		colorAnchor = "Deep teal-blue with stronger blue reflection",
	},
	randomness = STRAIT_RANDOMNESS,
	visual = {
		baseColor = Color3.fromHex("14536A"),
		surfaceColor = Color3.fromHex("176F87"),
		depthColor = Color3.fromHex("082A38"),
		highlightColor = Color3.fromHex("DCEFED"),
		detailColor = Color3.fromHex("72B9C3"),
		surfaceTransparency = 0.14,
		surfaceReflectance = 0.28,
		rippleNormalStrength = 0.07,
		depthOffset = 3.5,
		foamStrength = 0.68,
		foamTileSize = 42,
		detailTileSize = 18,
		whitecapColor = Color3.fromHex("F7FFFD"),
		whitecapStrength = 0.9,
		whitecapThreshold = 0.34,
		whitecapGrid = 6,
		whitecapSpacing = 70,
		whitecapLength = 16,
		whitecapWidth = 1.45,
		foamBlobCount = 5,
		foamBlobSize = 1.85,
		whitecapMaxBlobs = 1050,
		sprayEmitterCount = 12,
		sprayThreshold = 0.5,
		sprayRate = 20,
		whitecapHeightOffset = 0.12,
		shoreFoamEnabled = true,
		shoreFoamScanSpacing = 50,
		shoreFoamRayLength = 38,
		shoreFoamMaxSegments = 130,
		shoreFoamLength = 20,
		shoreFoamWidth = 2.7,
		shoreFoamStrength = 0.82,
		shoreFoamHeightOffset = 0.14,
		visualLodNearDistance = 140,
		visualLodFarDistance = 720,
		distantSwellScale = 1.9,
		shortWaveFade = 0.1,
		visualFullRateDistance = 220,
		visualFarUpdateDistance = 560,
		visualMidUpdateEvery = 2,
		visualFarUpdateEvery = 4,
		visualBehindUpdateEvery = 6,
	},
	waves = componentsFromDegrees({
		{ wavelength = 140, amplitude = 3.2, degrees = 10, steepness = 0.4 },
		{ wavelength = 68, amplitude = 1.4, degrees = 55, steepness = 0.35 },
		{ wavelength = 30, amplitude = 0.6, degrees = 190, steepness = 0.25 },
		{ wavelength = 14, amplitude = 0.22, degrees = 300, steepness = 0.2 },
	}, STRAIT_RANDOMNESS),
}

--- Storm â€” the Strait profile scaled up. Data-only for this change; no
--- weather system hooks into this yet (see design.md Non-Goals).
local STORM_RANDOMNESS: Randomness = {
	enabled = true,
	seed = 119203,
	directionJitterDegrees = 12,
	wavelengthJitterPercent = 0.16,
	amplitudeJitterPercent = 0.22,
	phaseJitterDegrees = 180,
}

WaterProfiles.Storm = {
	name = "Storm",
	description = "Storm water: larger swell, sharper faces, and aggressive irregular chop.",
	authoring = {
		seaState = "Storm / high energy",
		dominantWave = "150 studs, 6.5 amplitude, heavy prevailing swell",
		editAdvice = "Use steepness for sharper faces; increase short-wave amplitudes for spray-like agitation.",
		colorAnchor = "Dark blue-grey water with pale storm highlights",
	},
	randomness = STORM_RANDOMNESS,
	visual = {
		baseColor = Color3.fromHex("173846"),
		surfaceColor = Color3.fromHex("285462"),
		depthColor = Color3.fromHex("071E28"),
		highlightColor = Color3.fromHex("D5DFDD"),
		detailColor = Color3.fromHex("8AA8AA"),
		surfaceTransparency = 0.3,
		surfaceReflectance = 0.16,
		rippleNormalStrength = 0.09,
		depthOffset = 4,
		foamStrength = 0.86,
		foamTileSize = 46,
		detailTileSize = 20,
		whitecapColor = Color3.fromHex("FFFFFF"),
		whitecapStrength = 0.96,
		whitecapThreshold = 0.22,
		whitecapGrid = 7,
		whitecapSpacing = 75,
		whitecapLength = 22,
		whitecapWidth = 2.1,
		foamBlobCount = 6,
		foamBlobSize = 2.25,
		whitecapMaxBlobs = 1200,
		sprayEmitterCount = 16,
		sprayThreshold = 0.42,
		sprayRate = 34,
		whitecapHeightOffset = 0.16,
		shoreFoamEnabled = true,
		shoreFoamScanSpacing = 54,
		shoreFoamRayLength = 42,
		shoreFoamMaxSegments = 145,
		shoreFoamLength = 28,
		shoreFoamWidth = 3.8,
		shoreFoamStrength = 0.94,
		shoreFoamHeightOffset = 0.18,
		visualLodNearDistance = 120,
		visualLodFarDistance = 650,
		distantSwellScale = 2.1,
		shortWaveFade = 0.08,
		visualFullRateDistance = 190,
		visualFarUpdateDistance = 500,
		visualMidUpdateEvery = 2,
		visualFarUpdateEvery = 4,
		visualBehindUpdateEvery = 6,
	},
	waves = componentsFromDegrees({
		{ wavelength = 150, amplitude = 6.5, degrees = 10, steepness = 0.55 },
		{ wavelength = 72, amplitude = 3.0, degrees = 55, steepness = 0.5 },
		{ wavelength = 32, amplitude = 1.3, degrees = 190, steepness = 0.4 },
		{ wavelength = 15, amplitude = 0.5, degrees = 300, steepness = 0.3 },
	}, STORM_RANDOMNESS),
}

-- Compatibility aliases keep existing callers stable while making
-- OceanRegions the one implementation of membership and authored handoff
-- data. Do not add region logic back to this profile module.
WaterProfiles.OceanRegions = OceanRegions.Regions
WaterProfiles.HighQualityPatches = OceanRegions.HighQualityPatches

function WaterProfiles.FindOceanRegion(x: number, z: number, gameplayOnly: boolean?): any?
	return OceanRegions.Find(x, z, gameplayOnly)
end

function WaterProfiles.IsWithinVisualHorizon(x: number, z: number): boolean
	return OceanRegions.IsWithinVisualHorizon(x, z)
end

function WaterProfiles.GetProfileForRegion(regionName: string): any
	local region = OceanRegions.Regions[regionName]
	assert(region, string.format("WaterProfiles: unknown ocean region %q", regionName))
	local profile = WaterProfiles[region.profileName]
	assert(profile, string.format("WaterProfiles: region %q has unknown profile %q", regionName, region.profileName))
	return profile
end

return WaterProfiles
