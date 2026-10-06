-- Surface splash: scatters elemental surface decoration over arbitrary
-- geometry. Element-agnostic -- if this module ever needs to know the word
-- "fire" or "Burn", it has been built wrong (same discipline StructureManager
-- holds about "fortress"/"Roxy"). Everything element-specific is a profile in
-- Index/SplashCatalog.luau.
--
-- Replaces three ad-hoc copies of the same polar-grid raycast loop (one live in
-- Replicator/Misc/StatusEffects.luau, two commented out in Replicator/Magic/
-- Fire.luau). Those had two structural flaws this module exists to fix:
--
--   1. A fixed ring x spoke lattice with a CONSTANT angular step, so every ring
--      aligned radially and the eye read the grid immediately. Measured at
--      splashEffectRadius 30: exactly 5 distinct radii x 11 distinct angles at
--      a constant 32.73deg. Fireball's own radius 12 was 2 rings of 6 at 60deg
--      -- a hexagon, twice.
--   2. A ray cast STRAIGHT DOWN from above each sample, which describes a
--      heightfield, not a surface. Measured: on a slope 12 of 55 rays missed
--      entirely (22% of the effect silently absent) and the rest smeared over
--      12.3 studs of height; beside a 42-stud vertical trunk, 0 of 12 rays hit
--      a vertical face -- wall marking was impossible by construction.
--
-- VFX render client-side, per the project's core design rule. Nothing here is
-- ever called on the server.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")
local TweenService = game:GetService("TweenService")

local SplashCatalog = require(ReplicatedStorage.Modules.Index.SplashCatalog)
local SurfaceResolver = require(ReplicatedStorage.Modules.SurfaceResolver)

local SurfaceSplash = {}

-- ===== Tuning =====

local CONSTANTS = {
	-- Ceiling across ALL live bursts on this client. On overflow the oldest
	-- INSTANCES are evicted -- irrespective of which burst owns them, persistent
	-- bursts included -- so a stale field can never pin the budget and starve a
	-- fresh explosion. A new burst always places.
	--
	-- Sized from measurement against one specific failure: a Burn field being
	-- evicted while its gameplay volume is still live and still damaging
	-- players. A zone that keeps hurting you after its warning has faded is the
	-- failure here that actually costs someone a fight, so the ceiling is set to
	-- outlast a zone rather than to be as small as possible.
	--
	-- A Fireball impact costs 14 instances (Fireball's own r6 Burn field = 10,
	-- plus an r5 FireImpact scorch = 4). A Burn zone's server-side SplashLife is
	-- 10s, and a sustained trade lands an impact roughly every 0.4s -- so a zone
	-- must survive ~25 impacts to live out its full duration. 360 / 14 = exactly
	-- 25. The previous 220 held only 15, evicting fields at ~6s of their 10s
	-- life.
	--
	-- Not raised further: cost is render-side, 2 always-on ParticleEmitters per
	-- splash, so 360 standing is 720 emitters worst case. Placement itself does
	-- NOT scale with standing population -- measured 3.14 ms with an empty
	-- registry vs 3.29 ms with 220 unrelated parts in workspace.FX, i.e. the
	-- drift is Roblox instance overhead, not this module's bookkeeping (clearing
	-- 220 instances takes 0.97 ms).
	GLOBAL_MAX_INSTANCES = 360,

	-- How far past a sample point the outward probe reaches. Small: the sample
	-- is already at the intended position, this is just tolerance for landing on
	-- the far side of a surface.
	PROBE_OVERSHOOT = 3,

	-- Cap on the fallback downward ray. Past this, a sample places nothing
	-- rather than painting a floor the blast never reached (a ledge or pit
	-- edge). The old code's equivalent was a hard 15 with no fallback at all.
	MAX_DROP = 14,

	-- Dot of surface normal against world up, below which a surface counts as
	-- "vertical" and is only used by profiles with ClimbsSurfaces.
	CLIMB_NORMAL_THRESHOLD = 0.4,

	-- How far above a sample to look for a ceiling before falling back to the
	-- drop probe. Deliberately short: a blast marks the overhang it went off
	-- under, not a roof three storeys up.
	MAX_CEILING_REACH = 6,

	-- Depth of the surface-guided probe used when an impact supplies the struck
	-- normal. This follows the struck plane into a wall/slope/ceiling instead
	-- of searching for a floor.
	NORMAL_PROBE_REACH = 12,
	-- Minimum similarity for staying directly on the anchor face. Sharper
	-- changes are handled by the explicit corner-wrap probe below.
	SURFACE_CONTINUITY_DOT = 0.6,
	CORNER_NORMAL_MAX_DOT = 0.35,
	CORNER_FACE_DOT = 0.75,

	GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5)), -- ~137.507deg
}

