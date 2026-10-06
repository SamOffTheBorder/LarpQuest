-- Server-side builder + rise animation for Earth Fortress's dome variant.
--
-- This runs on the SERVER, unlike most VFX in this codebase. The dome is not
-- decoration: it is a physical structure that occludes line-of-sight, blocks
-- movement, and carries per-panel HP. Every player has to see the same dome in
-- the same place as the collision geometry, and the panels that visually break
-- must be the panels that actually died -- so the authored art IS the
-- structure here, not a client-side shell drawn over hidden boxes.
--
-- Template: ReplicatedStorage.Assets.Magic.Earth.EarthFortressDome (the
-- authored DB6_Blend_60deg dome). 16 radial Segments of 5 stacked rings (R1 at
-- ground, up to R5 at the apex) plus a solid Crown, and a mirrored lower shell
-- (R1_Lo..R5_Lo + Crown_Lo) completing it into a full sphere.
--
-- Each SEGMENT is one HP panel -- the art's own radial divisions are the damage
-- divisions, so a destroyed panel removes a full floor-to-apex wedge and opens
-- a real gap someone can walk through. The Crown rides along with the segments
-- rather than being its own panel; a floating cap left hanging over a fully
-- breached dome would read as broken geometry.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local TEMPLATE = ReplicatedStorage.Assets.Magic.Earth.EarthFortressDome

-- The template is a full SPHERE: the authored upper shell (R1..R5 + Crown) plus
-- a mirrored lower shell (R1_Lo..R5_Lo + Crown_Lo) reflected through the
-- sphere's centre. The lower shell is buried under the floor in normal play --
-- it exists so the dome still reads as solid when cast on a slope, a ledge, or
-- anywhere the ground cuts above the seam, where a bare hemisphere would show
-- its hollow underside.
--
-- Every part still animates by RING INDEX, counted from the bottom of the
-- sphere up, so the rise reads as one continuous screw from the lowest buried
-- ring to the crown. The _Lo rings are numbered in reverse (Crown_Lo is the
-- lowest point of the sphere, R1_Lo sits just under the equator).
local RING_INDEX = {
	Crown_Lo = 1,
	R5_Lo = 2, R4_Lo = 3, R3_Lo = 4, R2_Lo = 5, R1_Lo = 6,
	R1 = 7, R2 = 8, R3 = 9, R4 = 10, R5 = 11,
}
local RING_COUNT = 12 -- 11 named rings + the Crown, which animates as ring 12
local DEFAULT_RING_INDEX = RING_INDEX.R1 -- unknown parts ride with the ground ring

-- Rise/twist shape. Every part starts sunk below the floor and wound backwards
-- around the dome's vertical axis, then unwinds into its rest pose. Upper rings
-- start deeper and further wound, so the dome screws itself up out of the
-- ground rather than lifting as one rigid piece.
local SINK_BASE = 16 -- studs the base ring starts below its rest position
local SINK_TOP_MULT = 2 -- crown starts this much deeper again
local TWIST = math.rad(150) -- total wind-back at the crown
local TWIST_BASE_FRAC = 0.35 -- base ring still twists this fraction of TWIST
local STAGGER = 0.35 -- fraction of the rise each ring lags behind the one below
local GROUND_BITE = 0.6 -- studs the base ring sinks below the cast point, hiding the ground seam
-- Height above the ground seam where the lower (R1) band ends and the upper
-- (R2..R5) arc begins, matching the authored art's own R1/R2 boundary. Only
-- used to place parts whose names aren't in RING_INDEX -- see bandOf.
local BAND_SPLIT_HEIGHT = 10.22

local EarthFortressDomeVFX = {}

-- Per-ring start offset from a part's rest CFrame. `axisPoint` is the pivot the
-- dome unwinds around: the dome's center at GROUND level, not at its
-- bounding-box center -- twisting about the center would swing the base ring
-- sideways through the floor instead of spinning it in place.
local function startCFrameFor(restCFrame, ringFraction, axisPoint)
	local sink = SINK_BASE * (1 + (SINK_TOP_MULT - 1) * ringFraction)
	local yaw = TWIST * (TWIST_BASE_FRAC + (1 - TWIST_BASE_FRAC) * ringFraction)
	local unwind = CFrame.new(axisPoint) * CFrame.Angles(0, yaw, 0) * CFrame.new(-axisPoint)
	return unwind * (restCFrame + Vector3.new(0, -sink, 0))
