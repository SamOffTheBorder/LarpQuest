-- Surface splash profiles. Consumed by Modules/SurfaceSplash.luau, which is
-- element-agnostic: everything that makes a splash look like fire (or, later,
-- water/ice/lightning) lives here as data, never as a branch in that module.
--
-- Keyed by PROFILE, not by element. One element may want several profiles --
-- fire ships two, because "a lingering field marking a danger zone" and "a
-- scorch where the thing hit" are different visual jobs that happen to share
-- an asset. Keying by element would force one to be the default and the other
-- an override argument, which is the special-casing this catalogue exists to
-- avoid.
--
-- === Field reference ===
--
--   Asset          Dotted path under ReplicatedStorage.Assets. Resolved once,
--                  lazily, and failing soft: an unresolvable path warns once
--                  and places nothing rather than erroring mid-burst.
--   Density        Splashes per square stud of footprint. Instance count is
--                  derived from area, NOT from a fixed ring/spoke count, so a
--                  big radius is proportionally populated instead of growing
--                  without bound. Always clamped by MaxInstances.
--   MaxInstances   Hard per-burst cap, applied after Density.
--   ScaleRange     {min, max} uniform scale jitter per instance.
--   Lifetime       {min, max} seconds. IGNORED when Persistent -- a persistent
--                  burst lives until its owner goes away.
--   FadeOut        Seconds between "emitters off" and the instance being
--                  destroyed. Applies to every removal path: lifetime expiry,
--                  explicit Clear, and eviction.
--   ClimbsSurfaces Whether this profile may sit on near-vertical surfaces.
--                  Fire climbs walls; a future liquid pool might not.
--   SurfaceJitter  0..1 randomness added to the scatter's own cell jitter.
--   ParticleRateMultiplier
--                  Multiplies ParticleEmitter.Rate on each cloned splash.
--   SurfaceLight   Optional flicker ranges for SurfaceLight descendants.
--   Sound          Key into the consumer's own SFX table, or nil. This module
--                  does not own sound ids.
--   Persistent     false -> splashes self-expire on Lifetime.
--                  true  -> splashes hold until the burst is cleared, and the
--                           CALLER MUST PASS `owner` (an Instance) to Burst.
--                           The burst is torn down automatically when that
--                           owner is destroyed or removed from the world.
--
-- Adding a new element's splash is a new entry here and nothing else.

local SplashCatalog = {}

SplashCatalog.Index = {
	-- The Burn status area: the lingering field that marks the gameplay zone
	-- StatusEffectManager.SplashArea creates. Dense and long-lived because it
	-- has to read as "standing here hurts" for the whole life of the volume.
	-- Density is calibrated so the count lands NEAR the old ring-and-spoke
	-- counts at each shipping radius -- the field should read familiar, just
	-- scattered instead of gridded, rather than suddenly much denser. Derived
	-- from measurement: the old loop produced 12 / 21 / 55 instances at
	-- splashEffectRadius 12 / 20 / 30, i.e. densities of 0.106 / 0.067 / 0.078
	-- per square stud. 0.09 sits in that band.
	--
	-- An earlier 0.55 was ~7x too high and made every shipping radius saturate
	-- MaxInstances, so a 6-stud field and a 15-stud field both got 40 -- the cap
	-- alone decided the count and area-proportional density did nothing. Caught
	-- by measuring the raw-vs-capped counts rather than by looking at it.
	["Burn"] = {
		Asset = "Magic.Fire.FireSplash",
		Density = 0.09,
		-- 55 is the old loop's own count at the largest shipping radius (30), so
		-- the worst case costs no more than what it replaced -- measured at
		-- 2.953 ms / 55 instances / 110 emitters. Below that radius the density
		-- governs and the cap never binds, which is the point: count should
		-- track footprint, not be pinned by the cap at every size.
		MaxInstances = 55,
		MinInstancesPerSurface = 5,
		ScaleRange = {0.8, 1.6},
		Lifetime = {min = 4, max = 7}, -- unused while Persistent; kept for tuning
		FadeOut = 1,
		ClimbsSurfaces = true,
		SurfaceJitter = 0.1,
		ParticleRateMultiplier = 2,
		SurfaceLight = {
			Chance = 0.5,
			Brightness = {min = 4.125, max = 7.25},
			Range = {min = 15, max = 20},
			Angle = {min = 130, max = 170},
			FlickerTime = {min = 0.14, max = 0.38},
			Colors = {
				Color3.fromRGB(255, 82, 28),
				Color3.fromRGB(255, 145, 45),
				Color3.fromRGB(255, 215, 120),
			},
		},
		Sound = "FireSizzle",
		Persistent = true,
	},

	-- The detonation scorch: brief, sparse, and placed on whatever surface was
	-- actually struck -- including walls and ceilings, which no splash in this
	-- game has ever marked. Deliberately NOT persistent and deliberately much
	-- lighter than Burn: it lands alongside the Burn field AND UniversalCrater's
	-- debris on an open-ground hit, and three dense effects at one point is soup.
	--
	-- KNOWN ASSET GAP: this shares FireSplash, whose emitters are Rate = 10
	-- continuous with LightEmission = 1.0 and Brightness = 10 -- a glowing
	-- flame, which reads as "this is burning" rather than "this burned". No
	-- scorch/char/soot decal exists anywhere in ReplicatedStorage.Assets to
	-- reuse (surveyed: all 49 Decal/Texture instances are ice, GUI, or
	-- footprints). A proper FireScorch asset is specced in the change's task
	-- 9.7; adopting it is a one-line swap of Asset below.
	-- Sparser than Burn on purpose: a scorch is a mark, not a field, and on an
	-- open-ground hit it lands alongside the Burn field AND UniversalCrater's
	-- debris. 0.06 gives ~4 at the 5-stud Fireball radius and ~12 at Purple's
	-- 8-stud one, so the bigger blast reads bigger without either saturating.
	["FireImpact"] = {
		Asset = "Magic.Fire.FireSplash",
		Density = 0.06,
		MaxInstances = 18,
		MinInstancesPerSurface = 4,
		ScaleRange = {0.5, 1.1},
		Lifetime = {min = 4, max = 6},
		FadeOut = 1.5,
		ClimbsSurfaces = true,
		SurfaceJitter = 0.12,
		ParticleRateMultiplier = 2,
		SurfaceLight = {
			Chance = 0.5,
			Brightness = {min = 4.95, max = 10.45},
			Range = {min = 22, max = 38.5},
			Angle = {min = 120, max = 170},
			FlickerTime = {min = 0.12, max = 0.32},
			Colors = {
				Color3.fromRGB(255, 75, 22),
				Color3.fromRGB(255, 150, 48),
				Color3.fromRGB(255, 225, 135),
			},
		},
		Sound = nil, -- the impact already carries its own SFX
		Persistent = false,
	},
}

return SplashCatalog
