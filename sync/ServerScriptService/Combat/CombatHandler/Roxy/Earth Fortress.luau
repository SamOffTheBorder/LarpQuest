local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local StructureManager = require(game.ServerScriptService.Combat.StructureManager)
local EarthFortressVFX = require(script.Parent.EarthFortressVFX)
local EarthFortressDomeVFX = require(script.Parent.EarthFortressDomeVFX)

local properties = {
	action = "EarthFortress",
	category = "Earth",
	ModuleName = "Earth",
	FunctionName = "EarthFortress",
	attackType = "AOE",
}

local MAX_DIST = 100

-- Materialization window (design Decision 5a / task section 6). Panels are
-- not treated as sealed until this much time has passed after the cast
-- resolves -- anyone caught in the footprint at cast time gets this long to
-- scramble out at reduced speed before Decision 5's sealed/solid rule applies
-- with no further exceptions.
local RISE_DURATION = 2
local MATERIALIZING_WALKSPEED_MULT = 0.4 -- "harder, not blocked" -- task 10.8 tunes this
local FOOTPRINT_RADIUS = 10 -- studs; generous enough to cover either variant's footprint

local EarthFortress = {}

-- character -> set of cast records ({[record] = true}), one entry per
-- independently-standing structure for that caster. A structure no longer
-- caps at one-per-caster (recast used to collapse whatever was already up --
-- bug report: this made the old structure vanish instead of the new one
-- coexisting alongside it, which is never what a caster casting again
-- wants). Each record is `{panels, handle, destroySlab}`: `panels` is always
-- the raw {part=...} list built by buildDome/buildWall; `handle` is nil
-- until the materialization window ends and StructureManager.register
-- actually runs (task 6.3).
local standingStructures = {}

local groundRaycastParams = RaycastParams.new()
groundRaycastParams.FilterType = Enum.RaycastFilterType.Exclude
-- Never workspace.Structures (design Decision 2a) -- a stray panel from a
-- prior cast must not be mistaken for ground.
groundRaycastParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}

