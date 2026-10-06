--[[
	NPC movement + combat AI controller (openspec/changes/npc-combat-ai).

	Owns per-NPC state (one table per tagged instance, not one Script
	instance per NPC — see design.md Decision 2). Movement/targeting logic
	lives here; actual damage resolution does not — basic/heavy attacks are
	handed off to the existing non-player combat entry point
	(Events.CombatDummyServer -> CombatHandler's Sets["M1"] ->
	CombatManager), the same pipeline players use (design.md Decision 3).

	Evasive dashing is multi-directional (Forward/Backward/Left/Right, picked
	relative to the NPC's own facing) and can chain into a follow-up M1
	("dash-hit"), mirroring StarterCharacterScripts/Animate's player Dash() —
	minus its curving trajectory and weapon-type animation branching, which
	don't apply to NPCs (single melee weapon, no client to render a curve for).

	Server-efficiency design: this Script owns NO RunService connections.
	Every awake NPC is stepped by one shared task loop (AI_TICK_INTERVAL,
	bottom of file); dash motion is a single engine-side TweenService tween;
	block-facing runs from the shared tick; cooldowns are os.clock()
	timestamps, not task.delay-flipped flags; and an NPC whose audience
	leaves ActivationRadius goes fully back to sleep (2s poll only). All
	combat timings copy the player formulas in GeneralTool.local.luau /
	Animate/init.local.luau — see tryAttack/dashAway comments for the map.

	Known gaps, intentional for this change (see design.md):
	- Skill attacks are not wired up: there is no non-player equivalent of
	  MeleeServerBindable, so NPCBehaviors configs must not include "Skill"
	  in AttackPool until that entry point exists.
	- Party/follow-a-leader behavior (a separate concept from chasing a
	  combat target, which IS implemented via combatMovement) is out of
	  scope. ReplicatedStorage/Forbidden/AI, which the legacy scripts used
	  for that, is confirmed absent from this project and not needed —
	  target-chase movement here uses plain Humanoid:MoveTo/BodyGyro only.
	- Require paths for ServerScriptService.PlayerData.* mirror what
	  CharacterManager.luau/CombatHandler already use successfully; no
	  Rojo project file is present in this repo to verify them independently.
]]

local CollectionService = game:GetService("CollectionService")
local TweenService = game:GetService("TweenService")
local Players = game:GetService("Players")
local Debris = game:GetService("Debris")
local SSS = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")
local RS = game:GetService("ReplicatedStorage")

local NPCBehaviors = require(script.Parent.NPCBehaviors)
local ToolManager = require(SSS.PlayerData.ToolManager)
local itemIndex = require(RS.Modules.Index.Items)
local hbTypes = require(SSS.Combat.hbTypes)

local Events = RS:WaitForChild("Events")
local CombatDummyServer : BindableEvent = Events.CombatDummyServer

local itemFolder = RS:WaitForChild("Items")
local EntitiesFolder = workspace:WaitForChild("Entities")

--========== Constants ==========--

-- One shared scheduler loop steps every active NPC at this interval instead of
-- a per-NPC RunService.Heartbeat connection (server-efficiency requirement:
-- zero per-frame server work per NPC; 10Hz is plenty for MoveTo/BodyGyro
-- steering and decision rolls, both of which physics smooths between updates).
local AI_TICK_INTERVAL = 0.1
local TARGET_SCAN_INTERVAL = 1
local ACTIVATION_CHECK_INTERVAL = 2
local POPULATION_CHECK_INTERVAL = 10 -- watchdog sweep period, see maintainPopulation
local WANDER_MAX_ATTEMPTS = 10
local WANDER_IDLE_MIN, WANDER_IDLE_MAX = 3, 8
local STRAFE_THROTTLE = 0.5

local AnimationIds = {
	idle = "rbxassetid://16728068404",
	walk = "rbxassetid://16728077926",
	run = "rbxassetid://16759568078",
	dashW = "rbxassetid://140238075772318",
	dashA = "rbxassetid://123579975328490",
	dashD = "rbxassetid://18114685011",
	dashS = "rbxassetid://18114678113",
	Block = "rbxassetid://15303985966",
	hit1 = "rbxassetid://114629139490271",
	hit2 = "rbxassetid://115820319491897",
	hit3 = "rbxassetid://129456243118453",
	dazed = "rbxassetid://13683531201", -- matches Animate/init.local.luau's AnimSystem.Animations.dazed
}
local HIT_REACTION_NAMES = { "hit1", "hit2", "hit3" }

-- Mirrors the direction set players get from StarterCharacterScripts/Animate's
-- Dash() (W/A/D/S relative to the character's own facing), and that dash's
-- exact numbers: Timing.dashDuration = .4, Misc.dashSpeed = 150 decaying as
-- speed = 150*(1-t)^2 + 5, dash state held for dashCD/6 after the motion, and
-- an M1 pressed inside the first 0.25s converting into a dash-hit.
local DASH_DURATION = 0.4      -- Animate: Timing.dashDuration
local DASH_SPEED = 150         -- Animate: Misc.dashSpeed
local DASH_END_SPEED = 5       -- Animate: the "+ 5" floor of its decay curve
local DASH_SETTLE_FRACTION = 1 / 6 -- Animate: task.wait(dashCD/6) before dash state clears
local DASH_HIT_EXTRA_CD_FRACTION = 1 / 4 -- Animate: extra task.wait(dashCD/4) after a dash-hit
local DASH_HIT_DELAY = 0.1     -- fires the follow-up M1 inside the player's 0.25s dash-hit window
local DASH_DIRECTIONS = { "Forward", "Backward", "Left", "Right" }
local DASH_ANIMATION_BY_DIRECTION = {
	Forward = "dashW",
	Backward = "dashS",
	Left = "dashA",
	Right = "dashD",
}

local function getDashVector(hrp, direction)
	if direction == "Forward" then
		return hrp.CFrame.LookVector
	elseif direction == "Left" then
		return -hrp.CFrame.RightVector
	elseif direction == "Right" then
		return hrp.CFrame.RightVector
	end
	return -hrp.CFrame.LookVector -- Backward
end

--========== Small helpers ==========--

local function newConnectionTracker()
	return {
		list = {},
		add = function(self, name, event, callback)
			if self.list[name] then
				self.list[name]:Disconnect()
			end
			self.list[name] = event:Connect(callback)
		end,
		cleanup = function(self)
			for name, connection in pairs(self.list) do
				connection:Disconnect()
				self.list[name] = nil
			end
		end,
	}
end

local function getFlag(container, name)
	local value = container:FindFirstChild(name)
	return value ~= nil and value.Value == true
end

local function isValidTarget(target, npc)
	return target ~= npc.instance
		and not CollectionService:HasTag(target, npc.tag)
		and target:FindFirstChild("HumanoidRootPart") ~= nil
		and target:FindFirstChild("Humanoid") ~= nil
		and target:FindFirstChild("AliveData") ~= nil
		and target.Humanoid.Health > 0
end

local function isPlayerNearby(npc)
	for _, player in ipairs(Players:GetPlayers()) do
		local character = player.Character
		local hrp = character and character:FindFirstChild("HumanoidRootPart")
		if hrp and (hrp.Position - npc.centerPoint).Magnitude <= npc.config.ActivationRadius then
			return true
		end
	end
	return false
end

--========== Weapon setup (Requirement: Catalog Weapon Equipping) ==========--

local function equipWeapon(npc)
	local weaponItem = npc.config.WeaponItem
	if not weaponItem then
		return false
	end

	if not itemIndex.Index[weaponItem] then
		warn(("[NPCController] %s (tag %s) configured with unknown weapon item %q — no entry in itemIndex.Index. This NPC will not be able to attack.")
			:format(npc.instance.Name, npc.tag, tostring(weaponItem)))
		return false
	end

	local existingWeapons = ToolManager.dataBase.modelNames[npc.instance]
	if not (existingWeapons and #existingWeapons > 0) then
		ToolManager.NewWeaponDummy(npc.instance, weaponItem, npc.config.WeaponBodyPart)
		ToolManager.EquipDummy(npc.instance)
	end

	return true
end

local function getWeaponSwingData(npc)
	local template = npc.config.WeaponItem and itemFolder:FindFirstChild(npc.config.WeaponItem)
	local stats = template and template:FindFirstChild("Stats")
	local swings = stats and stats:FindFirstChild("Swings")
	local swingSpeed = stats and stats:FindFirstChild("SwingSpeed")
	return (swings and swings.Value) or 1, (swingSpeed and swingSpeed.Value) or 0.75
end

-- Player M1/Heavy swing animations are loaded and played entirely by a
-- LocalScript (StarterCharacterScripts/GeneralTool.local.luau), keyed off
-- ReplicatedStorage/Animations/<ToolType>/<WeaponType>/ (numbered tracks
-- "1".."4" for combo, "Critical" for heavy) — GeneralTool's own
-- `animationFolders` table maps ToolType names ("Melee", "Magic", "Archery")
-- directly to children of ReplicatedStorage/Animations, so `Animations/Melee`
-- IS the ToolType folder, not a container one level above it. NPCs never get
-- StarterCharacterScripts cloned into them (that only happens for a real
-- Player.Character), so nothing ever plays a swing animation for them unless
-- done here, server-side, mirroring that same folder/keying.
local AnimationsRoot = RS:WaitForChild("Animations")

local function loadAttackAnimations(npc)
	local template = npc.config.WeaponItem and itemFolder:FindFirstChild(npc.config.WeaponItem)
	if not template then
		return {}
	end

	local toolType = template:FindFirstChild("ToolType")
	local stats = template:FindFirstChild("Stats")
	local weaponType = stats and stats:FindFirstChild("WeaponType")
	if not (toolType and weaponType) then
		warn(("[NPCController] %s: weapon %q missing ToolType/Stats.WeaponType — no attack animations loaded.")
			:format(npc.instance.Name, npc.config.WeaponItem))
		return {}
	end

	local typeFolder = AnimationsRoot:FindFirstChild(toolType.Value)
	local weaponFolder = typeFolder and typeFolder:FindFirstChild(weaponType.Value)
	if not weaponFolder then
		warn(("[NPCController] %s: no Animations/%s/%s folder found — no attack animations loaded.")
			:format(npc.instance.Name, tostring(toolType.Value), tostring(weaponType.Value)))
		return {}
	end

	local tracks = {}
	for _, animObj in ipairs(weaponFolder:GetChildren()) do
		tracks[tonumber(animObj.Name) or animObj.Name] = npc.animator:LoadAnimation(animObj)
	end

	if not tracks[1] then
		warn(("[NPCController] %s: Animations/%s/%s has no child named \"1\" — combo swings won't animate. Found: %s")
			:format(npc.instance.Name, toolType.Value, weaponType.Value, table.concat((function()
				local names = {}
				for _, c in ipairs(weaponFolder:GetChildren()) do table.insert(names, c.Name) end
				return names
			end)(), ", ")))
	end
	if not tracks["Critical"] then
		warn(("[NPCController] %s: Animations/%s/%s has no child named \"Critical\" — Heavy attacks won't animate.")
			:format(npc.instance.Name, toolType.Value, weaponType.Value))
	end

	return tracks
end

--========== Movement ==========--

local function updateMovement(npc)
	-- Ragdolled: physics owns the character, not the Humanoid — forcing
	-- WalkSpeed/animations here would fight the ragdoll and look broken.
	if getFlag(npc.aliveData, "Cutscene") or getFlag(npc.aliveData, "Ragdoll") then
		return
	end

	-- Dazed: the dazedChanged listener (initializeNPC) owns animation
	-- playback while this is true (stops every track, plays `dazed`) —
	-- without bailing here, this function would stomp that track within one
	-- tick, since it unconditionally plays idle/walk/run based on velocity
	-- with no awareness of Dazed. Matches the real player's SetSpeed, which
	-- also zeroes WalkSpeed while AnimSystem.States.Dazed is true.
	if getFlag(npc.aliveData, "Dazed") then
		npc.humanoid.WalkSpeed = 0
		return
	end

	local anims = npc.animations
	local moving = npc.hrp.AssemblyLinearVelocity.Magnitude > 0.5

	if not moving then
		npc.movementStates.running = false
		npc.movementStates.walking = false
		if not anims.idle.IsPlaying then anims.idle:Play() end
		anims.walk:Stop()
		anims.run:Stop()
	elseif npc.movementStates.running then
		npc.movementStates.walking = false
		if not anims.run.IsPlaying then anims.run:Play() end
		anims.idle:Stop()
		anims.walk:Stop()
	else
		npc.movementStates.walking = true
		if not anims.walk.IsPlaying then anims.walk:Play() end
		anims.idle:Stop()
		anims.run:Stop()
	end

	local speed, jumpPower = 10, 50
	if getFlag(npc.aliveData, "Stun") then
		speed, jumpPower = 3, 20
	elseif npc.movementStates.running then
		speed, jumpPower = 20, 45
	end
	if npc.states.distance then
		speed = 5
	end

	npc.humanoid.WalkSpeed = speed
	npc.humanoid.JumpPower = jumpPower
end

local function wanderStep(npc)
	if npc.currentPathfinding or npc.dead or not npc.active then
		return
	end
	npc.currentPathfinding = true

	local destination = npc.hrp.Position
	local attempts = 0
	repeat
		destination = npc.centerPoint + Vector3.new(
			math.random(-npc.config.WanderRadius, npc.config.WanderRadius), 0,
			math.random(-npc.config.WanderRadius, npc.config.WanderRadius)
		)
		attempts += 1
		if attempts >= WANDER_MAX_ATTEMPTS then
			destination = npc.hrp.Position
			break
		end
	until (destination - npc.centerPoint).Magnitude <= npc.config.WanderRadius

	npc.movementStates.running = false
	npc.humanoid:MoveTo(destination)
	-- MoveToFinished can hang forever instead of firing if the Humanoid dies
	-- or gets BreakJoints()'d mid-move (handleDeath does exactly this) — the
	-- move request is orphaned by the broken/destroyed Humanoid and nothing
	-- ever signals completion. A bare :Wait() here parked this coroutine
	-- permanently, which is what surfaced as a "Script timeout: exhausted
	-- allowed execution time" pointing at this call: Studio's watchdog
	-- eventually kills the whole script thread, not just this one stuck
	-- coroutine. task.wait as a timeout fallback guarantees this always
	-- eventually resumes and clears currentPathfinding either way.
	local moveToFinishedEvent = npc.humanoid.MoveToFinished
	local resumed = false
	local connection
	connection = moveToFinishedEvent:Connect(function()
		resumed = true
	end)
	local waited = 0
	while not resumed and waited < 8 and not npc.dead do
		task.wait(0.1)
		waited += 0.1
	end
	connection:Disconnect()

	npc.currentPathfinding = false

	-- Re-check active/dead after the wait, not just before it — deactivate()
	-- cancels the in-flight MoveTo (which unblocks MoveToFinished immediately)
	-- specifically so this bails here instead of sleeping through the full
	-- idle window and only then noticing it's supposed to be asleep.
	if npc.states.wander and npc.active and not npc.dead then
		task.wait(math.random(WANDER_IDLE_MIN, WANDER_IDLE_MAX))
	end
end

local function createFacingGyro(hrp, targetPosition)
	local gyro = hrp:FindFirstChild("BodyGyro")
	if not gyro then
		gyro = Instance.new("BodyGyro")
		gyro.D = 500
		gyro.MaxTorque = Vector3.new(0, 400000, 0)
		gyro.P = 3000
		gyro.Parent = hrp
	end
	gyro.CFrame = CFrame.lookAt(hrp.Position, targetPosition)
	return gyro
end

local function combatMovement(npc)
	local target = npc.target
	if not target or not target:FindFirstChild("HumanoidRootPart") then
		return
	end
	-- Don't steer into/away from the target while ragdolled, cutscened, or
	-- dazed — same reasoning as updateMovement: the dazedChanged listener
	-- (or physics/the cutscene) owns the character's animation/position then,
	-- MoveTo/BodyGyro calls here would just fight it.
	if getFlag(npc.aliveData, "Cutscene") or getFlag(npc.aliveData, "Ragdoll") or getFlag(npc.aliveData, "Dazed") then
		return
	end
	local targetHRP = target.HumanoidRootPart
	local distance = (targetHRP.Position - npc.hrp.Position).Magnitude
	npc.movementStates.running = distance > npc.config.ChaseRadius

	-- Holding a block: stand and keep facing the attacker (CombatManager only
	-- honors a block when the blocker faces the hit — see tryEvade). This runs
	-- from the shared tick loop, replacing the old per-block Heartbeat.
	if getFlag(npc.aliveData, "Block") then
		createFacingGyro(npc.hrp, targetHRP.Position)
		return
	end

	if npc.states.distance then
		if os.clock() - npc.combatSettings.strafeTime < STRAFE_THROTTLE then
			return
		end
		npc.combatSettings.strafeTime = os.clock()
		createFacingGyro(npc.hrp, targetHRP.Position)
		local backward = -npc.hrp.CFrame.LookVector * math.random(3, 6)
		npc.humanoid:MoveTo(npc.hrp.Position + backward)
		return
	end

	if distance > npc.config.ChaseRadius then
		local gyro = npc.hrp:FindFirstChild("BodyGyro")
		if gyro then
			gyro:Destroy()
		end
		-- Aim short of the target's exact position by MinEngageDistance rather
		-- than walking straight into it — MoveTo has no concept of "stop before
		-- arriving", and Humanoid/Humanoid collision otherwise visibly shoves
		-- the two characters into each other once the NPC closes to melee
		-- range, since ChaseRadius only stops the chase, it doesn't reserve
		-- any standoff space.
		local towardNPC = (npc.hrp.Position - targetHRP.Position)
		local standoff = towardNPC.Magnitude > 0.01 and towardNPC.Unit or Vector3.new(0, 0, 1)
		npc.humanoid:MoveTo(targetHRP.Position + standoff * npc.config.MinEngageDistance)
	elseif distance < npc.config.MinEngageDistance then
		-- Already inside the reserved standoff space (e.g. the target walked
		-- into the NPC, or the NPC closed in during the last attack's windup)
		-- — back off a step instead of just standing there overlapping them.
		createFacingGyro(npc.hrp, targetHRP.Position)
		local away = (npc.hrp.Position - targetHRP.Position)
		local awayDir = away.Magnitude > 0.01 and away.Unit or Vector3.new(0, 0, 1)
		npc.humanoid:MoveTo(npc.hrp.Position + awayDir * (npc.config.MinEngageDistance - distance))
	else
		createFacingGyro(npc.hrp, targetHRP.Position)
	end
end

-- Matches GeneralTool.local.luau's own entry guard set exactly (its private
-- validating() plus the per-action Ragdoll/cutscene/dazed checks inlined into
-- MeleeM1/HeavyAttack/handleBlock) — a real player can't so much as start a
-- swing or a block while parried, stunned, dazed, ragdolled, or mid-
-- cutscene/ability. The NPC previously only checked Stun (and only for
-- attacks, not evasive actions), so it could start — and, worse, LAND — an
-- attack or a block while it was itself being hit-reacted, mid an
-- ability/cutscene, or ragdolled. That's what read as "hits me while it's
-- getting hit or in an ability/cutscene".
local function canStartAction(npc)
	return not getFlag(npc.aliveData, "Stun")
		and not getFlag(npc.aliveData, "Parried")
		and not getFlag(npc.aliveData, "Dazed")
		and not getFlag(npc.aliveData, "Cutscene")
		and not getFlag(npc.aliveData, "Ragdoll")
end

--========== Evasive actions (Requirement: Evasive Actions) ==========--

-- Forward-declared: dashAway's dash-hit follow-up calls tryAttack (defined
-- further below, in the Attacks section) — `local function` doesn't make a
-- name visible to code written earlier in the file, so it has to be declared
-- here first and assigned later without the `local` keyword.
local tryAttack

-- Multi-directional, mirroring the player's Forward/Backward/Left/Right dash
-- (StarterCharacterScripts/Animate's Dash()). Also mirrors that dash's
-- "dash-hit" tech: an M1 can fire out of the dash's opening moments (the
-- player's 0.25s DashHitWindow; here rolled up front, fired at DASH_HIT_DELAY).
-- Deliberately NOT replicated: the player system's mid-dash curving
-- trajectory (BodyGyro re-orientation) and weapon-type-specific dash-attack
-- animation branching (dashM1W/dashMagicM1W/etc.) — NPCs only ever carry one
-- melee weapon (design.md), so that branching has nothing to switch between;
-- the dash-hit here reuses tryAttack's own M1 firing as-is.
local function dashAway(npc)
	-- A held block (ActiveBlock/AliveData.Block) doesn't get cleared just
	-- because evasiveReadyAt happens to roll "Dash" next — tryEvade's Block
	-- and Dash branches are otherwise independent, so without this an NPC
	-- that's mid-block could dash off while still holding the block flag,
	-- reading as "blocking and dashing at the same time". Real players can't
	-- do this either: Animate's Dash() is one of the actions gated behind
	-- canDash, and starting a block-hold (GeneralTool's handleBlock) is a
	-- separate mutually-exclusive state the player can't dash out of without
	-- first releasing block. Drop it the same way tryEvade's own Block-release
	-- branch does (CombatDummyServer "Block" false is the only path that
	-- actually clears CombatManager's parry bookkeeping too).
	if npc.aliveData:FindFirstChild("ActiveBlock") then
		npc.aliveData.ActiveBlock:Destroy()
		npc.animations.Block:Stop()
		CombatDummyServer:Fire(npc.instance, "Block", false)
	end

	local direction = DASH_DIRECTIONS[math.random(1, #DASH_DIRECTIONS)]
	local dashVector = getDashVector(npc.hrp, direction)

	npc.movementStates.dashing = true
	npc.animations[DASH_ANIMATION_BY_DIRECTION[direction]]:Play()

	-- Players trigger dash VFX/SFX (StarterPlayerScripts/Replicator/Misc/
	-- Movements.luau's dash effect) by firing ReplicatedStorage/Events/
	-- ReplicatorClient to the server, which fans it out to nearby clients via
	-- hbTypes.replicateToClient. That fire-to-server leg only works from a
	-- real Player's LocalScript, which NPCs never have — so call the same
	-- server-side fan-out helper directly instead of trying to go through the
	-- (player-only) remote hop.
	hbTypes.replicateToClient(npc.instance, {
		ModuleName = "Movements",
		FunctionName = "dash",
		Action = "Dash",
	}, nil, nil, 100)

	local rollVelocity = Instance.new("BodyVelocity")
	rollVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
	rollVelocity.P = 9e9
	rollVelocity.Velocity = dashVector * DASH_SPEED
	rollVelocity.Parent = npc.hrp

	-- The player dash decays as speed = dashSpeed*(1-t)^2 + endSpeed. A
	-- Quad/Out tween from dashSpeed to endSpeed evaluates to exactly that
	-- same curve (v0 + (v1-v0)*(1-(1-t)^2) = 5 + 145*(1-t)^2), and it runs
	-- entirely engine-side — no per-frame Lua callback (server-efficiency
	-- requirement; this replaced a RunService.Heartbeat connection).
	local tween = TweenService:Create(
		rollVelocity,
		TweenInfo.new(DASH_DURATION, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
		{ Velocity = dashVector * DASH_END_SPEED }
	)
	tween:Play()

	-- Roll the dash-hit follow-up up front (players earn it by pressing M1
	-- inside the first 0.25s; the NPC "decides" instantly and fires it a
	-- beat into the dash so the motion visibly starts first).
	local dashHit = npc.weaponEquipped and math.random() < npc.config.DashHitChance

	-- Player dash lockout, from Animate's Dash(): the motion, then
	-- task.wait(dashCD/6) before dash state clears, then task.wait(dashCD/4)
	-- extra if a dash-hit happened, then task.wait(dashCD) before canDash.
	local dashCD = npc.config.DashCooldown
	npc.combatSettings.dashReadyAt = os.clock()
		+ DASH_DURATION
		+ dashCD * DASH_SETTLE_FRACTION
		+ (dashHit and dashCD * DASH_HIT_EXTRA_CD_FRACTION or 0)
		+ dashCD

	if dashHit then
		task.delay(DASH_HIT_DELAY, function()
			if npc.dead then
				return
			end
			-- Cut the dash animation/motion short so the swing track is
			-- clearly visible instead of blending/fighting with the still-
			-- playing dash track (both otherwise run at the same priority
			-- on the same Animator). tryAttack re-checks cooldown/stun/
			-- target/range itself, so it's safe to just offer the attempt.
			tween:Cancel()
			if rollVelocity.Parent then
				rollVelocity:Destroy()
			end
			npc.animations[DASH_ANIMATION_BY_DIRECTION[direction]]:Stop()
			npc.movementStates.dashing = false
			task.spawn(tryAttack, npc)
		end)
	else
		task.delay(DASH_DURATION, function()
			if rollVelocity.Parent then
				rollVelocity:Destroy()
			end
			-- Animate holds Dash.Value/dashing through a dashCD/6 settle
			-- after the motion before clearing them — mirrored here.
			task.delay(dashCD * DASH_SETTLE_FRACTION, function()
				npc.movementStates.dashing = false
			end)
		end)
	end
end

local function tryEvade(npc)
	local now = os.clock()
	if now < npc.combatSettings.evasiveReadyAt or not canStartAction(npc) then
		return
	end

	local pool = npc.config.EvasivePool
	local choice = pool[math.random(1, #pool)]
	local blockVolume = npc.aliveData:FindFirstChild("BlockVolume")
	if blockVolume and blockVolume.Value < npc.config.MinBlockResource then
		choice = "Dash"
	end

	-- Players can't dash again until Animate's canDash lockout expires
	-- (dashReadyAt, set by dashAway) — a Dash choice that lands inside that
	-- lockout falls back to Block, unless Block was just ruled out by low
	-- block resource, in which case there's no legal evasive this cycle.
	if choice == "Dash" and now < npc.combatSettings.dashReadyAt then
		if blockVolume and blockVolume.Value < npc.config.MinBlockResource then
			return
		end
		choice = "Block"
	end

	-- Decision pacing: no new evade roll until EvasiveCooldown passes — and a
	-- dash also blanks decisions through its own motion + settle window so an
	-- attack can't be rolled mid-dash (the full dash *cooldown* only gates
	-- further dashes, matching the player, who can M1 out of a finished dash
	-- long before canDash returns).
	local cooldown = npc.config.EvasiveCooldown
	if choice == "Dash" then
		cooldown = math.max(cooldown, DASH_DURATION + npc.config.DashCooldown * DASH_SETTLE_FRACTION)
	end
	npc.combatSettings.evasiveReadyAt = now + cooldown

	if choice == "Block" then
		if npc.aliveData:FindFirstChild("ActiveBlock") then
			npc.aliveData.ActiveBlock:Destroy()
			npc.animations.Block:Stop()
			-- Releasing: CombatDummyServer's own "Block" branch clears
			-- Block/Parry itself (init.legacy.luau ~line 240) — this is the
			-- only path that actually opens a parry window (below), so route
			-- through it both ways rather than poking AliveData directly.
			CombatDummyServer:Fire(npc.instance, "Block", false)
		else
			npc.animations.Block:Play()
			local marker = Instance.new("BoolValue")
			marker.Name = "ActiveBlock"
			marker.Parent = npc.aliveData

			-- Starting a block: CombatDummyServer's "Block" branch sets
			-- AliveData.Block AND opens a short AliveData.Parry window (with
			-- its own cooldown via CombatManager.parrys), exactly like a real
			-- player's Combat:FireServer("Block", true). Setting Block.Value
			-- directly (the old code) skipped that branch entirely, so an NPC
			-- could block damage but could never actually parry an attacker.
			CombatDummyServer:Fire(npc.instance, "Block", true)

			-- CombatManager only mitigates a hit as a block when the blocker is
			-- also roughly facing the attacker (direction:Dot(lookDirection) >
			-- -0.6, see Combat/CombatManager.luau's handleMeleeTaggedTarget/AOE).
			-- While ActiveBlock is up, combatMovement()'s block branch keeps the
			-- BodyGyro aimed at the target from the shared tick loop — no
			-- dedicated per-block Heartbeat connection needed.

			if math.random(1, 3) == 1 then
				task.delay(math.random(1, 6), function()
					-- npc.dead alone isn't sufficient: it's only set by the
					-- Humanoid.Died listener, which can lag behind the instance
					-- actually losing its AliveData folder (e.g. torn down by
					-- BreakJoints/ragdoll teardown, or replaced by a respawn
					-- racing this same NPC — see the population-watchdog fix
					-- above). Firing CombatDummyServer against a Character
					-- missing AliveData crashes CombatHandler's "Block" branch
					-- (direct `character.AliveData` indexing, no FindFirstChild
					-- guard there) — checked here instead since that's the
					-- caller with the extra context to just not fire at all.
					if npc.dead or not npc.instance.Parent or not npc.aliveData.Parent then
						return
					end
					if npc.aliveData:FindFirstChild("ActiveBlock") then
						npc.aliveData.ActiveBlock:Destroy()
						npc.animations.Block:Stop()
						CombatDummyServer:Fire(npc.instance, "Block", false)
					end
				end)
			end
		end
	elseif choice == "Dash" then
		dashAway(npc)
	end
end

--========== Attacks (Requirement: Attack Decision and Execution via Combat Pipeline) ==========--

function tryAttack(npc)
	if npc.combatSettings.masterCD or not canStartAction(npc) then
		return
	end
	if not npc.weaponEquipped then
		return
	end
	-- Don't swing out of an active block — a dash-hit follow-up can still
	-- interrupt a dash (dashAway drops movementStates.dashing itself), but a
	-- held block must be explicitly dropped by tryEvade before attacking again.
	if getFlag(npc.aliveData, "Block") then
		return
	end
	if npc.movementStates.dashing then
		return
	end
	local target = npc.target
	if not target or not isValidTarget(target, npc) then
		return
	end
	if (target.HumanoidRootPart.Position - npc.hrp.Position).Magnitude > npc.config.ChaseRadius then
		return
	end

	npc.combatSettings.masterCD = true

	-- Player combo-reset window is SwingSpeed * 3 since the last swing started
	-- (GeneralTool's MeleeM1: `time() - lastHit > SwingSpeed.Value * 3`), not a
	-- fixed constant — matched here.
	if os.clock() - npc.combatSettings.lastHit > npc.weaponSwingSpeed * 3 then
		npc.combatSettings.combo = 1
	end
	npc.combatSettings.lastHit = os.clock()

	local attackPool = npc.config.AttackPool
	local chosen = attackPool[math.random(1, #attackPool)]
	-- Players have a dedicated heavy cooldown on top of everything else
	-- (HeavySettings: `time() - lastHeavy < cooldown` → reject). The NPC
	-- falls back to an M1 instead of wasting the decision entirely.
	if chosen == "Heavy" and os.clock() - npc.combatSettings.lastHeavy < npc.config.HeavyCooldown then
		chosen = "M1"
	end
	local action = (chosen == "Heavy") and "Melee Heavy" or "Melee M1"

	local swingKey = chosen == "Heavy" and "Critical" or npc.combatSettings.combo
	local swingTrack = npc.attackAnimations[swingKey]
	if swingTrack then
		swingTrack:Play()
	else
		warn(("[NPCController] %s: no loaded attack animation for key %q (combo=%d) — swing will be silent/invisible.")
			:format(npc.instance.Name, tostring(swingKey), npc.combatSettings.combo))
	end

	-- Mirrors GeneralTool.local.luau's own windup: a real player's M1/Heavy
	-- doesn't fire Combat:FireServer (and thus doesn't do its live hitbox
	-- overlap check) until well into the swing animation (task.wait(SwingSpeed
	-- * .85) for M1, HeavySettings.windupTime for Heavy) — the hit only
	-- registers once the weapon has visually started moving toward the
	-- target, and a target that dashed/moved away during the windup is
	-- naturally out of range by then. Firing CombatDummyServer immediately
	-- (the old behavior) meant the NPC's damage landed at frame 0 of the
	-- swing, before the animation had moved at all, and hit players
	-- regardless of what they were doing mid-windup. Waiting here, then
	-- re-validating the target is still alive/in range right before firing,
	-- reproduces both the timing and the "can dodge out of the window" feel.
	if chosen == "Heavy" then
		task.wait(npc.config.HeavyWindupTime)
	else
		task.wait(npc.weaponSwingSpeed * 0.85)
	end

	-- npc.humanoid.Health is checked directly alongside npc.dead: npc.dead is
	-- only set inside handleDeath (a Humanoid.Died listener), so a coroutine
	-- resumption ordering hiccup between Health hitting 0 and that listener
	-- actually running must not let a dead NPC's queued swing still land.
	--
	-- Mirrors MeleeM1's own post-windup interrupt check (`if States.faint or
	-- States.block or CD.stun.Value then ... stop the swing track, reset combo
	-- to 1 ... return`) — getting hit mid-windup sets Stun, which real players'
	-- swings visibly cancel out of rather than silently landing anyway. The
	-- NPC previously bailed on Stun here too, but never stopped the
	-- already-playing swing animation or reset the combo, so the attack
	-- LOOKED uninterrupted even though no damage went out — the mismatch is
	-- what read as "attacks aren't synced up like a player's".
	-- npc.instance.Parent/npc.aliveData.Parent checked directly, not just
	-- npc.dead/Health: those flags are set by the Humanoid.Died listener and
	-- can lag behind the instance actually being torn down (BreakJoints,
	-- Debris, or a respawn racing this same NPC — see the population-watchdog
	-- fix above). CombatDummyServer's handlers index `character.AliveData`
	-- directly with no existence guard, so firing at a torn-down instance
	-- crashes M1.luau instead of just silently no-op'ing.
	if npc.dead or not npc.instance.Parent or not npc.aliveData.Parent or npc.humanoid.Health <= 0 or not canStartAction(npc) then
		if swingTrack then
			swingTrack:Stop()
		end
		npc.combatSettings.combo = 1
		npc.combatSettings.masterCD = false
		return
	end
	if not target.Parent or not isValidTarget(target, npc)
		or not target:FindFirstChild("HumanoidRootPart")
		or (target.HumanoidRootPart.Position - npc.hrp.Position).Magnitude > npc.config.ChaseRadius then
		if swingTrack then
			swingTrack:Stop()
		end
		npc.combatSettings.masterCD = false
		return
	end

	CombatDummyServer:Fire(npc.instance, action, { target }, npc.combatSettings.combo)

	-- Recovery timings copied from GeneralTool:
	--   Heavy:        task.wait(SwingSpeed * HeavySettings.recoveryTime [.5])
	--   end of combo: task.wait(SwingSpeed) + task.wait(SwingSpeed * .2)
	--   mid-combo:    task.wait(SwingSpeed * .1)
	-- AttackCooldown is an NPC-only extra pause at natural break points (heavy
	-- recovery / end of combo), so a sparring dummy's pace stays tunable
	-- without touching the player-matched ratios.
	if chosen == "Heavy" then
		npc.combatSettings.lastHeavy = os.clock()
		npc.states.distance = true
		task.delay(npc.config.DistanceKeepDuration, function()
			npc.states.distance = false
		end)
		task.wait(npc.weaponSwingSpeed * 0.5 + npc.config.AttackCooldown)
	else
		if npc.combatSettings.combo >= npc.weaponSwings then
			npc.combatSettings.combo = 1
			task.wait(npc.weaponSwingSpeed * 1.2 + npc.config.AttackCooldown)
		else
			npc.combatSettings.combo += 1
			task.wait(npc.weaponSwingSpeed * 0.1)
		end
	end

	npc.combatSettings.masterCD = false
end

--========== Targeting ==========--

local function findTarget(npc)
	for _, candidate in ipairs(EntitiesFolder:GetChildren()) do
		if isValidTarget(candidate, npc) then
			local candidateHRP = candidate.HumanoidRootPart
			if (candidateHRP.Position - npc.hrp.Position).Magnitude <= npc.config.TriggerRadius then
				return candidate
			end
		end
	end
	return nil
end

--========== Main tick ==========--

-- Forward-declared: tick() deactivates an NPC whose audience left, and
-- deactivate() is defined with the rest of the lifecycle below. initializeNPC
-- is forward-declared too — scheduleRespawn (also below) calls it directly as
-- a fallback in case GetInstanceAddedSignal misses the respawned clone.
local deactivate
local initializeNPC

local function tick(npc)
	if npc.dead then
		return
	end
	updateMovement(npc)

	if npc.target then
		-- isValidTarget only checks aliveness/faction/components, never
		-- distance — without a leash check here, an NPC whose target sprints
		-- far away (well past TriggerRadius) never lets go, and will chase
		-- indefinitely until it catches up, then attack the instant it's back
		-- in ChaseRadius. That reads as "it hit me even though I was far
		-- away" (the chase itself was invisible/off-screen to the player).
		-- Leash distance is generous (3x TriggerRadius) so a target briefly
		-- ducking out of the tighter TriggerRadius mid-fight isn't instantly
		-- dropped — only a genuine disengage clears it.
		local targetHRP = npc.target:FindFirstChild("HumanoidRootPart")
		-- Bug: this used to measure from npc.centerPoint (the NPC's fixed
		-- SPAWN position) instead of npc.hrp.Position (its actual current
		-- position). Once the NPC had wandered even a little away from
		-- centerPoint, a target standing right next to the NPC but far from
		-- where it originally spawned failed this check on the very next
		-- tick after findTarget (which correctly uses hrp.Position) had just
		-- acquired them — npc.target got cleared a tick after being set,
		-- before combatMovement/tryAttack ever ran once. That's what made the
		-- NPC "never aggro": it kept re-finding and immediately re-dropping
		-- the same target every cycle, indistinguishable from wandering.
		local leashed = targetHRP and (targetHRP.Position - npc.hrp.Position).Magnitude <= npc.config.TriggerRadius * 3

		if not isValidTarget(npc.target, npc) or not leashed then
			npc.target = nil
			npc.states.combat = false
			npc.states.distance = false
			npc.states.wander = true
			return
		end

		combatMovement(npc)

		local now = os.clock()
		local distance = (npc.target.HumanoidRootPart.Position - npc.hrp.Position).Magnitude
		-- Only roll a new attack-or-evade decision once neither cooldown is
		-- active, AND the NPC is actually able to act — without canStartAction
		-- here too, tick() would still spawn tryAttack/tryEvade coroutines every
		-- 0.1s while the NPC is stunned/dazed/ragdolled/cutscened, all of which
		-- immediately no-op internally, which is wasted work for something this
		-- cheap to just not do in the first place.
		if distance <= npc.config.ChaseRadius and not npc.combatSettings.masterCD and now >= npc.combatSettings.evasiveReadyAt and canStartAction(npc) then
			if math.random() < npc.config.EvasiveChance then
				task.spawn(tryEvade, npc)
			else
				task.spawn(tryAttack, npc)
			end
		end
	else
		local now = os.clock()
		if now - npc.lastTargetScan >= TARGET_SCAN_INTERVAL then
			npc.lastTargetScan = now
			local found = findTarget(npc)
			if found then
				npc.target = found
				npc.states.combat = true
				npc.states.wander = false
			elseif not isPlayerNearby(npc) then
				-- Nobody within ActivationRadius and nothing to fight: go back
				-- to sleep instead of stepping this NPC forever (the idle
				-- activation poll takes over again — spec: "No players nearby").
				deactivate(npc)
			end
		end
	end
end

--========== Lifecycle ==========--

-- Resolves a config's RespawnTemplate (a path of ServerStorage child names,
-- e.g. {"Assets", "Training Dummy"}) to the actual template Instance to
-- clone, or nil if unset/not found.
local function resolveRespawnTemplate(pathSegments)
	local node = ServerStorage
	for _, segment in ipairs(pathSegments) do
		node = node:FindFirstChild(segment)
		if not node then
			return nil
		end
	end
	return node
end

-- Clones config.RespawnTemplate into workspace.Entities at spawnCFrame.
-- Shared by scheduleRespawn (per-death, delayed) and maintainPopulation (the
-- population watchdog, below) — both just need "make one more of this tag
-- appear," they differ only in when/why they call it.
local function spawnFromTemplate(config, tag, spawnCFrame)
	local template = resolveRespawnTemplate(config.RespawnTemplate)
	if not template then
		warn(("[NPCController] tag %q: RespawnTemplate %s not found under ServerStorage — cannot respawn.")
			:format(tag, table.concat(config.RespawnTemplate, "/")))
		return
	end

	local clone = template:Clone()
	clone:PivotTo(spawnCFrame)
	clone.Parent = EntitiesFolder

	-- CollectionService:GetInstanceAddedSignal only fires register()'s
	-- listener reliably once the clone is actually in the DataModel; on
	-- some engine versions/timings that signal can be missed for a clone
	-- that already carried the tag pre-Parent. Force initialization
	-- directly as a fallback — initializeNPC's initializedInstances guard
	-- makes this a no-op if the signal-driven path already ran it.
	if not CollectionService:HasTag(clone, tag) then
		warn(("[NPCController] respawned clone for tag %q lost its tag through Clone() — re-tagging.")
			:format(tag))
		CollectionService:AddTag(clone, tag)
	end
	initializeNPC(clone, tag)
end

-- Tag -> count of per-death respawns currently in flight (scheduled but not
-- yet landed). The population watchdog (bottom of file) checks this before
-- topping up a tag: without it, a death leaves the tag's live count short for
-- the full RespawnDelay window, and if the watchdog's own sweep lands inside
-- that window it "fixes" a shortfall that scheduleRespawn was already about
-- to fix on its own — producing two replacements for one death. That doubled
-- every bit of spawn/init work (weapon equip, animation loading, ragdoll
-- setup) at once, which is what actually caused the reported lag spike, and
-- left one of the duplicate/stale instances getting fired at by combat code
-- that still held a reference to it after the other copy tore it down.
local pendingRespawns = {}

-- Schedules one respawn at spawnCFrame after config.RespawnDelay. The clone
-- already carries the NPCBehaviors tag (it's a copy of a tagged template),
-- so register()'s GetInstanceAddedSignal picks it up and initializes it the
-- normal way — no separate spawn-time init path needed here.
local function scheduleRespawn(config, tag, spawnCFrame)
	if not config.RespawnTemplate then
		return
	end
	pendingRespawns[tag] = (pendingRespawns[tag] or 0) + 1
	task.delay(config.RespawnDelay, function()
		pendingRespawns[tag] = math.max(0, (pendingRespawns[tag] or 1) - 1)
		spawnFromTemplate(config, tag, spawnCFrame)
	end)
end

local function handleDeath(npc)
	if npc.dead then
		return
	end
	npc.dead = true
	npc.active = false
	npc.connections:cleanup()

	local objective = npc.config.QuestObjective
	if objective then
		-- Best-effort: credit whoever the NPC was last fighting. Proper
		-- attacker tracking would need a CombatManager hook (out of scope
		-- here) — the legacy script's `game.Players:GetPlayers()[1]`
		-- placeholder was a known bug and is not replicated.
		local killer = npc.target and Players:GetPlayerFromCharacter(npc.target)
		if killer then
			task.spawn(function()
				local ok, QuestManager = pcall(require, SSS.PlayerData.QuestHandler.QuestManager)
				if ok and QuestManager and QuestManager.CompleteObjective then
					QuestManager.CompleteObjective(killer, objective.QuestLine, objective.Objective, objective.Action, objective.Target)
				else
					warn("[NPCController] QuestManager unavailable — could not complete quest objective for " .. npc.instance.Name)
				end
			end)
		end
	end

	scheduleRespawn(npc.config, npc.tag, CFrame.new(npc.centerPoint))

	npc.instance:BreakJoints()
	Debris:AddItem(npc.instance, 20)
end

-- All active NPCs are stepped by ONE shared scheduler loop (bottom of file)
-- instead of one RunService.Heartbeat connection each — with N dummies awake
-- that's a single task resuming 10x/second total, and zero server-side
-- per-frame work when every NPC is asleep.
local activeNPCs = {}

-- Forward-declared inside initializeNPC's closure would re-create it per NPC;
-- defined once here instead. Re-arms the cheap "is anyone close enough to wake
-- me" poll (one distance check per player every ACTIVATION_CHECK_INTERVAL).
local activate

local function startActivationPoll(npc)
	task.spawn(function()
		while not npc.active and not npc.dead do
			if isPlayerNearby(npc) then
				activate(npc)
				break
			end
			task.wait(ACTIVATION_CHECK_INTERVAL)
		end
	end)
end

function activate(npc)
	if npc.active or npc.dead then
		return
	end
	npc.active = true
	npc.states.wander = true
	activeNPCs[npc] = true

	task.spawn(function()
		while npc.active and not npc.dead do
			-- wanderStep can return instantly (its own guard clause: already
			-- pathfinding, dead, or inactive) without yielding at all. Without
			-- an unconditional task.wait every iteration, a tick where that
			-- guard clause fires spins this loop with zero yield — the busy
			-- loop that surfaced as a Studio "Script timeout: exhausted
			-- allowed execution time" pointing at this call. wanderStep's own
			-- internal task.wait (post-move idle, or the MoveToFinished
			-- timeout fallback) still paces the normal case; this is only a
			-- backstop for the instant-return paths.
			if npc.states.wander and not npc.states.combat then
				wanderStep(npc)
			end
			task.wait(0.5)
		end
	end)
end

function deactivate(npc)
	if not npc.active then
		return
	end
	npc.active = false
	activeNPCs[npc] = nil
	npc.target = nil
	npc.states.combat = false
	npc.states.distance = false
	npc.states.wander = false
	npc.movementStates.running = false
	npc.movementStates.walking = false

	-- Cancel any in-flight MoveTo so wanderStep's blocked MoveToFinished:Wait()
	-- (or idle task.wait()) unblocks promptly instead of running one more leg
	-- before its own `while npc.active` check re-runs — without this an NPC
	-- could keep wandering silently (with no tick()/updateMovement stepping
	-- it, since it's no longer in activeNPCs) for up to WANDER_IDLE_MAX
	-- seconds after "falling asleep".
	npc.humanoid:MoveTo(npc.hrp.Position)

	-- Stop whatever was mid-play and force one last idle frame directly —
	-- updateMovement won't run again until re-activated, so without this the
	-- NPC visibly freezes on its last walk/run/attack pose while asleep.
	for _, track in pairs(npc.animations) do
		if track ~= npc.animations.idle then
			track:Stop()
		end
	end
	if not npc.animations.idle.IsPlaying then
		npc.animations.idle:Play()
	end
	npc.humanoid.WalkSpeed = 10

	-- A block held into deactivation (target walked away mid-block) would
	-- otherwise leave AliveData.Block/Parry and CombatManager's own parry
	-- cooldown table permanently keyed to this NPC.
	if npc.aliveData:FindFirstChild("ActiveBlock") then
		npc.aliveData.ActiveBlock:Destroy()
		CombatDummyServer:Fire(npc.instance, "Block", false)
	end

	local gyro = npc.hrp:FindFirstChild("BodyGyro")
	if gyro then
		gyro:Destroy()
	end

	startActivationPoll(npc)
end

-- Guards against double-initialization: register() re-scans GetTagged(tag)
-- from scratch every time this Script runs, and GetInstanceAddedSignal can
-- also fire for an instance already covered by that initial pass. Without
-- this, a live-synced re-run (or a tag-signal race) would spin up a second
-- npc state table for the same instance — a second Heartbeat loop stepping
-- on the first's animation Play()/Stop() calls every frame, which looks
-- exactly like "no animation ever plays" even though movement still works.
local initializedInstances = setmetatable({}, { __mode = "k" })

function initializeNPC(instance, tag)
	if initializedInstances[instance] then
		return
	end
	initializedInstances[instance] = true

	local config = NPCBehaviors.Get(tag)
	if not config then
		warn(("[NPCController] %s tagged %q has no NPCBehaviors config — skipping AI init."):format(instance.Name, tag))
		return
	end

	local humanoid = instance:WaitForChild("Humanoid")
	local hrp = instance:WaitForChild("HumanoidRootPart")
	local aliveData = instance:WaitForChild("AliveData")

	-- Force every canStartAction-gating flag to its safe default at init,
	-- instead of trusting whatever the template/clone happened to carry.
	-- Players get this reset via CharacterManager.Respawn (IFrame/Cutscene/
	-- SkillActive/ForceAction all cleared there) every time they respawn —
	-- NPCs never go through that path at all, so if a template's AliveData
	-- was ever saved with e.g. Cutscene left `true` (from a skill that grabs
	-- both attacker AND target into a cutscene — see Beat Down.luau, Soul
	-- Piercer.luau, Mirage Dance.luau, all of which set target.AliveData.
	-- Cutscene.Value = true — or just from testing in Studio), every future
	-- clone of that template inherits the stuck value forever: canStartAction
	-- reads it as permanently true and the NPC can never attack/evade again,
	-- while still wandering normally (wander doesn't check canStartAction).
	-- That exact symptom — "moves around but never aggros" — is what a stuck
	-- Cutscene flag produces.
	for _, flagName in ipairs({ "Stun", "Parried", "Dazed", "Cutscene", "Ragdoll" }) do
		local flag = aliveData:FindFirstChild(flagName)
		if flag then
			flag.Value = false
		end
	end

	-- Every other script in this codebase loads animations via
	-- Humanoid.Animator:LoadAnimation rather than the deprecated
	-- Humanoid:LoadAnimation (see GeneralTool.local.luau) — matched here too.
	local animator = humanoid:FindFirstChildOfClass("Animator") or Instance.new("Animator", humanoid)

	local npc = {
		connections = newConnectionTracker(),
		instance = instance,
		tag = tag,
		config = config,
		humanoid = humanoid,
		animator = animator,
		hrp = hrp,
		aliveData = aliveData,
		centerPoint = hrp.Position,
		target = nil,
		active = false,
		dead = false,
		currentPathfinding = false,
		lastTargetScan = 0,
		combatSettings = {
			combo = 1,
			lastHit = 0,
			lastHeavy = -math.huge, -- mirrors GeneralTool's HeavySettings.lastHeavy
			masterCD = false,
			evasiveReadyAt = 0,     -- decision pacing (EvasiveCooldown)
			dashReadyAt = 0,        -- mirrors Animate's canDash lockout
			strafeTime = 0,
		},
		movementStates = {
			walking = false,
			running = false,
			dashing = false,
		},
		states = {
			combat = false,
			wander = false,
			distance = false,
		},
		animations = {},
		attackAnimations = {},
		weaponEquipped = false,
		weaponSwings = 1,
		weaponSwingSpeed = 0.75,
	}

	for name, id in pairs(AnimationIds) do
		local anim = Instance.new("Animation")
		anim.AnimationId = id
		npc.animations[name] = animator:LoadAnimation(anim)
	end

	npc.weaponEquipped = equipWeapon(npc)
	if npc.weaponEquipped then
		npc.weaponSwings, npc.weaponSwingSpeed = getWeaponSwingData(npc)
		npc.attackAnimations = loadAttackAnimations(npc)
	end

	-- Humanoid.Died never fires for these NPCs: GripCarryRagdollManager.setUp
	-- explicitly disables the Dead humanoid state
	-- (Humanoid:SetStateEnabled(Enum.HumanoidStateType.Dead, false)) on every
	-- HumanoidEntity-tagged character so it can drive death through its own
	-- HealthChanged listener -> Ragdoll.Death instead — Died only ever fires
	-- when a Humanoid actually enters the Dead state, which now structurally
	-- can't happen here. That silently starved handleDeath (and therefore
	-- scheduleRespawn) of its only trigger: the NPC ragdolled and sat there
	-- dead forever, with nothing ever telling NPCController it died. Listen
	-- for AliveData.Dying instead — the exact flag Ragdoll.Death itself sets
	-- true at the one canonical death point (GripCarryRagdollManager/
	-- init.luau's Ragdoll.Death), so this fires reliably regardless of
	-- whether the Dead state is enabled.
	local dyingValue = aliveData:FindFirstChild("Dying")
	if dyingValue then
		npc.connections:add("died", dyingValue.Changed, function(isDying)
			if isDying then
				handleDeath(npc)
			end
		end)
	else
		npc.connections:add("died", humanoid.Died, function()
			handleDeath(npc)
		end)
	end

	-- Hit-reaction ("stagger") animations are, like M1 swings, played by a
	-- client-only LocalScript for players (Animate/init.local.luau's
	-- updateCombo, listening for AliveData.Combo.Changed — Combo is
	-- incremented by CombatManager.CombatStates.Damage on every real hit).
	-- NPCs never get that LocalScript, so without this the Stun/Combo state
	-- was already being set correctly on hit, it just had zero visible
	-- feedback. Mirrored here server-side.
	--
	-- Also activates the NPC on this same event: the only other activation
	-- triggers are a 2-second proximity poll and a DetectionHB.Touched part,
	-- neither of which fires for a ranged/hitbox-based attack that connects
	-- without the attacker's character physically touching that part. That
	-- gap is what read as "it took a few hits before it turned on and got
	-- responsive" — the damage pipeline runs regardless of AI activation
	-- state, so hits landed and were visibly registering well before the
	-- unrelated poll/touch condition happened to also be satisfied. Getting
	-- hit at all is an unambiguous signal something is attacking this NPC, so
	-- it should wake up immediately, not wait on a coincidence of timing.
	local comboValue = aliveData:FindFirstChild("Combo")
	if comboValue then
		npc.connections:add("comboHit", comboValue.Changed, function()
			local track = npc.animations[HIT_REACTION_NAMES[math.random(1, #HIT_REACTION_NAMES)]]
			if track then
				track:Play()
			end
			if not npc.active and not npc.dead then
				activate(npc)
			end
		end)
	end

	-- Same class of bug as the hit-reaction animation above: a block-broken
	-- (BlockBreaker/Daze) NPC gets AliveData.Dazed set for several seconds
	-- (Combat/CombatManager.luau's CombatStates), but the actual dazed
	-- animation is played by Animate/init.local.luau's updateDazed, another
	-- client-only listener NPCs never get — so the state was already correct
	-- (and canStartAction already locks the NPC out of acting while dazed),
	-- it just had zero visible feedback. Mirrored here: on Dazed turning true,
	-- stop every other track and play dazed (matching updateDazed stopping
	-- all animations first); on Dazed clearing, stop it so normal movement
	-- animations resume via updateMovement.
	local dazedValue = aliveData:FindFirstChild("Dazed")
	if dazedValue then
		npc.connections:add("dazedChanged", dazedValue.Changed, function()
			if dazedValue.Value then
				for _, track in pairs(npc.animations) do
					track:Stop()
				end
				npc.animations.dazed:Play()
			else
				npc.animations.dazed:Stop()
			end
		end)
	end

	local detectionHB = instance:FindFirstChild("DetectionHB")
	if detectionHB then
		npc.connections:add("touched", detectionHB.Touched, function(part)
			if npc.active or npc.dead then
				return
			end
			local character = part:FindFirstAncestorOfClass("Model")
			if character and isValidTarget(character, npc) then
				activate(npc)
			end
		end)
	end

	startActivationPoll(npc)
end

--========== Registration (Requirement: NPC Registration and Lifecycle) ==========--

-- Per-tag "how many of these should exist, and where can a replacement land"
-- — populated once at server start (or whenever an instance's own
-- scheduleRespawn/spawnFromTemplate happens to add one). This is deliberately
-- independent of any single NPC's own death/respawn bookkeeping: it exists so
-- maintainPopulation (below) can notice a tag's population is short and top
-- it up even if the normal per-death respawn path never ran at all (e.g. the
-- Instance was deleted directly in Studio, or a respawn's task.delay was
-- lost to a script reload — see design.md's fifth-playtest Finding).
local expectedPopulation = {}   -- tag -> count
local spawnOrigins = {}         -- tag -> { CFrame, ... }

local function register(tag)
	-- GetTagged/GetInstanceAddedSignal see the whole DataModel, not just
	-- workspace — respawn templates (e.g. ServerStorage/Assets/Training
	-- Dummy) carry the same tag so Clone() preserves it onto their spawned
	-- copies, which means the template itself matches here too. Running
	-- initializeNPC against a template sitting in ServerStorage starts its
	-- activation poll/animations/regen loops against an instance that's
	-- never meant to be "live," and every future Clone() of it inherits
	-- whatever state that one-time init left behind instead of a fresh
	-- default — which is what made every respawn (and the original dummy,
	-- since register()'s initial pass hit the template too) come out inert.
	-- Templates aren't parented under workspace, so filter on that.
	local tagged = CollectionService:GetTagged(tag)
	expectedPopulation[tag] = 0
	spawnOrigins[tag] = {}
	for _, instance in ipairs(tagged) do
		if instance:IsDescendantOf(EntitiesFolder) then
			expectedPopulation[tag] = expectedPopulation[tag] + 1
			local hrp = instance:FindFirstChild("HumanoidRootPart")
			if hrp then
				table.insert(spawnOrigins[tag], hrp.CFrame)
			end
			initializeNPC(instance, tag)
		end
	end
	CollectionService:GetInstanceAddedSignal(tag):Connect(function(instance)
		if instance:IsDescendantOf(EntitiesFolder) then
			initializeNPC(instance, tag)
		end
	end)
end

for tag in pairs(NPCBehaviors.Types) do
	register(tag)
end

--========== Shared scheduler ==========--

-- The ONLY recurring loop in this Script: steps every awake NPC at
-- AI_TICK_INTERVAL. Dead/deactivated NPCs are pruned here rather than from
-- handleDeath (which runs earlier in the file than this table exists).
-- Sleeping NPCs cost nothing — their only activity is startActivationPoll's
-- once-per-2s distance check.
task.spawn(function()
	while true do
		task.wait(AI_TICK_INTERVAL)
		for npc in pairs(activeNPCs) do
			if npc.dead or not npc.active then
				activeNPCs[npc] = nil
			else
				tick(npc)
			end
		end
	end
end)

--========== Population watchdog ==========--

-- Low-frequency safety net, independent of any single NPC's own death/respawn
-- flow: every POPULATION_CHECK_INTERVAL seconds, compare each tag's live
-- CollectionService count against what register() found at server start, and
-- clone in enough replacements to make up the gap. This exists because the
-- per-death path (scheduleRespawn's task.delay) can be lost entirely if the
-- Script gets reloaded mid-delay during Studio live-sync, or if a dummy is
-- removed some way other than dying (deleted directly, etc.) — cases where
-- nothing ever calls scheduleRespawn in the first place. A tag with no
-- RespawnTemplate configured is simply never topped up (same opt-in rule as
-- the per-death respawn).
task.spawn(function()
	while true do
		task.wait(POPULATION_CHECK_INTERVAL)
		for tag, expected in pairs(expectedPopulation) do
			if expected > 0 then
				local config = NPCBehaviors.Get(tag)
				if config and config.RespawnTemplate then
					local currentCount = #CollectionService:GetTagged(tag)
					local origins = spawnOrigins[tag]
					-- Subtract respawns scheduleRespawn already has in flight for
					-- this tag — otherwise a death's RespawnDelay window (5s) can
					-- overlap a watchdog sweep (10s) and both paths spawn a
					-- replacement for the same death, doubling init work and
					-- leaving one duplicate/stale instance for combat code to
					-- still be mid-swing against when the other tears it down.
					local missing = expected - currentCount - (pendingRespawns[tag] or 0)
					for i = 1, missing do
						local spawnCFrame = (origins and origins[((i - 1) % #origins) + 1]) or CFrame.new()
						warn(("[NPCController] population watchdog: tag %q has %d/%d expected — spawning a replacement.")
							:format(tag, currentCount, expected))
						spawnFromTemplate(config, tag, spawnCFrame)
					end
				end
			end
		end
	end
end)
