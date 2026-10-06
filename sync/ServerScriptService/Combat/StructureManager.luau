-- Generic destructible-cover subsystem. Shape-agnostic: a structure is a set
-- of panels plus an adjacency list. Ring vs. grid adjacency, dome vs. wall --
-- all of that is data produced by a builder (Earth Fortress's dome/wall
-- builders, or any future cover object), never logic in here. If this module
-- ever needs to know the word "fortress" or "Roxy", it has been built wrong
-- (design.md Context).

local ServerSettings = require(game.ServerScriptService.Server.ServerSettings)
local Players = game:GetService("Players")

local StructureManager = {}

-- ===== Tuning constants (design Open Question 1 -- guesses, expect playtest tuning) =====
local CONSTANTS = {
	DOME_THRESHOLD = 6, -- studs; cast-distance cutoff between dome and wall variants (task 5.3)
	PANEL_MAX_HP = 40,
	-- The dome's panels are individually tougher than the wall's. The dome is
	-- the defensive commitment -- it seals the caster in from every direction
	-- and can be shot at from any angle, where the wall only ever presents one
	-- face to one attacker -- so per-panel HP is scaled up to match. Applied by
	-- the dome builder, not here, since this module stays shape-agnostic.
	DOME_PANEL_HP_MULTIPLIER = 1.75,
	SPLASH_THRESHOLD = 25, -- absorbed damage below this does not splash at all
	SPLASH_RATIO = 0.4, -- fraction of absorbed damage sent to each adjacent panel
	DECAY_RATE = 1, -- hp/sec passive decay per panel while a structure stands
	-- Seconds a structure stands at full strength before passive decay begins.
	-- Damage is unaffected during this window -- the structure can still be
	-- shot down normally, it just isn't also bleeding HP on a timer. Without
	-- this the fortress started dying the instant it finished rising, so a
	-- freshly-cast dome was already measurably below full HP by the time a
	-- fight reached it.
	DECAY_GRACE_PERIOD = 10,
	-- Attack-class multipliers applied to raw damage before it touches a panel's
	-- HP (Decision 3, step 1). Keyed by properties.action; anything not listed
	-- falls back to DEFAULT_CLASS_MULTIPLIER so a technique that declares
	-- nothing never errors (task 3.4).
	CLASS_MULTIPLIERS = {
		M1 = 0.75,
		Critical = 1.5,
		AOE = 1.0,
	},
	DEFAULT_CLASS_MULTIPLIER = 1.0,
}
StructureManager.CONSTANTS = CONSTANTS

-- handle -> { panels = {panel...}, decaying = boolean }
-- panel = { hp, maxHp, part, neighbours = {panel, ...} }
local structures = {}
-- Part -> {handle = handle, panel = panel}, for raycast hit attribution
local partToPanel = {}

-- ===== Decay loop lifetime =====

-- Single Heartbeat loop for all structures, not one per structure (task 3.7)
-- -- and connected only while at least one structure actually stands. A
-- permanently-connected Heartbeat still costs a scheduler wake and an empty
-- pairs() setup 60x/sec for the whole session, and structures are rare and
-- short-lived: most of a round has none standing at all. Registration and
-- teardown both already funnel through single points (register /
-- unregister), so the connection can simply follow the population.
local RunService = game:GetService("RunService")
local decayConnection = nil
local structureCount = 0

-- Forward declaration: the loop body is defined at the bottom of the module,
-- next to the decay constants it reads, but has to be referable from here.
local decayStep

local function ensureDecayLoop()
	structureCount += 1
	if not decayConnection then
		decayConnection = RunService.Heartbeat:Connect(function(dt)
			decayStep(dt)
		end)
	end
end

local function releaseDecayLoop()
	structureCount -= 1
	if structureCount <= 0 then
		structureCount = 0
		if decayConnection then
			decayConnection:Disconnect()
			decayConnection = nil
		end
	end
end

-- ===== Registration =====