SurfaceSplash.CONSTANTS = CONSTANTS

-- ===== Asset resolution =====

-- Dotted path under ReplicatedStorage.Assets, resolved lazily and cached.
-- Fails soft: warns once per bad path and returns nil, so an authoring typo is
-- a missing effect rather than an error thrown mid-burst.
local assetCache = {}
local warnedAssets = {}

local function resolveAsset(path)
	if assetCache[path] ~= nil then
		return assetCache[path] or nil
	end

	local node = ReplicatedStorage:FindFirstChild("Assets")
	if node then
		for segment in string.gmatch(path, "[^%.]+") do
			node = node:FindFirstChild(segment)
			if not node then break end
		end
	end

	if not node then
		if not warnedAssets[path] then
			warnedAssets[path] = true
			warn(("[SurfaceSplash] asset not found: Assets.%s -- profile will place nothing"):format(path))
		end
		assetCache[path] = false
		return nil
	end

	assetCache[path] = node
	return node
end

-- ===== Live instance registry =====

-- Every live splash on this client, oldest first. Held as a sparse map plus a
-- moving head/tail rather than a dense array: eviction always takes the oldest,
-- and `table.remove(t, 1)` shifts the whole array on every single eviction.
-- With a moving head, evicting is O(1) and so is removing a known record.
--
-- `liveCount` is tracked rather than derived, since #liveSplashes is meaningless
-- on a sparse table.
local liveSplashes = {}
local liveHead = 1 -- oldest slot still possibly occupied
local liveTail = 0 -- most recently inserted slot
local liveCount = 0

local bursts = {}
local nextBurstId = 0

-- A burst is done once every record it owns has retired. Freeing it here is what
-- keeps `bursts` from growing without bound: non-persistent bursts are never
-- explicitly Cleared by anyone, so without this every Fireball impact would
-- leave a permanent entry for the rest of the session.
local function releaseIfDrained(burstId)
	local burst = bursts[burstId]
	if not burst or burst.persistent then return end

	burst.pending -= 1
	if burst.pending <= 0 then
		for _, connection in ipairs(burst.connections) do
			connection:Disconnect()
		end
		bursts[burstId] = nil
	end
end

local function removeFromLive(record)
	if record.slot and liveSplashes[record.slot] then
		liveSplashes[record.slot] = nil
		record.slot = nil
		liveCount -= 1
	end
end

local function retire(record, fadeOut)
	if record.retired then return end
	record.retired = true

	removeFromLive(record)

	local part = record.part
	if part and part.Parent then
		part:SetAttribute("SurfaceSplashRetiring", true)
		for _, descendant in ipairs(part:GetDescendants()) do
			if descendant:IsA("ParticleEmitter") then
				descendant.Enabled = false
			elseif descendant:IsA("SurfaceLight") then
				TweenService:Create(descendant, TweenInfo.new(fadeOut or 1, Enum.EasingStyle.Sine), {
					Brightness = 0,
					Range = 0,
				}):Play()
			end
		end

		-- Never an instant Destroy, on any path -- lifetime expiry, explicit
		-- Clear, and eviction all fade, so a splash leaving never pops.
		Debris:AddItem(part, fadeOut or 1)
	end

	releaseIfDrained(record.burstId)
end