-- Dome/wall builders. Each returns just the created Part(s) + adjacency, NOT
-- yet registered with StructureManager -- registration is deferred separately
-- (see performCast) so the panels are visually present/rising during the
-- materialization window without being occlusion-solid yet (design Decision
-- 5a: the exit is through "the not-yet-closed gap at the rise line, not
-- through a solid panel").

-- Dome (task 7.1, design Decision 1): 8 arc panels in a ring around the
-- caster, ring adjacency (each panel <-> its two neighbours, wrapping around
-- so P8 <-> P1 closes the ring). Panel width is sized so 8 of them roughly
-- close a circle at DOME_RADIUS.
-- The dome is the authored DB6 art itself, not boxes with art drawn over them
-- (see EarthFortressDomeVFX's header). Its 16 radial wedges ARE the 16 HP
-- panels, so a destroyed panel removes a real floor-to-apex slice of the dome
-- and opens a gap that is walkable because the geometry is genuinely gone --
-- there is no second hidden collision volume that could disagree with what
-- players see.
--
-- Built and animated server-side, unlike this codebase's usual client-side VFX
-- rule: the dome blocks movement, occludes line-of-sight, and holds per-panel
-- HP, so every player must see the same one in the same place as the collision
-- geometry it IS.
local DOME_RADIUS = 14
local DOME_SINK_DURATION = 0.9 -- how long a destroyed wedge takes to sink away

-- Bug report: casting the dome centered on yourself (the common case -- the
-- dome variant triggers when the cast point is close to the caster) launched
-- the caster into the air as the anchored wedges swept up through their
-- HumanoidRootPart. "Structure" collides with the player's default group by
-- default (PhysicsService has no rule turning that off), so Roblox resolved
-- the overlap by shoving the character out through whatever gap was nearest
-- -- almost always straight up through the not-yet-closed crown.
--
-- "NoCollide" (an existing group) collides with NOTHING, including Ground --
-- putting the caster's parts there for the whole rise would drop them through
-- the floor and ghost them through other players, so it was rejected.
-- "NonCollideEntity" (this codebase's existing ragdoll-exemption group),
-- despite the name, still collides with Structure (verified live) and would
-- not have fixed this either. Neither existing group is right, so this
-- registers its own: collides with everything the caster normally does
-- EXCEPT Structure. Registration is idempotent and safe to call every cast --
-- PhysicsService groups are Studio-side/workspace-persistent state here (no
-- other collision group in this codebase is registered from a script), so
-- this only actually creates anything the first time it runs after a fresh
-- place.
local PhysicsService = game:GetService("PhysicsService")
local CASTER_EXEMPT_GROUP = "EarthFortressCasterExempt"

local function ensureCasterExemptGroup()
	-- RegisterCollisionGroup errors if it already exists -- pcall swallowing
	-- that is the expected/common case after the first cast, not a failure.
	pcall(function()
		PhysicsService:RegisterCollisionGroup(CASTER_EXEMPT_GROUP)
	end)
	pcall(function()
		PhysicsService:CollisionGroupSetCollidable(CASTER_EXEMPT_GROUP, "Structure", false)
	end)
end

-- Every part's ORIGINAL CollisionGroup is captured and restored per-part
-- rather than assumed to be a fixed name -- the caster could be mid-ragdoll or
-- in some other collision state when the cast lands, and this must not clobber
-- that once the rise ends.
local function exemptCasterFromDomeCollision(character, duration)
	ensureCasterExemptGroup()

	local originalGroups = {}
	for _, part in ipairs(character:GetDescendants()) do
		if part:IsA("BasePart") then
			originalGroups[part] = part.CollisionGroup
			part.CollisionGroup = CASTER_EXEMPT_GROUP
		end
	end

	task.delay(duration, function()
		for part, group in pairs(originalGroups) do
			if part.Parent then
				part.CollisionGroup = group
			end
		end
	end)
end

local function buildDome(character, groundPos, structureId, facingDirection)
	local model, segments, entries = EarthFortressDomeVFX.build(groundPos, DOME_RADIUS, workspace.Structures, facingDirection)
	model.Name = character.Name .. "_EarthFortressDome"

	exemptCasterFromDomeCollision(character, RISE_DURATION)

	-- The dome's wedges only become .Color-tintable once decay starts, so the
	-- authored per-face shading survives the grace period intact (see
	-- EarthFortressDomeVFX.enableColorTinting). Keyed off the SAME constant the
	-- decay loop uses so the two can never drift apart. Guarded on the model
	-- still being parented -- a dome destroyed inside the grace window (recast,
	-- damage, caster death) must not have this run against its torn-down parts.
	task.delay(StructureManager.CONSTANTS.DECAY_GRACE_PERIOD, function()
		EarthFortressDomeVFX.enableColorTinting(model)
	end)
	-- Kept so a collapse landing mid-rise can stop the animation before handing
	-- the parts to physics -- playRise drives CFrame every frame and would
	-- otherwise pin the falling rubble in mid-air.
	local riseConnection = EarthFortressDomeVFX.playRise(entries, RISE_DURATION)

	local panels = {}
	for i, segment in ipairs(segments) do
		for _, part in ipairs(segment.parts) do
			part.Name = character.Name .. "_EarthFortressDome_" .. i
			-- Client addressing only (design.md section 5) -- lets the Replicator
			-- resolve a status-2/3 dispatch's {structureId, panelIndex} back to
			-- the actual segment part(s) to flash/tint, without the client
			-- needing a naming-convention parser. Purely presentation metadata;
			-- StructureManager's own panel.index (set at register time) is the
			-- authoritative source these attributes mirror.
			part:SetAttribute("FortressStructureId", structureId)
			part:SetAttribute("FortressPanelIndex", i)
		end

		panels[i] = {
			-- `part` is the band's representative for callers that want a
			-- single part; `parts` is what makes a hit anywhere on the band
			-- resolve back to this one panel.
			part = segment.parts[1],
			parts = segment.parts,
			maxHp = math.floor(StructureManager.CONSTANTS.PANEL_MAX_HP
				* StructureManager.CONSTANTS.DOME_PANEL_HP_MULTIPLIER),
			onDestroyed = function()
				EarthFortressDomeVFX.sinkSegment(segment, DOME_SINK_DURATION)
			end,
		}
	end

	-- Adjacency for the banded dome. Each radial wedge now contributes TWO
	-- panels (lower band then upper band, in that order -- see
	-- EarthFortressDomeVFX.build), so the old "ring of N panels" wiring would
	-- have made a lower band splash into the UPPER band of the next wedge round
	-- the ring instead of into its actual neighbours.
	--
	-- Correct neighbours are: the same band on each adjacent wedge (splash runs
	-- horizontally around the ring at the same height), plus the other band of
	-- this same wedge (splash runs vertically up/down the slice). That is the
	-- direct analogue of the wall's own grid adjacency.
	--
	-- Bands are collected into a fixed 1/2 array rather than a hash keyed by
	-- band number iterated with pairs(): pairs() order is nondeterministic, so
	-- the ring edges were being emitted in a different sequence run to run.
	-- StructureManager re-sorts every panel's neighbours by index at register
	-- time, so that never produced wrong splash -- but it made this builder
	-- silently dependent on that sort for a determinism guarantee it looked
	-- like it was providing itself. Emitting in a fixed order means the
	-- adjacency is deterministic at the source, and the sort stays a
	-- belt-and-braces normalisation rather than a load-bearing fix.
	local adjacency = {}
	local bandIndices = {{}, {}}
	for i, segment in ipairs(segments) do
		local band = segment.band or 1
		table.insert(bandIndices[band], i)
	end

	for _, indices in ipairs(bandIndices) do
		local count = #indices
		if count > 1 then
			for position, panelIndex in ipairs(indices) do
				local nextPanel = indices[(position % count) + 1] -- wraps, closing the ring
				table.insert(adjacency, {a = panelIndex, b = nextPanel})
			end
		end
	end

	-- Vertical link: lower band <-> upper band of the SAME wedge. Bands are
	-- emitted lower-then-upper per wedge, so a lower band at index i has its
	-- own upper band at i + 1 whenever both exist.
	for i, segment in ipairs(segments) do
		local above = segments[i + 1]
		if segment.band == 1 and above and above.band == 2 and above.wedge == segment.wedge then
			table.insert(adjacency, {a = i, b = i + 1})
		end
	end

	-- The whole model (crown included) goes when the structure ends, so a
	-- fully-breached dome never leaves its cap hanging in the air.
	--
	-- The end state is a physical COLLAPSE, not a sink: whatever is still
	-- standing unanchors and falls under gravity. sinkSegment stays the
	-- per-wedge death animation (one wedge dying mid-fight slides quietly into
	-- the floor); this is what happens when the structure as a whole is done.
	-- Dropping loose rubble into a live fight every time a single panel broke
	-- would litter the arena with physics debris while people are still
	-- fighting in it -- the collapse is reserved for the end.
	--
	-- Still deferred by the sink duration: a collapse fires every surviving
	-- wedge's onDestroyed first, and colliding with the model in the same frame
	-- would cut those sink animations off at frame one. The wedges are already
	-- non-colliding and non-queryable by then, so nothing gameplay-facing
	-- outlives this window -- only the visual.
	local collapsed = false
	local function destroyModel()
		if collapsed then return end
		collapsed = true

		task.delay(DOME_SINK_DURATION, function()
			if not model.Parent then return end
			-- collapse() owns the model's lifetime from here (it schedules its
			-- own cleanup once the rubble has settled and faded).
			local ok = pcall(EarthFortressDomeVFX.collapse, model, groundPos, riseConnection, segments)
			if not ok and model.Parent then
				model:Destroy()
			end
		end)
	end

	return panels, adjacency, destroyModel
end

-- Wall (task 8.1, design Decision 1b): a straight run of slabs perpendicular
-- to the caster->aim-point line, two rows tall (upper/lower) with grid
-- adjacency -- horizontal neighbours within each row AND vertical neighbours
-- between the two rows at the same horizontal index (A2 <-> B2).
local WALL_PANEL_COUNT = 15 -- per row
local WALL_PANEL_WIDTH = 4
local WALL_ROW_HEIGHT = 14 -- matches the carved template unions' authored Size.Y
local WALL_PANEL_THICKNESS = 3 -- matches the carved template unions' authored Size.Z

-- Anti-wallhop (bug report: carved panel-to-panel seams let players climb the
-- wall by exploiting Roblox's landing-state exploit at any seam between two
-- separately-colliding parts -- this is a well-documented engine behavior,
-- not specific to this wall's geometry, and the standard fix is to make the
-- wall collide as one seamless volume instead of many boxed panels). The
-- carved panel unions stay CanCollide = false (visual + HP/splash bookkeeping
-- only); a single invisible slab spanning the whole wall's footprint is what
-- players actually collide with. When a panel dies, its own footprint is
-- subtracted from the slab so destroyed sections become real, walkable gaps.
local function buildWallCollisionSlab(character, groundPos, facingDirection, totalWidth)
	local slab = Instance.new("Part")
	slab.Name = character.Name .. "_EarthFortressWallCollision"
	slab.Anchored = true
	slab.Transparency = 1
	slab.CanCollide = true
	slab.CanQuery = false -- invisible collision-only volume; hits should resolve against the visible carved panels, not this slab
	slab.Size = Vector3.new(totalWidth, WALL_ROW_HEIGHT * 2, WALL_PANEL_THICKNESS)
	slab.CFrame = CFrame.lookAt(groundPos + Vector3.new(0, WALL_ROW_HEIGHT - 7, 0), groundPos + Vector3.new(0, WALL_ROW_HEIGHT - 7, 0) + facingDirection)
	
	slab.Parent = workspace.Structures
	local ok = pcall(function() slab.CollisionGroup = "Structure" end)

	-- Cutting a panel's footprint out of the slab needs the cut box in the
	-- slab's own local space, since runDirection/facingDirection rotate the
	-- whole wall to face wherever the caster aimed.
	local function cutPanelFootprint(along, row)
		if not slab.Parent then return end -- whole wall already collapsed; slab is gone

		local localX = along
		local localY = (row - 1) * WALL_ROW_HEIGHT + WALL_ROW_HEIGHT / 2 - WALL_ROW_HEIGHT -- relative to slab center at WALL_ROW_HEIGHT
		local cutter = Instance.new("Part")
		cutter.Size = Vector3.new(WALL_PANEL_WIDTH, WALL_ROW_HEIGHT, WALL_PANEL_THICKNESS * 2) -- overshoot depth so the cut fully punches through
		cutter.CFrame = slab.CFrame * CFrame.new(localX, localY, 0)

		local newSlab = slab:SubtractAsync({cutter})
		cutter:Destroy()

		newSlab.Transparency = 1
		newSlab.CanCollide = true
		newSlab.CanQuery = false
		newSlab.Anchored = true
		newSlab.Name = slab.Name
		newSlab.Parent = slab.Parent
		local okGroup = pcall(function() newSlab.CollisionGroup = "Structure" end)

		slab:Destroy()
		slab = newSlab
	end

	local function destroySlab()
		if slab.Parent then
			slab:Destroy()
		end
	end

	return cutPanelFootprint, destroySlab
end

local function buildWall(character, groundPos, facingDirection, structureId)
	-- Perpendicular to facingDirection (the caster->aim-point line), in the
	-- horizontal plane -- this is the wall's own left-right run direction.
	local runDirection = Vector3.new(-facingDirection.Z, 0, facingDirection.X)
	if runDirection.Magnitude == 0 then
		runDirection = Vector3.new(1, 0, 0)
	end
	runDirection = runDirection.Unit

	local totalWidth = WALL_PANEL_COUNT * WALL_PANEL_WIDTH
	local startOffset = -totalWidth / 2 + WALL_PANEL_WIDTH / 2

	local cutPanelFootprint, destroySlab = buildWallCollisionSlab(character, groundPos, facingDirection, totalWidth)

	-- The slab is perforated panel-by-panel as each dies, but a fully-cut slab
	-- is still a leftover Instance sitting in workspace.Structures forever --
	-- this tracks the last living panel so its own onDestroyed also removes
	-- the slab outright, regardless of whether the structure died panel-by-
	-- panel (decay) or all at once (checkCollapse -> unregister).
	local livingPanelCount = WALL_PANEL_COUNT * 2

	local panels = {} -- index: (row - 1) * WALL_PANEL_COUNT + column, row 1 = lower, row 2 = upper
	for column = 1, WALL_PANEL_COUNT do
		local along = startOffset + (column - 1) * WALL_PANEL_WIDTH
		-- Column center at ground height; cloneColumn offsets each row up from
		-- here itself, so both rows of this column come from the same
		-- template pick and share its carved pattern top-to-bottom.
		local columnCenter = groundPos + (runDirection * along)
		local rowParts = EarthFortressVFX.cloneColumn(columnCenter, facingDirection, WALL_PANEL_WIDTH, WALL_ROW_HEIGHT)

		for row = 1, 2 do
			local part = rowParts[row]
			part.Name = character.Name .. "_EarthFortressWall_R" .. row .. "C" .. column
			part.CanCollide = false -- players collide with the seamless slab, not the individual carved panels (anti-wallhop)
			-- Asserted explicitly rather than inherited from the cloned template
			-- (design.md Decision 7 / spec "Panel parts are asserted queryable at
			-- build time"): the source asset ships CanQuery = true today, but
			-- nothing enforced that -- a re-exported variant with querying
			-- disabled would silently make that whole column immune to every
			-- raycast (structureLineOfSight, checkDirectStructureHit) with no
			-- error anywhere. The dome asserts the same invariant.
			part.CanQuery = true
			part.Parent = workspace.Structures
			local ok = pcall(function() part.CollisionGroup = "Structure" end)

			local index = (row - 1) * WALL_PANEL_COUNT + column
			-- Client addressing only -- see buildDome's identical attributes for
			-- the full rationale.
			part:SetAttribute("FortressStructureId", structureId)
			part:SetAttribute("FortressPanelIndex", index)
			panels[index] = {
				part = part,
				onDestroyed = function()
					cutPanelFootprint(along, row)
					livingPanelCount = livingPanelCount - 1
					if livingPanelCount <= 0 then
						destroySlab()
					end
				end,
			}
		end
	end

	local adjacency = {}
	for row = 1, 2 do
		for column = 1, WALL_PANEL_COUNT do
			local index = (row - 1) * WALL_PANEL_COUNT + column
			-- Horizontal neighbour to the right (A1 <-> A2 <-> A3 ...)
			if column < WALL_PANEL_COUNT then
				table.insert(adjacency, {a = index, b = index + 1})
			end
			-- Vertical neighbour directly above (row 1 -> row 2 at the same column, A2 <-> B2)
			if row == 1 then
				table.insert(adjacency, {a = index, b = index + WALL_PANEL_COUNT})
			end
		end
	end

	return panels, adjacency, destroySlab
end

-- Snapshots who is standing inside the footprint at the instant the cast
-- resolves (task 6.1 -- deliberately a one-time snapshot, not a continuous
-- check: someone who runs in mid-rise is a different case Decision 5a doesn't
-- cover). Includes the caster herself as a no-op case (she's never subject to
-- her own materialization penalty -- Decision 5 already governs her via
-- "sealed", not this window).
local function snapshotOccupants(groundPos, caster)
	local caught = {}
	for _, entity in ipairs(workspace.Entities:GetChildren()) do
		if entity ~= caster then
			local hrp = entity:FindFirstChild("HumanoidRootPart")
			local humanoid = entity:FindFirstChild("Humanoid")
			if hrp and humanoid then
				local horizontalDistance = (Vector3.new(hrp.Position.X, 0, hrp.Position.Z) - Vector3.new(groundPos.X, 0, groundPos.Z)).Magnitude
				if horizontalDistance <= FOOTPRINT_RADIUS then
					table.insert(caught, entity)
				end
			end
		end
	end
	return caught
end

-- Applies the "harder, not blocked" movement penalty for the materialization
-- window (task 6.2) to everyone caught at cast time -- allies, neutrals, and
-- passive enemies alike, no team or combat-state check, per Decision 5a. Each
-- caught entity's own WalkSpeed is restored independently after RISE_DURATION
-- (task 6.3), following the same save/restore-original-WalkSpeed pattern
-- Four Legged Form.luau uses elsewhere in this codebase.
local function applyMaterializationPenalty(caughtEntities)
	for _, entity in ipairs(caughtEntities) do
		local humanoid = entity:FindFirstChild("Humanoid")
		if humanoid then
			local originalWalkSpeed = humanoid.WalkSpeed
			humanoid.WalkSpeed = originalWalkSpeed * MATERIALIZING_WALKSPEED_MULT
			task.delay(RISE_DURATION, function()
				-- Only restore if nothing else changed WalkSpeed in the meantime
				-- (e.g. the entity died, or another effect is now driving it) --
				-- guard mirrors the humanoid.Parent check Four Legged Form uses.
				if humanoid.Parent then
					humanoid.WalkSpeed = originalWalkSpeed
				end
			end)
		end
	end
end

-- Runs the actual cast: ground raycast, variant selection (Decision 1a),
-- build + register, raise VFX. Spawned by Activate AFTER Activate has already
-- returned "Success" to the dispatcher, so the cooldown (which starts when
-- Activate's return value reaches the client, per the MagicToolHandler
-- InvokeServer flow) begins at cast time rather than after materialization
-- completes (design Decision 7 -- this is the resolution to the "Activate
-- blocks synchronously through the whole cast" problem Earth Lance's pattern
-- would otherwise create here).
--
-- The footprint-occupant snapshot happens here, not in Activate, deliberately
-- -- Activate already returned by the time this runs, so this never gates or
-- delays that return (task 6.4: the cast itself never fails, redirects, or
-- teleports anyone because of an occupant; the structure rises exactly as it
-- would with nobody there, only the occupant's own movement is affected).
-- Per-panel dispatches (statuses 2 and 3) fire once for the struck panel AND
-- once per splash neighbour, so a single AoE against a wall produces a dozen
-- of them. `properties` is 5 static fields and replicateToClient already
-- clones whatever table it is handed, so cloning here first allocated two
-- tables per dispatch to send five constants that never change. This builds
-- the payload directly instead -- same wire contract, one allocation.
local function dispatchFortress(character, status, fields)
	fields.action = properties.action
	fields.category = properties.category
	fields.ModuleName = properties.ModuleName
	fields.FunctionName = properties.FunctionName
	fields.attackType = properties.attackType
	hbTypes.replicateToClient(character, fields, true, status)
end

-- Monotonic per-cast counter -- each structure this server ever raises gets a
-- unique identity string, independent of character name (a caster can have
-- several structures standing at once, task: recasting must never affect an
-- already-standing structure). The client keys its per-segment damage state
-- by this identity (design.md Decision 6) so two structures never bleed tint
-- into each other, and status 1 (raise) for a fresh identity is what lets a
-- late client self-heal any stale state left by a missed status 4.
local nextStructureId = 0
local function newStructureId(character)
	nextStructureId += 1
	return character.Name .. "_EarthFortress_" .. nextStructureId
end

local function performCast(character, groundPos, isDome)
	local caughtEntities = snapshotOccupants(groundPos, character)
	applyMaterializationPenalty(caughtEntities)

	local structureId = newStructureId(character)

	-- Caster's aim direction at cast time, flattened to the horizontal plane --
	-- shared by both variants now: the wall already used this to orient its
	-- run, and the dome uses it (see buildDome/EarthFortressDomeVFX.build) so
	-- its ring always faces the same way relative to the caster, wedge 1
	-- landing in front of them rather than at an arbitrary world angle.
	local charPos = character.HumanoidRootPart.Position
	local facingDirection = (Vector3.new(groundPos.X, 0, groundPos.Z) - Vector3.new(charPos.X, 0, charPos.Z))
	facingDirection = facingDirection.Magnitude > 0 and facingDirection.Unit or character.HumanoidRootPart.CFrame.LookVector

	local panels, adjacency, destroySlab
	if isDome then
		-- The dome's teardown reuses the wall's `destroySlab` slot: both are
		-- "the leftover Instance this structure owns beyond its panels" (the
		-- wall's seamless collision slab, the dome's Model + Crown).
		panels, adjacency, destroySlab = buildDome(character, groundPos, structureId, facingDirection)
	else
		panels, adjacency, destroySlab = buildWall(character, groundPos, facingDirection, structureId)
	end

	local tabs = table.clone(properties)
	tabs.position = groundPos
	tabs.structureId = structureId
	hbTypes.replicateToClient(character, tabs, true, 1) -- status 1: raise

	-- Materialization window ends here (task 6.3): the panel(s) only become
	-- occlusion-solid and damageable once RISE_DURATION has actually elapsed,
	-- matching the parts' own (future) rise-tween completion once sections 7/8
	-- land real animated builders.
	local record = {panels = panels, handle = nil, destroySlab = destroySlab}
	local casterStructures = standingStructures[character]
	if not casterStructures then
		casterStructures = {}
		standingStructures[character] = casterStructures
	end
	casterStructures[record] = true

	task.delay(RISE_DURATION, function()
		if not casterStructures[record] then
			-- This structure was independently destroyed during the rise window
			-- (e.g. killed by damage while still materializing), so don't
			-- register a structure for parts that no longer exist. Its owned
			-- Instances still have to go, though -- they were never registered,
			-- so nothing else will ever clean them up.
			if destroySlab then
				destroySlab()
			end
			return
		end
		-- Options table (design.md Decision 3) rather than a bare function --
		-- onCollapsed handles this module's own teardown bookkeeping;
		-- onPanelDamaged/onPanelDestroyed exist purely to dispatch the
		-- Replicator statuses that fill EarthModule.EarthFortress's
		-- previously-dead status 2/3/4 branches (parent task 9.1, this
		-- change's task 4.1/4.2).
		record.handle = StructureManager.register(panels, adjacency, {
			-- onCollapsed fires whenever StructureManager tears this handle down
			-- for ANY reason -- damage or passive decay -- so this structure's
			-- own entry clears itself out of the caster's set independently of
			-- every other structure that caster may have standing (task:
			-- recasting must never affect an already-standing structure).
			onCollapsed = function()
				casterStructures[record] = nil
				-- Structure-owned Instances beyond the panels themselves (the
				-- wall's collision slab, the dome's Model + Crown) are torn down
				-- here, on the one hook that fires for every end condition.
				if destroySlab then
					destroySlab()
				end

				-- Status 4 (collapse): reaches every end condition (damage-driven,
				-- decay-driven, recast) because they all already route through
				-- this one onCollapsed hook.
				dispatchFortress(character, 4, {structureId = structureId})
			end,

			-- Status 2 (hit): fires for the struck panel AND for every neighbour
			-- splash damages, each as its own dispatch (design.md Decision 5) --
			-- every one of those panels genuinely took its own share of damage
			-- and needs its own segment to flash. `panelIndex` is what lets the
			-- client resolve which segment this is (the dome/wall builders below
			-- assign index i / (row-1)*WALL_PANEL_COUNT+column, matching this
			-- panel's own StructureManager-assigned index 1:1).
			-- `hitPosition` is the true impact point when the damage came from a
			-- located hit (raycast surface point, or the closest point on the
			-- panel to a blast centre); it is nil for splash victims, which took
			-- damage bleeding in from a neighbour rather than a directed hit.
			-- It places the client's impact burst where the hit actually landed
			-- rather than at the panel's centre, so a wall visibly registers fire
			-- on the side taking it. Falling back to the panel centre keeps
			-- splash (and any caller that omits it) reading as general spalling.
			onPanelDamaged = function(panel, hpFraction, hitPosition)
				dispatchFortress(character, 2, {
					structureId = structureId,
					panelIndex = panel.index,
					position = hitPosition or (panel.part and panel.part.Position) or groundPos,
					hpFraction = hpFraction,
				})
			end,

			-- Status 3 (panel destroyed): distinct from status 2 so the client can
			-- tell "this segment took damage" from "this segment is gone" (spec
			-- "Segment destruction and structure collapse are visually distinct").
			-- Fires for direct destruction, splash destruction, AND passive decay
			-- alike -- StructureManager.destroyPanel calls this unconditionally
			-- regardless of what killed the panel.
			onPanelDestroyed = function(panel)
				dispatchFortress(character, 3, {
					structureId = structureId,
					panelIndex = panel.index,
				})
			end,
		})
	end)
end

function EarthFortress.Activate(character, data)
	-- Ground raycast at the aim point, following Earth Lance's exact pattern
	-- (task 5.2).
	local mousePos = data.mouseCFrame
	local charPos = character.HumanoidRootPart.Position
	local direction = Vector3.new(mousePos.X, 0, mousePos.Z) - Vector3.new(charPos.X, 0, charPos.Z)
	local horizontalDistanceToAim = direction.Magnitude
	direction = horizontalDistanceToAim > 0 and direction.Unit or character.HumanoidRootPart.CFrame.LookVector
	local distance = math.min((mousePos - charPos).Magnitude, MAX_DIST)
	local targetPos = charPos + (direction * distance)

	local rayOrigin = targetPos + Vector3.new(0, 50, 0)
	local rayDirection = Vector3.new(0, -500, 0)
	local raycastResult = workspace:Raycast(rayOrigin, rayDirection, groundRaycastParams)

	if not raycastResult then
		-- No ground found -> fail, refund, no cooldown (task 5.2, spec
		-- "Ground requirement" scenario "No ground beneath the cast point").
		return "No Ground Found"
	end

	local groundPos = raycastResult.Position

	-- Variant selection by cast distance (design Decision 1a), using the
	-- caster-to-ground-hit horizontal distance -- not the caster-to-raw-mouse
	-- distance -- so a target on a slope or ledge is judged by where the
	-- structure will actually stand.
	local horizontalDistance = (Vector3.new(charPos.X, 0, charPos.Z) - Vector3.new(groundPos.X, 0, groundPos.Z)).Magnitude
	local isDome = horizontalDistance <= StructureManager.CONSTANTS.DOME_THRESHOLD

	-- Return "Success" NOW, before materialization -- this is what makes the
	-- cooldown start at cast time (design Decision 7). The actual build runs
	-- async; CombatServer.OnServerInvoke relays this return value straight to
	-- the client's InvokeServer call, which is what starts the client-side
	-- cooldown UI/gate (MagicToolHandler.client.luau's `report` function).
	task.spawn(performCast, character, groundPos, isDome)

	return "Success"
end

return EarthFortress