-- panels: array of {part = BasePart, maxHp = number?, onDestroyed = (() -> ())?}.
-- adjacency: array of {a = index, b = index} pairs into `panels`, both
-- directions implied. `onDestroyed` is optional and shape-agnostic from this
-- module's own perspective -- it exists purely so a caller whose panels
-- represent more than "the part" (e.g. Earth Fortress's wall also owning a
-- separate seamless collision slab per design's anti-wallhop fix) can react
-- when its own panel dies, without StructureManager needing to know why.
--
-- Third argument is either a bare `onCollapsed` function (legacy call shape,
-- kept working unchanged) or an options table:
--   { onCollapsed, onPanelDamaged = (panel, hpFraction) -> (), onPanelDestroyed = (panel) -> () }
-- `onCollapsed` fires once, whenever this handle stops being registered for
-- ANY reason -- last panel destroyed via damage, passive decay, or an
-- explicit `unregister` call -- so a caller tracking "do I have a structure
-- standing" (e.g. Earth Fortress's recast-collapse gate) can clear its own
-- bookkeeping without needing a separate poll of `isRegistered` on every
-- cast attempt.
--
-- `onPanelDamaged` / `onPanelDestroyed` (both optional, design.md Decision 3)
-- are the presentation-facing event seam: distinct from `onDestroyed` above,
-- which is a per-panel TEARDOWN hook (collision-slab cuts, segment sink
-- animations) a caller supplies per panel. These two are STRUCTURE-level
-- notifications a caller supplies once, for driving VFX/replication, and
-- they fire in addition to -- never instead of -- each panel's own
-- `onDestroyed`. Never required: the subsystem must behave identically with
-- no consumer attached (spec "The subsystem runs with no consumer attached").
function StructureManager.register(panels, adjacency, onCollapsedOrOptions)
	local handle = {}
	local builtPanels = {}

	local onCollapsed, onPanelDamaged, onPanelDestroyed
	if type(onCollapsedOrOptions) == "table" then
		onCollapsed = onCollapsedOrOptions.onCollapsed
		onPanelDamaged = onCollapsedOrOptions.onPanelDamaged
		onPanelDestroyed = onCollapsedOrOptions.onPanelDestroyed
	else
		onCollapsed = onCollapsedOrOptions
	end

	for i, panelData in ipairs(panels) do
		local maxHp = panelData.maxHp or CONSTANTS.PANEL_MAX_HP
		local panel = {
			hp = maxHp,
			maxHp = maxHp,
			part = panelData.part,
			-- Optional: a panel whose visible geometry is more than one part
			-- (Earth Fortress's dome wedges are 5 stacked ring pieces each).
			-- Every listed part resolves back to this same panel, so a hit
			-- anywhere on the wedge damages the wedge -- `part` stays the
			-- panel's representative for callers that only need one.
			parts = panelData.parts,
			onDestroyed = panelData.onDestroyed,
			-- The panel's own 1-based index within THIS structure -- stable for
			-- the structure's lifetime, used by callers (Earth Fortress) to
			-- address a specific segment in a replication payload without
			-- StructureManager needing to know what a "segment" means.
			index = i,
			neighbours = {},
		}
		builtPanels[i] = panel
		partToPanel[panelData.part] = {handle = handle, panel = panel}
		if panelData.parts then
			for _, extraPart in ipairs(panelData.parts) do
				partToPanel[extraPart] = {handle = handle, panel = panel}
			end
		end
	end

	for _, edge in ipairs(adjacency) do
		local a = builtPanels[edge.a]
		local b = builtPanels[edge.b]
		if a and b then
			table.insert(a.neighbours, b)
			table.insert(b.neighbours, a)
		end
	end

	-- Sorted once, here, by panel index (design.md Decision 2) -- NOT at damage
	-- time. Guarantees deterministic splash order regardless of the order a
	-- builder's `adjacency` array happened to list edges in, so two identical
	-- hits on two identical structures always destroy neighbours in the same
	-- sequence (spec "Neighbour iteration is deterministic").
	for _, panel in ipairs(builtPanels) do
		table.sort(panel.neighbours, function(a, b)
			return a.index < b.index
		end)
	end

	structures[handle] = {
		panels = builtPanels,
		decaying = true,
		-- Wall-clock stamp rather than a task.delay flipping `decaying` later:
		-- the decay loop already runs every Heartbeat and can simply compare
		-- against this, so there is no scheduled callback that could fire against
		-- a handle already unregistered by damage, recast, or caster death.
		decayStartsAt = os.clock() + CONSTANTS.DECAY_GRACE_PERIOD,
		onCollapsed = onCollapsed,
		onPanelDamaged = onPanelDamaged,
		onPanelDestroyed = onPanelDestroyed,
	}
	ensureDecayLoop()
	return handle
end

function StructureManager.unregister(handle)
	local structure = structures[handle]
	if not structure then return end

	-- Routed through destroyPanel (not an inline Destroy loop) so a full
	-- collapse fires each panel's onDestroyed exactly the same as a panel
	-- dying individually -- callers that react to panel loss (e.g. Earth
	-- Fortress's per-panel collision-slab cutout) don't need a second code
	-- path for "the whole structure went away at once".
	for _, panel in ipairs(structure.panels) do
		if panel.part then
			StructureManager.destroyPanel(handle, panel)
		end
	end

	structures[handle] = nil
	releaseDecayLoop()

	if structure.onCollapsed then
		structure.onCollapsed()
	end
end

function StructureManager.isRegistered(handle)
	return structures[handle] ~= nil
end

function StructureManager.getPanels(handle)
	local structure = structures[handle]
	return structure and structure.panels
end

-- All currently-registered structure handles. Used by AoE-side callers
-- (hbTypes' fullAOE branch, task 4.2) that don't already know which handle to
-- check against a given blast -- cheap in practice since a match only ever
-- has a small handful of structures standing at once (Decision 4's own cost
-- note: "worth watching if a structure ever grows to ~30 segments", not
-- "worth watching if there are many structures").
function StructureManager.allHandles()
	local handles = {}
	for handle in pairs(structures) do
		table.insert(handles, handle)
	end
	return handles
end

-- Resolves a hit `Part` (as reported by hbTypes.structureLineOfSight) back to
-- its owning handle/panel, or nil if the part isn't a tracked panel (already
-- destroyed, or not a structure part at all).
function StructureManager.resolvePart(part)
	local entry = partToPanel[part]
	if not entry then return nil, nil end
	return entry.handle, entry.panel
end

-- ===== Damage =====

function StructureManager.classMultiplier(properties)
	if properties.structureMultiplier then
		return properties.structureMultiplier
	end
	return CONSTANTS.CLASS_MULTIPLIERS[properties.action] or CONSTANTS.DEFAULT_CLASS_MULTIPLIER
end

-- Order is normative (design.md Decision 1, spec "Destruction resolves in a
-- defined order"):
--   1. Absorb up to remaining HP; compute overkill.
--   2. Compute the splash budget from `absorbed` (never from overkill).
--   3. Destroy the STRUCK panel first, if it hit zero.
--   4. Apply splash to neighbours.
--   5. Destroy any neighbour splash brought to zero.
--   6. Check collapse exactly once.
-- The struck panel resolving before its splash victims is what the wall's
-- `onDestroyed` (cutPanelFootprint / livingPanelCount) and the dome's
-- `onDestroyed` (sinkSegment) both depend on for a sane teardown/animation
-- sequence -- a splash victim must never fire its destruction hook before
-- the panel actually struck fires its own. Splash still never chains: a
-- neighbour destroyed by splash does not itself iterate splash (step 4/5 are
-- deliberately split passes over `panel.neighbours`, not a recursive call
-- into `applyDamage`).
-- `hitPosition` (optional) is the world point the damage actually landed at,
-- used only for presentation -- the client carves its damage geometry at the
-- impact point rather than at the panel's centre, so a wall visibly erodes
-- from whichever side is taking fire. Nothing in the damage math reads it,
-- and every existing caller that omits it keeps its current behaviour (the
-- hooks then fall back to the panel centre, as before).
function StructureManager.applyDamage(handle, panel, effectiveDamage, hitPosition)
	local structure = structures[handle]
	if not structure or not panel or panel.hp <= 0 then
		return effectiveDamage
	end

	local absorbed = math.min(effectiveDamage, panel.hp)
	local overkill = effectiveDamage - absorbed

	panel.hp -= absorbed

	local resultingFraction = panel.maxHp > 0 and (math.max(panel.hp, 0) / panel.maxHp) or 0
	if structure.onPanelDamaged then
		structure.onPanelDamaged(panel, resultingFraction, hitPosition)
	end

	if panel.hp <= 0 then
		StructureManager.destroyPanel(handle, panel)
	end

	if absorbed >= CONSTANTS.SPLASH_THRESHOLD then
		local splashDamage = absorbed * CONSTANTS.SPLASH_RATIO
		local splashKilled = {}

		for _, neighbour in ipairs(panel.neighbours) do
			if neighbour.hp > 0 then
				neighbour.hp = math.max(0, neighbour.hp - splashDamage)
				local neighbourFraction = neighbour.maxHp > 0 and (neighbour.hp / neighbour.maxHp) or 0
				if structure.onPanelDamaged then
					-- Splash victims deliberately pass NO hitPosition: the blast
					-- didn't land on them, it bled into them from a neighbour, so
					-- their damage should read as general spalling from the panel
					-- centre rather than a directed impact crater.
					structure.onPanelDamaged(neighbour, neighbourFraction, nil)
				end
				if neighbour.hp <= 0 then
					table.insert(splashKilled, neighbour)
				end
			end
		end

		-- Destroyed as a separate pass, after every neighbour has taken its
		-- share -- so one neighbour's destruction can never affect another
		-- neighbour still being evaluated in the loop above (splash does not
		-- chain, by construction rather than by accident).
		for _, neighbour in ipairs(splashKilled) do
			StructureManager.destroyPanel(handle, neighbour)
		end
	end

	StructureManager.checkCollapse(handle)

	return overkill
end

-- Destroys the panel's Part (so occlusion stops for that line only) but keeps
-- the panel record so adjacency stays intact for its neighbours (Decision 3
-- lets a broken panel still matter for splash bookkeeping / coverage counts).
function StructureManager.destroyPanel(handle, panel)
	if panel.part then
		partToPanel[panel.part] = nil
		-- A multi-part panel is NOT destroyed here: its `onDestroyed` hook owns
		-- the teardown so the caller can animate the whole wedge out (Earth
		-- Fortress sinks it back into the ground) instead of having it vanish
		-- mid-frame. Single-part panels keep the original destroy-immediately
		-- behaviour the wall relies on.
		if not panel.parts then
			panel.part:Destroy()
		end
		panel.part = nil
	end

	-- Untrack every part of a multi-part panel up front, so the dying wedge
	-- stops resolving to this panel immediately -- even while its pieces are
	-- still visibly present through the sink animation.
	if panel.parts then
		for _, part in ipairs(panel.parts) do
			partToPanel[part] = nil
		end
	end

	panel.hp = 0

	if panel.onDestroyed then
		panel.onDestroyed()
	end

	-- Structure-level notification (design.md Decision 3), distinct from the
	-- per-panel teardown hook above -- fires for direct destruction, splash
	-- destruction, and passive decay alike (whatever the caller passed).
	local structure = structures[handle]
	if structure and structure.onPanelDestroyed then
		structure.onPanelDestroyed(panel)
	end
end

function StructureManager.checkCollapse(handle)
	local structure = structures[handle]
	if not structure then return end

	for _, panel in ipairs(structure.panels) do
		if panel.hp > 0 then return end
	end

	StructureManager.unregister(handle)
end

-- ===== AoE coverage fraction =====

-- Samples panels between `origin` and `targetPos`: any panel whose center is
-- within `SAMPLE_HALF_WIDTH` studs of the origin->target line, and closer to
-- origin than the target is, counts as "facing". Returns the mitigated
-- fraction (intact facing panels / total facing panels) and the list of
-- intact facing panels (for splitting absorbed damage across them). A blast
-- origin inside the structure faces no panels on the origin->target line, so
-- this naturally returns 0 with no special-casing (Decision 4).
local SAMPLE_HALF_WIDTH = 6

function StructureManager.coverageFraction(handle, origin, targetPos)
	local structure = structures[handle]
	if not structure then return 0, {} end

	local toTarget = targetPos - origin
	local targetDistance = toTarget.Magnitude
	if targetDistance <= 0 then return 0, {} end
	local direction = toTarget / targetDistance

	local facing = {}
	local intactFacing = {}

	for _, panel in ipairs(structure.panels) do
		if panel.part then
			local toPanel = panel.part.Position - origin
			local along = toPanel:Dot(direction)
			if along > 0 and along < targetDistance then
				local lateral = (toPanel - direction * along).Magnitude
				if lateral <= SAMPLE_HALF_WIDTH then
					table.insert(facing, panel)
					if panel.hp > 0 then
						table.insert(intactFacing, panel)
					end
				end
			end
		end
	end

	if #facing == 0 then return 0, {} end
	return #intactFacing / #facing, intactFacing
end

-- Mitigates a radial hit against every currently-standing structure between
-- `origin` and `targetPos`, applying the absorbed share to each structure's
-- intact facing panels (split evenly) and returning the damage fraction that
-- actually reaches the target after all structures have taken their share.
-- Multiple structures compound multiplicatively: two domes each mitigating
-- 50% leave 25% reaching the target, not 0% (Decision 4 doesn't specify
-- multi-structure stacking since only one structure exists at a time in this
-- change's scope, but this is the non-surprising generalization).
function StructureManager.applyCoverageDamage(origin, targetPos, effectiveDamage)
	local remainingFraction = 1

	for _, handle in ipairs(StructureManager.allHandles()) do
		-- coverageFraction's return IS the mitigated fraction (design.md Decision
		-- 4: "2 of 3 facing panels intact -> 67% mitigated"), not the fraction
		-- that gets through -- a fully-intact facing wall (fraction = 1) blocks
		-- everything, an untouched line (no facing panels) returns 0 and blocks
		-- nothing.
		local mitigated, intactFacing = StructureManager.coverageFraction(handle, origin, targetPos)
		if mitigated > 0 and #intactFacing > 0 then
			local absorbedTotal = effectiveDamage * remainingFraction * mitigated
			local perPanel = absorbedTotal / #intactFacing
			for _, panel in ipairs(intactFacing) do
				-- Overkill from a radial splash-share isn't passed to the target
				-- (Decision 4 mitigates the target's own share separately, via
				-- remainingFraction below -- panels absorbing their split of the
				-- blast don't ALSO forward a second helping to the target).
				StructureManager.applyDamage(handle, panel, perPanel)
			end
			remainingFraction *= (1 - mitigated)
		end
	end

	return remainingFraction
end

-- ===== Passive decay =====

-- The loop body itself. Connected/disconnected by ensureDecayLoop and
-- releaseDecayLoop above rather than at require time -- see their comment.
decayStep = function(dt)
	local now = os.clock()
	for handle, structure in pairs(structures) do
		-- Grace period: the structure stands at full strength and still takes
		-- damage normally, it just doesn't bleed HP on a timer yet.
		if structure.decaying and now >= (structure.decayStartsAt or 0) then
			local decayThisFrame = CONSTANTS.DECAY_RATE * dt
			for _, panel in ipairs(structure.panels) do
				if panel.hp > 0 then
					panel.hp = math.max(0, panel.hp - decayThisFrame)
					-- Deliberately NO onPanelDamaged here (design.md Decision 4) --
					-- this loop runs every Heartbeat for every panel, and a damage
					-- event per frame would flood replication for drift no player
					-- can perceive frame-to-frame. Destruction is still reported;
					-- only the per-frame damage tick is silent.
					if panel.hp <= 0 then
						StructureManager.destroyPanel(handle, panel)
					end
				end
			end
			StructureManager.checkCollapse(handle)
		end
	end
end

return StructureManager