end

-- Builds the dome at `groundPosition`, scaled so its outer ring sits at
-- `targetRadius`, already posed at the sunk/wound START pose so it can be
-- parented without a one-frame flash of the finished dome.
--
-- Returns (model, segments, entries, crownParts):
--   segments -- array of {parts = {BasePart}, index = n}, one per wedge, sorted
--               in ring order so adjacency can be built straight off it
--   entries  -- flat per-part animation records the rise driver interpolates
function EarthFortressDomeVFX.build(groundPosition, targetRadius, parent, facingDirection)
	local model = TEMPLATE:Clone()
	model.Name = "EarthFortressDome"

	-- Measured off the clone at its OWN current scale rather than a hardcoded
	-- constant -- the authored template's Model.Scale is whatever the artist
	-- left it at in ReplicatedStorage (it has been re-scaled there before,
	-- which silently broke a fixed-radius version of this). ScaleTo takes an
	-- absolute target scale, so the factor needed is targetRadius relative to
	-- the radius this clone ALREADY has, not relative to some fixed number.
	local currentRadius = 0
	local currentCenter = model:GetBoundingBox().Position
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			local horizontal = Vector3.new(descendant.Position.X - currentCenter.X, 0, descendant.Position.Z - currentCenter.Z)
			currentRadius = math.max(currentRadius, horizontal.Magnitude)
		end
	end

	model:ScaleTo(model:GetScale() * (targetRadius / currentRadius))

	-- Seat by the lowest part of the UPPER shell only. The template is a full
	-- sphere, so its true lowest point is the bottom of the buried half -- seating
	-- on that would float the whole dome a full radius into the air. The lower
	-- shell is meant to hang below the floor, so it is excluded from the
	-- measurement entirely and simply follows wherever the upper shell lands.
	-- GROUND_BITE then sinks it slightly so the base ring bites into the floor.
	local lowestOffset = math.huge
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") and not descendant.Name:match("_Lo$") then
			lowestOffset = math.min(lowestOffset, descendant.Position.Y - descendant.Size.Y / 2)
		end
	end

	local currentPivot = model:GetPivot()
	model:PivotTo(currentPivot + Vector3.new(
		groundPosition.X - currentPivot.Position.X,
		(groundPosition.Y - GROUND_BITE) - lowestOffset,
		groundPosition.Z - currentPivot.Position.Z
	))

	-- Spins the WHOLE dome about its vertical axis so wedge 1 (the segment the
	-- ring-order sort below assigns the lowest angle) always ends up facing
	-- `facingDirection` -- the caster's aim direction at cast time -- instead
	-- of landing at whatever arbitrary world angle the authored template
	-- happened to clone in at. Bug report: "the exit/entrance needs to be in
	-- front of where the player casts it, always" -- previously the ring's
	-- orientation in world space had nothing to do with which way the caster
	-- was looking, so which wedge ended up in front of them was chance.
	--
	-- Rotating here, BEFORE the angle-sort pass below reads each wedge's
	-- pivot position, is what makes wedge 1 land in front rather than just
	-- changing which wedge gets called "1" after the fact -- the sort measures
	-- world angle, so the ring itself has to actually be spun.
	--
	-- Falls back to no rotation (the template's original clone orientation) if
	-- the caller has no facing to give -- keeps this function usable from
	-- anywhere that doesn't care, rather than forcing every call site to
	-- fabricate a direction.
	if facingDirection and facingDirection.Magnitude > 0 then
		local flatFacing = Vector3.new(facingDirection.X, 0, facingDirection.Z)
		if flatFacing.Magnitude > 0 then
			local targetAngle = math.atan2(flatFacing.Unit.Z, flatFacing.Unit.X)

			-- Picks the wedge whose CURRENT angle is closest to targetAngle (not
			-- "whichever wedge has the numerically lowest atan2 value" -- atan2
			-- wraps at +-180 deg, so that would just find whichever wedge
			-- happens to sit nearest the wrap seam, unrelated to targetAngle, and
			-- silently rotate the WRONG wedge into place). Angular distance is
			-- measured through the wrap ((delta + 180) % 360 - 180) so a wedge at
			-- e.g. 179 deg correctly reads as close to a target of -179 deg.
			local bestDelta, nearestAngle, nearestChild
			for _, child in ipairs(model:GetChildren()) do
				if child:IsA("Model") then
					local pivot = child:GetPivot().Position
					local angle = math.atan2(pivot.Z - groundPosition.Z, pivot.X - groundPosition.X)
					local delta = math.abs((angle - targetAngle + math.pi) % (2 * math.pi) - math.pi)
					if not bestDelta or delta < bestDelta then
						bestDelta, nearestAngle, nearestChild = delta, angle, child
					end
				end
			end

			if nearestAngle then
				-- Negated: CFrame.Angles(0, y, 0) spins a +Y rotation using Roblox's
				-- left-handed convention, which turns a point the OPPOSITE way from
				-- what atan2(Z, X) (used both here and by the ring-order sort) calls
				-- a positive angle change. Verified in isolation: rotating a part
				-- at world angle 0 by CFrame.Angles(0, math.rad(90), 0) about an
				-- external pivot moved it to atan2-angle -90, not +90. Without the
				-- negation this spun the dome to the mirror of the caster's facing.
				local spin = -(targetAngle - nearestAngle)
				model:PivotTo(CFrame.new(groundPosition) * CFrame.Angles(0, spin, 0)
					* CFrame.new(-groundPosition) * model:GetPivot())
			end
		end
	end

	local axisPoint = groundPosition
	local entries = {}
	local segments = {}
	local crownParts = {}

	local function record(part, ringIndex)
		local rest = part.CFrame
		local ringFraction = (ringIndex - 1) / (RING_COUNT - 1)
		local startCFrame = startCFrameFor(rest, ringFraction, axisPoint)

		part.Anchored = true
		part.CanCollide = true
		-- Asserted explicitly, not inherited (design.md Decision 7 / spec "Panel
		-- parts are asserted queryable at build time") -- damage + line-of-sight
		-- resolve against these directly, and a part that isn't queryable is
		-- silently immune to every structure raycast with no error anywhere.
		part.CanQuery = true
		part.CFrame = startCFrame
		pcall(function() part.CollisionGroup = "Structure" end)

		table.insert(entries, {
			part = part,
			start = startCFrame,
			rest = rest,
			ringFraction = ringFraction,
		})
	end

	-- Sorted by angle around the dome so `segments[i]` and `segments[i + 1]` are
	-- genuinely adjacent wedges. Clone order off the template is arbitrary
	-- (Segment15 comes first in the source), so relying on it for adjacency
	-- would wire splash damage between wedges on opposite sides of the dome.
	local segmentModels = {}
	for _, child in ipairs(model:GetChildren()) do
		if child:IsA("Model") then
			local pivot = child:GetPivot().Position
			local angle = math.atan2(pivot.Z - groundPosition.Z, pivot.X - groundPosition.X)
			table.insert(segmentModels, {model = child, angle = angle})
		elseif child:IsA("BasePart") then
			table.insert(crownParts, child) -- the Crown cap
		end
	end
	table.sort(segmentModels, function(a, b) return a.angle < b.angle end)

	-- Each radial wedge splits into TWO independently-destructible bands rather
	-- than being one floor-to-apex HP panel (bug report: "the segment should run
	-- all the way to the ground from the top, but if I break the bottom, only
	-- the bottom part should break off"). A single wedge-wide panel meant one
	-- hit at head height deleted the entire slice from ground to apex, which is
	-- far too much geometry for one break.
	--
	-- The split is by RING: R1 (plus every buried _Lo ring that hangs beneath
	-- it) is the LOWER band -- the ~10 studs above the ground seam that players
	-- actually shoot at, walk through, and take cover behind. R2..R5 form the
	-- UPPER band arcing up toward the crown. Breaking the lower band opens a
	-- real doorway while the upper arc stays overhead; breaking the upper band
	-- takes the roof off that slice without removing the wall you're behind.
	--
	-- Buried _Lo rings ride with the lower band deliberately: they are the same
	-- physical slice of shell continuing below the floor, so they must die with
	-- the piece they belong to or they would be left poking out of the ground
	-- under a destroyed opening.
	-- Classified by NAME where the name is one this asset actually documents,
	-- and by HEIGHT otherwise. The authored art is not uniform: most wedges hold
	-- the ten R1..R5/_Lo rings, but Segment08 and Segment16 each carry an extra
	-- "R10" detail piece, and Segment01 has no ground rings at all. "R10" is not
	-- in RING_INDEX, so a name-only rule would have sent it to the DEFAULT (the
	-- ground band) even though it sits ~21-25 studs up near the crown -- meaning
	-- breaking the ground band would have sunk a piece of the roof with it.
	-- Falling back to the part's own height keeps any future unnamed detail
	-- piece landing in the band it visually belongs to.
	local function bandOf(part)
		local partName = part.Name
		if partName:match("_Lo$") then return 1 end -- buried rings follow the ground band
		local ring = RING_INDEX[partName]
		if ring then
			return ring >= RING_INDEX.R2 and 2 or 1
		end
		-- Unnamed/detail piece: R1 spans the ground seam up to BAND_SPLIT_HEIGHT,
		-- so anything whose centre sits above that belongs to the upper band.
		local heightAboveSeam = part.Position.Y - (groundPosition.Y - GROUND_BITE)
		return heightAboveSeam > BAND_SPLIT_HEIGHT and 2 or 1
	end

	for _, entry in ipairs(segmentModels) do
		local banded = {{}, {}}
		for _, part in ipairs(entry.model:GetChildren()) do
			if part:IsA("BasePart") then
				-- Band MUST be decided before record(), which moves the part to its
				-- sunk pre-rise start CFrame -- bandOf's height fallback reads
				-- part.Position, so classifying afterwards would measure the
				-- underground start pose and drop every detail piece into the
				-- ground band.
				local band = bandOf(part)
				record(part, RING_INDEX[part.Name] or DEFAULT_RING_INDEX)
				table.insert(banded[band], part)
			end
		end

		-- Lower band first, then upper, so index order stays "all of wedge N
		-- before wedge N+1" -- buildDome's ring adjacency depends on that
		-- ordering to wire neighbours correctly.
		for band = 1, 2 do
			if #banded[band] > 0 then
				local index = #segments + 1
				segments[index] = {
					parts = banded[band],
					index = index,
					model = entry.model,
					band = band,
					-- Which wedge this band belongs to, so adjacency can wire the
					-- lower band to its own upper band (and to the lower bands of
					-- the neighbouring wedges) rather than guessing from index math.
					wedge = entry.model,
				}
			end
		end
	end

	-- Crown lands last (ring 12, the apex); Crown_Lo is the sphere's lowest point
	-- and leads the rise, so it takes its own index from RING_INDEX rather than
	-- sharing the apex's.
	for _, part in ipairs(crownParts) do
		record(part, RING_INDEX[part.Name] or RING_COUNT)
	end

	model.Parent = parent
	return model, segments, entries, crownParts
end

-- The authored dome ships every wedge as a UnionOperation with
-- UsePartColor = false, which makes a union render its BAKED per-face colours
-- and silently ignore .Color. The client's damage tint/flash (Replicator
-- Magic/Earth's applyTint/flashSegment) communicates damage by writing
-- .Color, so while UsePartColor is false the dome shows no damage feedback at
-- all -- unlike the wall, whose template ships it true.
--
-- Flipping it true replaces the art's baked per-face shading with the part's
-- single flat .Color, which visibly flattens the dome's detail. That is a
-- worthwhile trade once a structure is damaged and decaying, but not while it
-- is fresh -- so this is deliberately NOT done at build time. The dome keeps
-- its full authored shading through the grace period and only becomes
-- tintable when decay begins.
--
-- Damage during the grace period still registers everywhere else (panel HP,
-- destruction, splash, the impact burst); only the colour tint waits.
function EarthFortressDomeVFX.enableColorTinting(model)
	if not model or not model.Parent then return end
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("UnionOperation") then
			descendant.UsePartColor = true
		end
	end
end

-- Drives the rise. Each ring runs the same eased curve offset in time by
-- STAGGER, so the base ring seats before the crown is still closing -- the
-- "twists shut around you" read. Driven on Heartbeat rather than TweenService
-- because every part needs its OWN alpha (TweenService would need one Tween
-- object per part to express the same stagger).
--
-- Parts destroyed mid-rise (a panel killed before the dome finished
-- materializing) simply drop out -- hence the Parent check per frame rather
-- than a captured snapshot.
function EarthFortressDomeVFX.playRise(entries, duration)
	local elapsed = 0
	local connection

	connection = RunService.Heartbeat:Connect(function(dt)
		elapsed += dt
		local globalAlpha = math.clamp(elapsed / duration, 0, 1)

		for _, entry in ipairs(entries) do
			local delayFraction = entry.ringFraction * STAGGER
			-- Renormalised so the LAST ring still reaches alpha 1 exactly at
			-- `duration`; without the (1 - STAGGER) divisor the crown would be
			-- left permanently short of its rest pose.
			local localAlpha = math.clamp((globalAlpha - delayFraction) / (1 - STAGGER), 0, 1)
			local eased = 1 - (1 - localAlpha) ^ 3 -- cubic ease-out: fast burst up, settles heavy

			if entry.part.Parent then
				entry.part.CFrame = entry.start:Lerp(entry.rest, eased)
			end
		end

		if globalAlpha >= 1 then
			connection:Disconnect()
			-- Snap to the authored rest pose: the final Lerp lands within float
			-- error of it, but this is a carved union shell whose seams show any
			-- residual drift.
			for _, entry in ipairs(entries) do
				if entry.part.Parent then
					entry.part.CFrame = entry.rest
				end
			end
		end
	end)

	return connection
end

-- Sinks a destroyed wedge back into the ground instead of vanishing it, then
-- destroys its parts. Called per-panel from the structure's onDestroyed hook,
-- so a breached dome loses a wedge visibly rather than popping a hole.
function EarthFortressDomeVFX.sinkSegment(segment, duration)
	-- Tracked on the segment so a collapse landing mid-sink can stop this loop
	-- before unanchoring: otherwise it would keep driving CFrame every frame and
	-- hold the falling rubble in place.
	if segment.sinkConnection and segment.sinkConnection.Connected then
		segment.sinkConnection:Disconnect()
	end

	local records = {}
	for _, part in ipairs(segment.parts) do
		if part.Parent then
			-- Stops blocking the instant it is dead, before the sink finishes --
			-- the gap must be walkable as soon as the panel is gone, not a
			-- second later when the animation ends.
			part.CanCollide = false
			part.CanQuery = false
			table.insert(records, {part = part, rest = part.CFrame})
		end
	end
	if #records == 0 then return end

	local elapsed = 0
	local connection
	connection = RunService.Heartbeat:Connect(function(dt)
		elapsed += dt
		local alpha = math.clamp(elapsed / duration, 0, 1)
		local eased = alpha * alpha -- ease-in: hangs a moment, then drops away

		for _, record in ipairs(records) do
			if record.part.Parent then
				record.part.CFrame = (record.rest * CFrame.Angles(0, math.rad(25) * eased, 0))
					+ Vector3.new(0, -SINK_BASE * eased, 0)
			end
		end

		if alpha >= 1 then
			connection:Disconnect()
			segment.sinkConnection = nil
			for _, record in ipairs(records) do
				if record.part.Parent then
					record.part:Destroy()
				end
			end
		end
	end)

	segment.sinkConnection = connection
	return connection
end

-- Collapse: the structure's END state, as opposed to sinkSegment's per-wedge
-- death. Every surviving piece of the UPPER shell is unanchored and left to
-- Roblox's own physics, so the dome comes apart and falls under gravity
-- instead of sliding into the floor.
--
-- Why only the upper shell: the mirrored lower hemisphere is buried under the
-- floor. Unanchoring it would drop it further into the void where nobody can
-- see it, while doubling the number of simulated bodies. It is destroyed
-- outright instead.
--
-- Debris rides its own collision group (see DEBRIS_GROUP): it lands on the
-- world and piles on itself, but passes straight through players. Falling
-- rubble must never shove, trap, or launch someone -- the same class of bug
-- that made the rising dome throw its own caster into the air.
local DEBRIS_GROUP = "EarthFortressDebris"
local DEBRIS_LIFETIME = 4 -- seconds of physics before the rubble is cleaned up
local DEBRIS_FADE = 1 -- seconds spent fading out at the end of that lifetime
local COLLAPSE_IMPULSE = 6 -- outward kick, studs/sec, so it falls apart rather than straight down
local COLLAPSE_SPIN = 3 -- random angular velocity, rad/sec

local PhysicsService = game:GetService("PhysicsService")
local Debris = game:GetService("Debris")
local TweenService = game:GetService("TweenService")

-- Idempotent, same pattern as the caster-exemption group in Earth Fortress.luau:
-- collision groups are workspace-persistent state here, so this only actually
-- creates anything the first time it runs against a fresh place.
local function ensureDebrisGroup()
	pcall(function()
		PhysicsService:RegisterCollisionGroup(DEBRIS_GROUP)
	end)
	for other, collide in pairs({
		Ground = true, Structure = true, Wall = true, EarthFortressDebris = true,
		Default = false, Entity = false, Item = false,
		NonCollideEntity = false, EarthFortressCasterExempt = false,
	}) do
		pcall(function()
			PhysicsService:CollisionGroupSetCollidable(DEBRIS_GROUP, other, collide)
		end)
	end
end

-- `centre` is the dome's ground-level centre, used to kick each piece outward
-- from the axis so the shell bursts apart instead of collapsing into a pile
-- straight down.
--
-- `riseConnection` is the still-running playRise handle, if any. A structure can
-- be killed mid-rise, and playRise writes every part's CFrame on Heartbeat until
-- its duration elapses -- left connected, it would fight gravity and pin the
-- rubble in mid-air. Disconnecting it is what lets physics take over.
function EarthFortressDomeVFX.collapse(model, centre, riseConnection, segments)
	if not model or not model.Parent then return end

	if riseConnection and riseConnection.Connected then
		riseConnection:Disconnect()
	end
	-- Same reasoning for any wedge still mid-sink when the structure ended.
	if segments then
		for _, segment in ipairs(segments) do
			if segment.sinkConnection and segment.sinkConnection.Connected then
				segment.sinkConnection:Disconnect()
				segment.sinkConnection = nil
			end
		end
	end

	ensureDebrisGroup()

	local pieces = {}
	for _, part in ipairs(model:GetDescendants()) do
		if part:IsA("BasePart") then
			if part.Name:match("_Lo$") then
				-- Buried half: never seen, so it just goes.
				part:Destroy()
			else
				table.insert(pieces, part)
			end
		end
	end
	if #pieces == 0 then
		model:Destroy()
		return
	end

	local rng = Random.new()
	for _, part in ipairs(pieces) do
		-- Stop being structure the instant the collapse starts: rubble must not
		-- block movement or eat raycasts on its way down.
		part.CanCollide = true
		part.CanQuery = false
		part.CanTouch = false
		pcall(function() part.CollisionGroup = DEBRIS_GROUP end)

		part.Anchored = false
		part.Massless = false

		local outward = part.Position - Vector3.new(centre.X, part.Position.Y, centre.Z)
		outward = outward.Magnitude > 0.001 and outward.Unit or Vector3.new(1, 0, 0)

		part.AssemblyLinearVelocity = outward * COLLAPSE_IMPULSE * rng:NextNumber(0.4, 1.2)
		part.AssemblyAngularVelocity = Vector3.new(
			rng:NextNumber(-COLLAPSE_SPIN, COLLAPSE_SPIN),
			rng:NextNumber(-COLLAPSE_SPIN, COLLAPSE_SPIN),
			rng:NextNumber(-COLLAPSE_SPIN, COLLAPSE_SPIN)
		)
	end

	-- Fade the rubble out rather than popping it, then drop the whole model.
	-- Debris:AddItem is the backstop: if the fade tween is interrupted (server
	-- shutdown, model reparented), the Instances still go.
	task.delay(DEBRIS_LIFETIME - DEBRIS_FADE, function()
		local info = TweenInfo.new(DEBRIS_FADE, Enum.EasingStyle.Linear)
		for _, part in ipairs(pieces) do
			if part.Parent then
				TweenService:Create(part, info, {Transparency = 1}):Play()
			end
		end
	end)

	Debris:AddItem(model, DEBRIS_LIFETIME)
	return DEBRIS_LIFETIME
end

return EarthFortressDomeVFX