local function animateSurfaceLights(part, profile, rng)
	local config = profile.SurfaceLight
	if not config then return end

	for _, descendant in ipairs(part:GetDescendants()) do
		if descendant:IsA("SurfaceLight") then
			if rng:NextNumber() > (config.Chance or 1) then
				descendant.Enabled = false
				continue
			end

			descendant.Enabled = true
			local lightRng = Random.new(rng:NextInteger(1, 1000000000))
			task.spawn(function()
				while part.Parent and not part:GetAttribute("SurfaceSplashRetiring") do
					local duration = lightRng:NextNumber(config.FlickerTime.min, config.FlickerTime.max)
					local colors = config.Colors
					local targetColor = colors[lightRng:NextInteger(1, #colors)]
					local tween = TweenService:Create(descendant, TweenInfo.new(duration, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), {
						Brightness = lightRng:NextNumber(config.Brightness.min, config.Brightness.max),
						Range = lightRng:NextNumber(config.Range.min, config.Range.max),
						Angle = lightRng:NextNumber(config.Angle.min, config.Angle.max),
						Color = targetColor,
					})
					tween:Play()
					tween.Completed:Wait()
				end
			end)
		end
	end
end

local function trackLive(record)
	liveTail += 1
	record.slot = liveTail
	liveSplashes[liveTail] = record
	liveCount += 1
end

local function evictOldest(count)
	local evicted = 0
	while evicted < count and liveHead <= liveTail do
		local oldest = liveSplashes[liveHead]
		liveHead += 1
		if oldest then
			local burst = bursts[oldest.burstId]
			retire(oldest, burst and burst.fadeOut or 1)
			evicted += 1
		end
	end
end

-- ===== Scatter (design Decision 1) =====

-- Jittered golden-angle (Vogel) sampling. The golden angle is irrational by
-- construction, so successive samples never align into spokes at ANY count --
-- which is exactly the property the old constant ANGLE_STEP lacked. sqrt on the
-- radius term keeps area density even instead of crowding the centre. Each
-- sample is then jittered inside its own cell, giving blue-noise-like evenness
-- at fixed, predictable cost (exactly n samples, no rejection sampling).
local function generateScatter(count, radius, jitter, rng)
	local samples = table.create(count)
	local angularJitter = CONSTANTS.GOLDEN_ANGLE * jitter

	for i = 1, count do
		local angle = i * CONSTANTS.GOLDEN_ANGLE + rng:NextNumber(-angularJitter, angularJitter)
		local normalized = (i - 0.5 + rng:NextNumber(-0.5, 0.5) * jitter) / count
		normalized = math.clamp(normalized, 0, 1)
		local sampleRadius = radius * math.sqrt(normalized)

		samples[i] = Vector3.new(math.cos(angle) * sampleRadius, 0, math.sin(angle) * sampleRadius)
	end

	return samples
end

-- ===== Surface probing (design Decision 2) =====

local probeParams = RaycastParams.new()
probeParams.FilterType = Enum.RaycastFilterType.Include
do
	local include = {}
	local map = workspace:FindFirstChild("Map")
	if map then table.insert(include, map) end
	table.insert(include, workspace.Terrain)
	probeParams.FilterDescendantsInstances = include
end

-- Finds real geometry for one sample, in any orientation.
--
-- 1. Probe OUTWARD from the burst origin toward the sample. This is the
--    physically-correct query: it finds what the blast would actually have
--    painted, catches walls and near faces, and naturally shadows geometry
--    behind cover. The old downward-only ray could never do this.
-- 2. Fall back to a capped DOWNWARD ray for samples that reach open air, so a
--    floor just past a ledge still gets marked -- but only within MAX_DROP.
-- 3. Otherwise place nothing. A sample with no surface is correct absence.
--
-- BACK-FACE REJECTION: a burst origin can legitimately sit slightly INSIDE
-- geometry -- a projectile raycast resolves a hair past the surface, or a blast
-- goes off flush against a slope. The outward ray then starts inside the solid
-- and can hit its INTERIOR, whose normal faces the same way the ray travels.
-- Placing on that buries the splash inside the ground. A normal pointing along
-- the ray direction is by definition a back-face, so it is rejected and the
-- drop ray resolves the real surface instead.
--
-- Carries a sample around a single sharp edge. The tangent ray locates the
-- neighboring face, then the distance beyond that edge is transferred onto
-- the neighbor in either possible direction. Only a real, continuous face is
-- accepted, so corners work without painting unrelated geometry behind them.
-- Deliberately NOT rejected: a downward-facing normal that is a genuine
-- front-face -- the underside of an overhang or a ceiling. Verified live at a
-- site where the origin sat in a gap beneath overhanging Union geometry: the
-- outward probe correctly returned normal (-0.70, -0.71, 0) with the ray
-- travelling (0.95, 0, 0.32), dot = -0.664, a true front-face. Those splashes
-- conform to the ceiling above them, which is right. Only the ray-aligned case
-- is wrong, which is exactly what the dot-product sign distinguishes.
local function probeSurface(origin, samplePoint, climbs, anchorNormal)
	-- Impact bursts know the surface that was actually struck. Projecting their
	-- samples into that surface and probing along its normal keeps the effect on
	-- the struck plane (including slopes, walls, and undersides) without falling
	-- through to a lower floor.
	if anchorNormal then
		return SurfaceResolver.Resolve(origin, samplePoint, anchorNormal, probeParams, {
			ClimbsSurfaces = climbs,
			ClimbNormalThreshold = CONSTANTS.CLIMB_NORMAL_THRESHOLD,
			ContinuityDot = CONSTANTS.SURFACE_CONTINUITY_DOT,
		})
	end

	local toSample = samplePoint - origin
	local distance = toSample.Magnitude

	if distance > 0.01 then
		local unit = toSample.Unit
		local direction = unit * (distance + CONSTANTS.PROBE_OVERSHOOT)
		local hit = workspace:Raycast(origin, direction, probeParams)
		if hit and hit.Normal:Dot(unit) < 0 then
			local isVertical = math.abs(hit.Normal.Y) < CONSTANTS.CLIMB_NORMAL_THRESHOLD
			if not isVertical or climbs then
				return hit
			end
			-- A non-climbing profile that hit a wall stops here rather than
			-- dropping through it: the wall is genuinely in the way, so painting
			-- the floor behind it would be wrong.
			return nil
		end
	end

	-- CEILING probe, before the drop probe. A burst detonating just under an
	-- overhang has samples that reach open air sideways, so the outward ray
	-- misses -- but the surface it should mark is directly ABOVE them.
	--
	-- This must come first, because the drop probe below starts
	-- PROBE_OVERSHOOT studs ABOVE the sample: under a low ceiling that start
	-- point is above the ceiling, so the downward ray lands on the slab's TOP
	-- face and the splash appears on the far side of the very thing it was
	-- meant to mark. Caught live -- a burst 0.4 studs under a slab put all 12
	-- splashes on top of it, Up = (0, 1, 0), on the surface a player can't even
	-- see. Only profiles that climb take ceilings; a liquid pool has no
	-- business on one.
	if climbs then
		local ceiling = workspace:Raycast(samplePoint, Vector3.new(0, CONSTANTS.MAX_CEILING_REACH, 0), probeParams)
		if ceiling and ceiling.Normal.Y < 0 then
			return ceiling
		end
	end

	-- Same back-face rejection as above: a downward ray beginning inside a solid
	-- would otherwise return an upward-facing interior face and bury the splash.
	-- Starting PROBE_OVERSHOOT above the sample already clears most of it; this
	-- covers the rest.
	local dropStart = samplePoint + Vector3.new(0, CONSTANTS.PROBE_OVERSHOOT, 0)
	local drop = workspace:Raycast(dropStart, Vector3.new(0, -(CONSTANTS.MAX_DROP + CONSTANTS.PROBE_OVERSHOOT), 0), probeParams)
	if drop and drop.Normal.Y > 0 then
		local isVertical = math.abs(drop.Normal.Y) < CONSTANTS.CLIMB_NORMAL_THRESHOLD
		if not isVertical or climbs then
			return drop
		end
	end

	return nil
end

-- Orientation from the hit normal ALONE.
--
-- ROOT CAUSE this replaces: the old code built
--   CFrame.new(pos, (pos + normal) * 1.2)
-- The `* 1.2` scales a world-space POINT, not a direction, so the look-target
-- drifted with distance from the world origin. Measured on 55 real instances on
-- identical flat ground (normal (0,1,0)): every one came out UpVector.Y = 0.994
-- instead of 1.0 -- each splash tilted ~6deg off the surface it sat on -- with
-- LookVector drifting between neighbours. Far from origin it degenerated
-- entirely (LookVector collapsed toward the world X axis).
--
-- Building an explicit orthonormal basis from the normal is position-independent
-- by construction: identical surfaces give identical orientation anywhere.
local function tangentBasis(normal)
	local reference = math.abs(normal.Y) > 0.99 and Vector3.new(1, 0, 0) or Vector3.new(0, 1, 0)
	local right = normal:Cross(reference)
	if right.Magnitude < 1e-4 then
		right = normal:Cross(Vector3.new(0, 0, 1))
	end
	right = right.Unit
	return right, right:Cross(normal).Unit
end

local function orientationFor(position, normal, spin)
	local right, forward = tangentBasis(normal)

	-- fromMatrix's third axis is the part's UP, so the splash lies flat against
	-- the surface. Spin is about that normal, so rotation jitter never tips it.
	return CFrame.fromMatrix(position, right, normal, forward) * CFrame.Angles(0, spin, 0)
end

-- ===== Public API =====

-- origin      world point the burst radiates from (the true impact point)
-- radius      footprint radius in studs
-- profileName key into SplashCatalog.Index
-- options     optional: {
--               owner  = Instance  -- REQUIRED for Persistent profiles
--               normal = Vector3   -- struck surface, for impact bursts
--               parent = Instance  -- defaults to workspace.FX
--             }
--
-- Returns a handle for Clear, or nil if nothing was placed. Safe to call with
-- an unknown profile, a missing asset, or nothing standing -- all are no-ops.
function SurfaceSplash.Burst(origin, radius, profileName, options)
	options = options or {}

	local profile = SplashCatalog.Index[profileName]
	if not profile then return nil end
	if not origin or not radius or radius <= 0 then return nil end

	local template = resolveAsset(profile.Asset)
	if not template then return nil end

	-- A persistent burst with an owner that is already gone must not linger
	-- forever waiting for a Destroying signal that will never fire.
	local owner = options.owner
	if profile.Persistent and (not owner or not owner.Parent) then
		return nil
	end

	local area = math.pi * radius * radius
	local count = math.clamp(
		math.floor(area * (profile.Density or 0.4)),
		1,
		profile.MaxInstances or 30
	)

	local rng = Random.new()
	local parent = options.parent or workspace:FindFirstChild("FX") or workspace

	nextBurstId += 1
	local burstId = nextBurstId
	local burst = {
		id = burstId,
		records = {},
		persistent = profile.Persistent or false,
		fadeOut = profile.FadeOut or 1,
		connections = {},
	}

	local scaleMin, scaleMax = 1, 1
	if profile.ScaleRange then
		scaleMin, scaleMax = profile.ScaleRange[1], profile.ScaleRange[2]
	end

	local climbs = profile.ClimbsSurfaces ~= false
	local anchorNormal
	if typeof(options.normal) == "Vector3" and options.normal.Magnitude > 1e-4 then
		anchorNormal = options.normal.Unit
	end
	local surfaceRight, surfaceForward
	local surfacePatches
	if anchorNormal then
		surfaceRight, surfaceForward = tangentBasis(anchorNormal)
		surfacePatches = SurfaceResolver.Discover(origin, anchorNormal, radius, probeParams, {
			ClimbsSurfaces = climbs,
			ClimbNormalThreshold = CONSTANTS.CLIMB_NORMAL_THRESHOLD,
			MaxPatches = 8,
		})
	end

	-- Generate a complete local scatter for each discovered surface instead of
	-- slicing one small scatter between every wall/slope/floor. The old split is
	-- why multi-surface impacts looked like a few unrelated flame cards.
	local placements = {}
	if surfacePatches and #surfacePatches > 0 then
		local minimumPerSurface = profile.MinInstancesPerSurface or 4
		count = math.min(
			profile.MaxInstances or 30,
			math.max(count, #surfacePatches * minimumPerSurface)
		)
		local basePerPatch = math.floor(count / #surfacePatches)
		local remainder = count % #surfacePatches

		for patchIndex, patch in ipairs(surfacePatches) do
			local patchCount = basePerPatch + (patchIndex <= remainder and 1 or 0)
			if patchCount > 0 and patch.AvailableRadius > 0.1 then
				for _, offset in ipairs(generateScatter(
					patchCount,
					patch.AvailableRadius,
					profile.SurfaceJitter or 0.15,
					rng
				)) do
					table.insert(placements, {patch = patch, offset = offset})
				end
			end
		end
	else
		for _, offset in ipairs(generateScatter(count, radius, profile.SurfaceJitter or 0.15, rng)) do
			table.insert(placements, {offset = offset})
		end
	end

	for _, placement in ipairs(placements) do
		local offset = placement.offset
		local samplePoint = origin + offset
		local hit
		if placement.patch then
			local patch = placement.patch
			samplePoint = patch.Center
				+ patch.Right * offset.X
				+ patch.Forward * offset.Z
			hit = SurfaceResolver.ProbePatch(patch, samplePoint, probeParams, {
				ClimbsSurfaces = climbs,
				ClimbNormalThreshold = CONSTANTS.CLIMB_NORMAL_THRESHOLD,
			})
		elseif anchorNormal then
			-- The old implementation ignored options.normal and always generated a
			-- world-XZ disc, so a wall/ceiling impact had no samples on its face.
			samplePoint = origin + surfaceRight * offset.X + surfaceForward * offset.Z
			hit = probeSurface(origin, samplePoint, climbs, anchorNormal)
		else
			hit = probeSurface(origin, samplePoint, climbs, anchorNormal)
		end
		if hit then
			local part = template:Clone()
			local scale = rng:NextNumber(scaleMin, scaleMax)

			part.Size = template.Size * scale
			-- Keep the emitter-bearing part just outside the surface. Centering a
			-- thin part exactly on a wall embeds half of it and lets the wall
			-- occlude the fire entirely.
			local placementPosition = hit.Position + hit.Normal * (part.Size.Y * 0.5 + 0.02)
			part.CFrame = orientationFor(placementPosition, hit.Normal, rng:NextNumber(0, math.pi * 2))
			part.Anchored = true
			part.CanCollide = false
			part.CanQuery = false
			part.CanTouch = false

			for _, descendant in ipairs(part:GetDescendants()) do
				if descendant:IsA("ParticleEmitter") then
					descendant.Rate = descendant.Rate * (profile.ParticleRateMultiplier or 1)
					descendant.Enabled = true
				end
			end

			part.Parent = parent
			animateSurfaceLights(part, profile, rng)

			local record = {part = part, burstId = burstId, retired = false}
			table.insert(burst.records, record)
			trackLive(record)

			-- Non-persistent splashes expire individually within the profile's
			-- range, so a patch dies out raggedly rather than vanishing as a
			-- block. Persistent ones hold until the burst is cleared.
			-- `retire` handles the live-registry removal and the burst's own
			-- release, so this only has to schedule it.
			if not profile.Persistent then
				local lifetime = profile.Lifetime
					and rng:NextNumber(profile.Lifetime.min, profile.Lifetime.max)
					or 3
				task.delay(lifetime, function()
					retire(record, burst.fadeOut)
				end)
			end
		end
	end

	if #burst.records == 0 then
		return nil
	end

	-- Every record this burst owns has to retire before the burst frees itself.
	burst.pending = #burst.records
	bursts[burstId] = burst

	-- liveCount, not #liveSplashes: the registry is sparse (see its comment), so
	-- the length operator is undefined there.
	local overflow = liveCount - CONSTANTS.GLOBAL_MAX_INSTANCES
	if overflow > 0 then
		evictOldest(overflow)
	end

	-- Owner binding (design Decision 4). The module treats `owner` as an opaque
	-- lifetime reference: it watches for the owner going away and never reads
	-- its properties or asks what it represents. Both signals are needed --
	-- Destroying covers :Destroy(), AncestryChanged covers reparent-to-nil,
	-- which does NOT fire Destroying.
	if profile.Persistent and owner then
		table.insert(burst.connections, owner.Destroying:Connect(function()
			SurfaceSplash.Clear(burstId)
		end))
		table.insert(burst.connections, owner.AncestryChanged:Connect(function(_, newParent)
			if not newParent then
				SurfaceSplash.Clear(burstId)
			end
		end))
	end

	return burstId
end

-- Removes exactly this burst's splashes, through the fade path, and nothing
-- else. Idempotent and safe on an unknown or already-cleared handle.
function SurfaceSplash.Clear(handle)
	local burst = bursts[handle]
	if not burst then return end

	-- Dropped from the registry FIRST so the owner connections below can't
	-- re-enter this on their way out, and so retire()'s own release path finds
	-- nothing to do -- this function owns the teardown from here.
	bursts[handle] = nil

	for _, connection in ipairs(burst.connections) do
		connection:Disconnect()
	end

	for _, record in ipairs(burst.records) do
		retire(record, burst.fadeOut)
	end
end

-- Diagnostics for the change's verification tasks. Not part of the effect path.
function SurfaceSplash.Debug()
	local burstCount = 0
	for _ in pairs(bursts) do burstCount += 1 end
	return {
		-- Tracked, not derived: the live registry is sparse, so # is undefined.
		liveInstances = liveCount,
		liveBursts = burstCount,
		ceiling = CONSTANTS.GLOBAL_MAX_INSTANCES,
	}
end

return SurfaceSplash
