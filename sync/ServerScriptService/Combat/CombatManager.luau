local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local HbTypes = require(game.ServerScriptService.Combat.hbTypes)
local Defaults = require(game.ServerScriptService.PlayerData.PlayerJoin.Defaults)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local ItemsIndex = require(RS.Modules.Index.Items)
local ServerSettings = require(game.ServerScriptService.Server.ServerSettings)
local RoundManager = require(game.ServerScriptService.Server.RoundManager)

local Events = RS:WaitForChild("Events")
local ReplicatorClient = Events.ReplicatorClient
local ReplicatorServer = Events.ReplicatorServer

local settings = {
	defaultRenderDistance = 300,
	KillStreakWindow = 45, -- seconds
	ComboResetGap = 1, -- seconds; a target's AliveData.Combo resets to 0 if this long passes with no landed hit
}

local CombatManager = {}

CombatManager.counterState = {}
CombatManager.parrys = {}
CombatManager.activeDodgers = {}
CombatManager.inCombat = {}
CombatManager.killStreaks = {}
CombatManager.stunState = {}
CombatManager.lastComboHitAt = {} -- target -> os.clock() of their last landed-hit Combo increment
CombatManager.activeGrabs = {} -- for skills that do grabs/cutscenes (Like LSOS or Soul Piercer)
CombatManager.techniqueQueue = {} --Whatever player comes first takes priority in a skill clash
CombatManager.skillPriorities = {}
CombatManager.activeForces = {}  --For character fling/body occlusion

-- character -> {startTime = os.clock(), cancel = function()}. Lets a QTE-style
-- channeled skill (e.g. Thrust Barrage) register itself as cancelable while
-- running, so "Cancel Skill" (pressing the same technique key again) can end
-- it early without every skill needing its own bespoke cancel wiring.
CombatManager.cancelableSkills = {}

local FeintHighlight = game.ServerScriptService.Combat.CombatHandler.Misc.FeintHighlight
local feintFlashTweenInfo = TweenInfo.new(
	0.325, -- Duration in seconds (adjust as needed)
	Enum.EasingStyle.Linear, -- Easing style
	Enum.EasingDirection.Out -- Easing direction
)

local feintFlashGoal = {
	FillTransparency = 1,
	OutlineTransparency = 1
}

-- Shared by "Feint", "Dash Cancel", and any skill's own startup tell (e.g.
-- Dazed Feint) — same "bail on a committed action" highlight flash, so
-- there's one flash to tune. See CombatHandler.server.luau's "Feint" action.
function CombatManager.FlashFeintHighlight(character : Model)
	local Copy = FeintHighlight:Clone()
	Copy.Parent = character

	TweenService:Create(Copy, feintFlashTweenInfo, feintFlashGoal):Play()
	Debris:AddItem(Copy, .25)
end

function CombatManager.CharacterFling(character : Model, settings : "Table", priority : IntValue)
	--[[ 
	==================== CharacterFling Settings ====================
	
	[Movement & Forces]
	- KnockbackDirection (Vector3) : Normalized directional vector for the fling.
	- Duration           (number)  : How long the fling lasts in seconds.
	- StartSpeed         (number)  : Initial velocity magnitude at impact.
	- EndSpeed           (number)  : Target speed at the end of the curve (Defaults to 5).
	- MaxForce           (Vector3) : Max force of the BodyVelocity (Defaults to math.huge).
	- YBoost             (number)  : Upward force added independently of the KnockbackDirection.
	
	[Trajectories]
	- KnockbackPath      (string)  : "Quad" (smooth decelerate), "Exponential" (sharp halt), or "Linear" (even slow). Leave nil for constant speed.
	- DecayRate          (number)  : Multiplier for the "Exponential" path sharpness (Defaults to 4).
	
	[State Modifiers]
	- Ragdoll            (boolean) : Triggers setUpRagdollTrue() and False() based on duration.
	- Knockdown          (boolean) : Functions identically to Ragdoll physically, acts as a separate flag for state checks.
	- Unconscious        (boolean) : Triggers ragdoll, can be used to keep them grounded after the velocity ends.
	- KnockdownTime      (number)  : Duration in seconds for the Knockdown state.
	- WallBounce         (boolean) : Arms the target's existing AliveData.WallBounce for the fling's duration (same
	                                 window M1.luau/Soul Piercer.luau already use around their own manual flings), so
	                                 WallBounceListener's existing collision detection/crater VFX/crash reaction fire
	                                 if the fling carries the target into a wall.
	- ForceResetWallBounce (boolean): Skips WallBounceListener's own recovery cooldown for this arm (via
	                                 Defaults.wallBounceForceReset, a server-only per-character table — not a new
	                                 AliveData Instance), so the wall-bounce fires even if the target is still on
	                                 cooldown from an unrelated prior wall-bounce. Only meaningful when WallBounce is true.
	
	[Combat Integration]
	- Damaging           (boolean) : If true, calculates and applies damage during the fling.
	- Attacker           (Model)   : The character model initiating the attack (Required if Damaging is true).
	- DamageAmount       (number)  : Raw numerical damage to apply.
	- StunTime           (number)  : Duration in seconds to lock target inside CombatManager.stunState.
	
	[Positioning]
	- TeleportCFrame     (CFrame)  : Instantly snaps target to this exact CFrame before any velocity or ragdoll physics are applied.
	
	=================================================================
	]]

	local root = character:FindFirstChild("HumanoidRootPart")
	if not root then return false end

	-- Default priority is 1 if none is provided
	local currentPriority = typeof(priority) == "Instance" and priority.Value or (priority or 1)

	-- ==========================================
	-- 1. PRIORITY OCCLUSION CHECK
	-- ==========================================
	local activeForce = CombatManager.activeForces[character]
	if activeForce then
		if activeForce.Priority > currentPriority then
			-- A heavier/more important force is already acting on this character. Deny the new fling.
			return false 
		end
	end

	-- Generate a unique ID for this specific physics interaction
	local flingID = os.clock()
	CombatManager.activeForces[character] = {Priority = currentPriority, ID = flingID}

	-- ==========================================
	-- 2. INSTANT STATES (Teleport, Damage, Stun)
	-- ==========================================
	if settings.TeleportCFrame then
		root.CFrame = settings.TeleportCFrame
	end

	if settings.Damaging and settings.Attacker then
		-- Utilizing your existing damage calculation
		calculateDmg(settings.Attacker, character, settings.DamageAmount or 0, settings.StunTime)
	elseif settings.StunTime then
		-- Just apply stun if there's no damage
		CombatManager.stunState[character] = settings.StunTime
		character.AliveData.Stun.Value = true
	end

	if settings.Ragdoll or settings.Knockdown or settings.Unconscious then
		GripCarryRagdollManager.setUpRagdollTrue(character)
	end

	if settings.WallBounce and character:FindFirstChild("AliveData") then
		if settings.ForceResetWallBounce then
			-- Consumed and cleared by WallBounceListener the moment it reads it
			-- (Defaults.luau) — see Defaults.wallBounceForceReset for why this
			-- isn't a new AliveData Instance.
			Defaults.wallBounceForceReset[character] = true
		end
		character.AliveData.WallBounce.Value = true
	end

	-- ==========================================
	-- 3. MOVEMENT & KNOCKBACK PATH
	-- ==========================================
	if settings.KnockbackDirection and settings.Duration then
		local bv = Instance.new("BodyVelocity")
		bv.MaxForce = settings.MaxForce or Vector3.new(math.huge, math.huge, math.huge)
		bv.Parent = root

		task.spawn(function()
			local startTime = os.clock()
			local elapsed = 0

			while elapsed < settings.Duration do
				-- SAFETY NET: Check if this fling got overwritten by a higher priority attack
				if CombatManager.activeForces[character] == nil or CombatManager.activeForces[character].ID ~= flingID then
					if bv then bv:Destroy() end
					return -- Kill the loop immediately
				end

				elapsed = os.clock() - startTime
				local t = math.clamp(elapsed / settings.Duration, 0, 1)
				local speed = 0

				if settings.KnockbackPath == "Quad" then
					speed = settings.StartSpeed * (1 - t) * (1 - t) + (settings.EndSpeed or 5)
				elseif settings.KnockbackPath == "Exponential" then
					speed = settings.StartSpeed * math.exp(-1 * t * (settings.DecayRate or 4))
				elseif settings.KnockbackPath == "Linear" then
					speed = settings.StartSpeed * (1 - t)
				else
					speed = settings.StartSpeed
				end

				if settings.YBoost then
					local flatDir = Vector3.new(settings.KnockbackDirection.X, 0, settings.KnockbackDirection.Z).Unit
					bv.Velocity = (flatDir * speed) + Vector3.new(0, settings.YBoost * (1-t), 0)
				else
					bv.Velocity = settings.KnockbackDirection * speed
				end

				task.wait()
			end

			-- ONLY clean up the movement object here
			if bv then bv:Destroy() end
		end)
	end

	-- ==========================================
	-- 4. STATE CLEANUP & TIMERS (The Fix)
	-- ==========================================
	-- Calculate exactly how long they should be incapacitated
	local moveTime = settings.Duration or 0
	local downTime = settings.KnockdownTime or 0
	local totalIncapTime = moveTime + downTime

	-- If neither was provided, give them an 8-second fail-safe so they aren't soft-locked
	if totalIncapTime == 0 then 
		totalIncapTime = 8 
	end

	-- Delay the exact amount of time before standing them up
	task.delay(totalIncapTime, function()
		-- SAFETY NET: Only clean up if no other attack hit them while they were down
		if CombatManager.activeForces[character] and CombatManager.activeForces[character].ID == flingID then

			-- Turn off Ragdoll
			if (settings.Ragdoll or settings.Knockdown) and not settings.Unconscious then
				GripCarryRagdollManager.setUpRagdollFalse(character)
			end

			-- Disarm wall-bounce (WallBounceListener already disarms itself early if
			-- it actually fired mid-fling; this covers the "never hit a wall" case).
			-- Defaults.wallBounceForceReset[character], if set, is already consumed
			-- and cleared by WallBounceListener the moment it read WallBounce.Value
			-- flip true — nothing left to clean up here.
			if settings.WallBounce and character:FindFirstChild("AliveData") then
				character.AliveData.WallBounce.Value = false
			end

			-- Turn off Stun flag
			if settings.StunTime then
				character.AliveData.Stun.Value = false
			end

			-- Free up the character
			CombatManager.activeForces[character] = nil
		end
	end)

	return true
end

function CombatManager.TechniqueQueueMod(character : Model, modifier : boolean, priority : IntValue)
	if modifier == true then
		if not table.find(CombatManager.techniqueQueue, character) then
			table.insert(CombatManager.techniqueQueue, character)
		end

		CombatManager.skillPriorities[character] = priority or 1
	else
		local index = table.find(CombatManager.techniqueQueue, character)
		if index then
			table.remove(CombatManager.techniqueQueue, index)
		end

		CombatManager.skillPriorities[character] = nil
	end
end

function CombatManager.CheckQueuePriority(attacker, target)
	local attackerIndex = table.find(CombatManager.techniqueQueue, attacker)
	local targetIndex = table.find(CombatManager.techniqueQueue, target)

	-- If the target isn't in the queue, the attacker automatically wins
	if not targetIndex then return true end

	-- If the attacker isn't in the queue, they lose
	if not attackerIndex then return false end

	-- The attacker wins if their index is smaller (they entered the queue first)
	return attackerIndex <= targetIndex
end

function CombatManager.TryGrabLock(attacker, target, maxLockTime)
	local timeout = maxLockTime or 6 -- Adjust this default to be slightly longer than your longest cutscene

	if CombatManager.activeGrabs[attacker] or CombatManager.activeGrabs[target] then
		print("Grab Lock Denied: Someone is busy.")
		return false 
	end

	--Queue Check
	local attackerIndex = table.find(CombatManager.techniqueQueue, attacker)
	local targetIndex = table.find(CombatManager.techniqueQueue, target)

	-- If the target is currently using a skill (they are in the queue)
	if targetIndex then
		local attackerPriority = CombatManager.skillPriorities[attacker] or 1
		local targetPriority = CombatManager.skillPriorities[target] or 1

		-- 1. Check Tiers First
		if attackerPriority > targetPriority then
			print("Grab Lock Override: " .. attacker.Name .. " used a higher tier skill!")
			-- The attacker wins! Let them proceed.

		elseif attackerPriority < targetPriority then
			print("Grab Lock Denied: " .. target.Name .. " is using a higher tier skill!")
			return false -- Target is using a stronger skill, cancel the attacker!

		else
			-- 2. If Tiers are tied, fall back to whoever pressed it first (FIFO)
			if not attackerIndex or attackerIndex > targetIndex then
				print("Grab Lock Denied: " .. target.Name .. " has queue priority over " .. attacker.Name)
				return false
			end
		end
	end
	-- ======

	-- Generate a unique timestamp for THIS specific grab interaction
	local lockID = os.clock()

	-- Lock them using the timestamp instead of just "true"
	CombatManager.activeGrabs[attacker] = lockID
	CombatManager.activeGrabs[target] = lockID

	-- ==========================================
	-- THE SAFETY NET
	-- ==========================================
	task.delay(timeout, function()
		if CombatManager.activeGrabs[attacker] == lockID then
			CombatManager.activeGrabs[attacker] = nil
			CombatManager.TechniqueQueueMod(attacker, false) -- Failsafe queue removal
			warn("SAFETY NET: Force unlocked Attacker [" .. tostring(attacker) .. "]")
		end
		if CombatManager.activeGrabs[target] == lockID then
			CombatManager.activeGrabs[target] = nil
			CombatManager.TechniqueQueueMod(target, false)
			warn("SAFETY NET: Force unlocked Target [" .. tostring(target) .. "]")
		end
	end)

	return true
end

-- Unlocks the players when the skill finishes or fails
function CombatManager.UnlockPlayers(attacker, target)
	if attacker then 
		CombatManager.activeGrabs[attacker] = nil
		CombatManager.TechniqueQueueMod(attacker, false) -- Auto-remove from queue
	end
	if target then 
		CombatManager.activeGrabs[target] = nil
		CombatManager.TechniqueQueueMod(target, false) -- Auto-remove from queue
	end
end

local function isInCounterState(tbl, value)
	for _, v in pairs(tbl) do
		if v == value then
			return true
		end
	end
	return false
end

-- Loop to tick down timers
task.spawn(function()
	while true do
		for player, timeLeft in pairs(CombatManager.inCombat) do
			if timeLeft <= 1 then
				CombatManager.inCombat[player] = nil
				--print(player.Name .. " is no longer in combat.")
			else
				CombatManager.inCombat[player] = timeLeft - 1
				--print(player.Name .. " has " .. CombatManager.inCombat[player] .. "s left in combat.")
			end
		end
		task.wait(1) -- tick once per second
	end
end)

local function updateCombatState(player)
	if not player then return end
	CombatManager.inCombat[player] = 10 -- reset timer to 15s
	--print(player.Name .. " is now in combat. Timer refreshed to 15s.")
end

local function registerKill(plr)
	if not plr then return end

	local data = CombatManager.killStreaks[plr]
	if not data then
		data = { count = 0, token = 0 }
		CombatManager.killStreaks[plr] = data
	end

	data.count += 1
	data.token += 1
	local myToken = data.token

	if data.count == 2 then
		task.spawn(function()
			HbTypes.replicateToSingleClient(plr.Character, {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Double_Kill"}) 
		end)
	elseif data.count == 3 then
		task.spawn(function()
			HbTypes.replicateToSingleClient(plr.Character, {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Triple_Kill"}) 
		end)
	elseif data.count == 5 then
		task.spawn(function()
			HbTypes.replicateToSingleClient(plr.Character, {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Unstoppable"}) 
		end)
	end

	task.delay(settings.KillStreakWindow, function()
		-- Only reset if no newer kill refreshed the window in the meantime
		if data.token == myToken then
			CombatManager.killStreaks[plr] = nil
		end
	end)
end

function calculateDmg(character, target, damage, stunTime)
	local plr = Players:GetPlayerFromCharacter(character)
	local targetPlr = Players:GetPlayerFromCharacter(target)

	local currHealth = target.Humanoid.Health

	----- v Stun Logic v -----

	if not CombatManager.stunState[target] then
		task.spawn(function()
			-- Matches the hit1/2/3 stagger clip length (Animate/init.local.luau's
			-- updateCombo) — the old .55s/.4s defaults outlasted that one-shot
			-- animation, leaving the character motionless (no locomotion
			-- animation plays while AliveData.Stun is true) for a beat after the
			-- stagger clip finished but before Stun cleared.
			CombatManager.stunState[target] = stunTime or .3

			target.AliveData.Stun.Value = true

			while CombatManager.stunState[target] > 0 do
				task.wait(.05)
				CombatManager.stunState[target] -= .05
			end

			target.AliveData.Stun.Value = false
			CombatManager.stunState[target] = nil
		end)
	else
		CombatManager.stunState[target] = stunTime or .3
	end

	----------

	if currHealth > 0 and (currHealth - damage <= 0) and not target.AliveData.Dying.Value then
		target.AliveData.Dying.Value = true
		HbTypes.replicateToSingleClient(target, {ModuleName = "SoundDispatcher",
			FunctionName = "QueueAudioBark",
			category = "Death_Message"})
		if plr then
			local plrInfo = plr:FindFirstChild("PlayerData"):FindFirstChild("PlayerInfo")
			if plrInfo then
				-- Private-server kills never award currency or leaderboard
				-- progress (private-servers change, kill-reward-exclusion spec).
				-- Kill-streak audio/unlock notification below stay ungated —
				-- cosmetic/session feedback, not persisted progress.
				if game.PrivateServerId == "" then
					plrInfo.Kills.Value += 1
					plrInfo.Dabloons.Value += 5
				end
				task.spawn(function()
					registerKill(plr)
				end)
				if plrInfo.Kills.Value == 5 then
					task.spawn(function()
						HbTypes.replicateToSingleClient(plr.Character, {ModuleName = "SoundDispatcher",
							FunctionName = "QueueAudioBark",
							category = "New_Character_Unlocked"})
					end)
				end
			end
		end
		-- Round-based match tracking (PS+). Outside the `if plr` block above on
		-- purpose: an unattributed death (environment, self-inflicted) still
		-- eliminates the victim for LastManStanding even though it credits
		-- nobody. RegisterKill no-ops entirely when no round is running, so this
		-- costs a table lookup on every kill in a normal server.
		RoundManager.RegisterKill(plr, Players:GetPlayerFromCharacter(target))

		local healthPack = character.Humanoid.MaxHealth * .3
		character.Humanoid.Health += healthPack

		-- Securing a kill fully recharges the killer's guard meter
		local attackerAliveData = character:FindFirstChild("AliveData")
		if attackerAliveData then
			attackerAliveData.BlockVolume.Value = attackerAliveData.MaxBlockVolume.Value
		end
	end

	-- Update mode bar for attacker
	if plr and not plr.PlayerData.PlayerInfo.Mode.Value and not target.AliveData.Dying.Value then
		plr.PlayerData.PlayerInfo.ModeBar.Value += damage
	end

	-- Mark target as in combat
	updateCombatState(target)
	-- Mark attacker as in combat (optional)
	updateCombatState(character)

end

-- Applies a stun with no damage/kill/currency/mode-bar side effects — for
-- non-attack sources of stun (e.g. dashing into a player). Reuses the same
-- stunState table as calculateDmg so a collision stun and a real combat stun
-- on the same target correctly extend/overwrite each other rather than
-- fighting over two separate timers.
function CombatManager.ApplyMinorStun(target, stunTime)
	if not CombatManager.stunState[target] then
		task.spawn(function()
			CombatManager.stunState[target] = stunTime
			target.AliveData.Stun.Value = true

			while CombatManager.stunState[target] > 0 do
				task.wait(.05)
				CombatManager.stunState[target] -= .05
			end

			target.AliveData.Stun.Value = false
			CombatManager.stunState[target] = nil
		end)
	else
		CombatManager.stunState[target] = stunTime
	end
end

-- ==========================================
-- Critical Knockback (openspec/changes/movement-overhaul, critical-knockback capability)
-- ==========================================
-- Same pattern as PlayerData/PlayerJoin/Defaults.luau's wallBounceAnimation:
-- an Animation Instance parented directly under this ModuleScript in Studio,
-- with its AnimationId set on the Instance itself (not in code). Loaded once
-- per character the first time they're knocked back, cached after that.
local groundKnockbackAnimation = script:FindFirstChild("GroundKnockbackAnim")
local groundKnockbackTracks = {} -- character -> AnimationTrack, loaded lazily

local criticalKnockbackSettings = {
	AirHeightThreshold = 8, -- studs; a target airborne but within this range of the ground gets ground knockback, not air knockback
	AirDuration = .6,
	AirStartSpeed = 65,
	GroundDuration = .5,
	GroundStartSpeed = 55,
}

local criticalKnockbackRayParams = RaycastParams.new()
criticalKnockbackRayParams.FilterType = Enum.RaycastFilterType.Exclude
-- Static — set once here rather than reassigned on every isHighAboveGround()
-- call (this table's contents never change, so reallocating it per-Critical
-- was pure waste).
criticalKnockbackRayParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}
local criticalKnockbackRayDirection = Vector3.new(0, -200, 0)

-- Returns true if `target` is airborne AND more than AirHeightThreshold studs
-- above the ground (or no ground found within range) — design.md Decision 6a.
-- A target that is technically airborne but close to the ground (a small hop,
-- a stair-step) is treated as grounded for knockback-type purposes.
local function isHighAboveGround(target, targetRoot)
	if target.Humanoid.FloorMaterial ~= Enum.Material.Air then
		return false
	end

	local result = workspace:Raycast(targetRoot.Position, criticalKnockbackRayDirection, criticalKnockbackRayParams)

	if not result then
		return true -- no ground found within range; treat as "high enough"
	end

	local distance = targetRoot.Position.Y - result.Position.Y
	return distance > criticalKnockbackSettings.AirHeightThreshold
end

-- Per-weapon opt-in: only weapons flagged CriticalKnockback = true in
-- ReplicatedStorage/Modules/Index/Items.luau's Items.Index apply Critical
-- knockback at all (currently only "Nobels Short Sword"/"Nobels Magic Sword";
-- every other weapon defaults to false there, per direct instruction). Checks
-- the attacker's primary equipped weapon the same way M1.luau's
-- getPrimaryWeapon() does — ToolManager.dataBase.modelNames is keyed by
-- character Model despite GetWeapon's own "player" parameter name.
local function attackerWeaponHasCriticalKnockback(attacker)
	local weaponNames = ToolManager.dataBase.modelNames[attacker]
	local weaponName = weaponNames and weaponNames[1]
	if not weaponName then return false end

	local itemData = ItemsIndex.Index[weaponName]
	return itemData ~= nil and itemData.CriticalKnockback == true
end

-- Applies air or ground knockback to `target` for a landed, unblocked Critical,
-- gated on the attacker's equipped weapon opting in (CriticalKnockback = true
-- in Items.Index — see attackerWeaponHasCriticalKnockback above).
-- `direction` is the existing target-to-attacker vector already computed by the
-- caller. Only wired into handleMeleeTaggedTarget (single-target Criticals) —
-- handleMeleeTaggedAOE is intentionally untouched, since AOE Critical scope
-- overlaps with the separate, not-yet-reviewed magic-criticals change.
local function applyCriticalKnockback(attacker, target, direction)
	-- PS+ "no knockback" match rule (private-servers change, design.md
	-- Decision 6) — short-circuits only this entry point, leaving
	-- CharacterFling itself (M1s, techniques, Soul Piercer) untouched.
	if ServerSettings.NoKnockback then return end
	if not attackerWeaponHasCriticalKnockback(attacker) then return end

	local targetRoot = target:FindFirstChild("HumanoidRootPart")
	local attackerRoot = attacker:FindFirstChild("HumanoidRootPart")
	if not targetRoot or not attackerRoot then return end
	if not target:FindFirstChild("AliveData") or not target:FindFirstChild("Humanoid") then return end

	if isHighAboveGround(target, targetRoot) then
		-- Air knockback: ragdolled, "sent flying" rather than a controlled
		-- direction — design.md Decision 6a/6e.
		CombatManager.CharacterFling(target, {
			KnockbackDirection = direction,
			Duration = criticalKnockbackSettings.AirDuration,
			StartSpeed = criticalKnockbackSettings.AirStartSpeed,
			KnockbackPath = "Quad",
			Ragdoll = true,
			WallBounce = true,
			ForceResetWallBounce = true,
		})
	else
		-- Ground knockback: controlled directional fling toward the attacker's
		-- own facing (not away-from-attacker) — design.md Decision 6b.
		local attackerLook = attackerRoot.CFrame.LookVector
		local groundDirection = Vector3.new(attackerLook.X, 0, attackerLook.Z).Unit

		CombatManager.CharacterFling(target, {
			KnockbackDirection = groundDirection,
			Duration = criticalKnockbackSettings.GroundDuration,
			StartSpeed = criticalKnockbackSettings.GroundStartSpeed,
			KnockbackPath = "Quad",
			WallBounce = true,
			ForceResetWallBounce = true,
		})

		-- Ground knockback animation (design.md Decision 6c). No-ops safely if
		-- GroundKnockbackAnim hasn't been added under this script yet. (No
		-- need to re-check target:FindFirstChild("Humanoid") here — already
		-- confirmed present by the guard clause at the top of this function.)
		if groundKnockbackAnimation then
			local track = groundKnockbackTracks[target]
			if not track then
				track = target.Humanoid.Animator:LoadAnimation(groundKnockbackAnimation)
				groundKnockbackTracks[target] = track
			end
			track:Play()
			task.delay(criticalKnockbackSettings.GroundDuration, function()
				track:Stop()
			end)
		end
	end
end

local function M1Reposition(attacker, target, ratio)
	local attackerRoot = attacker:FindFirstChild("HumanoidRootPart")
	local targetRoot = target:FindFirstChild("HumanoidRootPart")

	local moveRatio = ratio or 0.025

	if attackerRoot and targetRoot and not target.AliveData.Cutscene.Value then
		local direction = (attackerRoot.Position - targetRoot.Position).Unit

		if (attackerRoot.Position - targetRoot.Position).Magnitude > 0.1 then
			-- Calculate where the target needs to look
			local targetLookAt = CFrame.lookAt(targetRoot.Position, attackerRoot.Position)

			local goalPosition = attackerRoot.Position
			local goalRotation = targetLookAt.Rotation

			local lerpedPosition = targetRoot.Position:Lerp(goalPosition, moveRatio)

			local lerpedRotation = targetRoot.CFrame.Rotation:Lerp(goalRotation, moveRatio * 2.5)

			targetRoot.CFrame = CFrame.new(lerpedPosition) * lerpedRotation
		end
	end
end

local CombatStates = {
	BlockBreaker = function(attacker, target, properties)
		-- Clean up existing block
		target.AliveData.Parry.Value = false
		target.AliveData.Block.Value = false
		target.AliveData.Dazed.Value = true
		--target.AliveData.Stun.Value = true
		task.spawn(function()
			target.AliveData.Parry.Value = false
			target.AliveData.Block.Value = false
			task.wait(.4)
			target.AliveData.Parry.Value = false
			target.AliveData.Block.Value = false
			--target.AliveData.Stun.Value = false
			task.wait(5)
			target.AliveData.Dazed.Value = false
		end)
		-- Play block broken animation
		-- Free-tier damage multiplier (private-servers change) — local copy only.
		local blockBreakerDamage = properties.damage * .8 * ServerSettings.DamageMultiplier
		calculateDmg(attacker, target, blockBreakerDamage)

		target.Humanoid:TakeDamage(blockBreakerDamage)

		M1Reposition(attacker, target, .125)

		target.AliveData.BlockVolume.Value = target.AliveData.MaxBlockVolume.Value * .25


		return "BlockBreaker"
	end,

	Daze = function(attacker, target, properties)
		-- Clean up existing block
		target.AliveData.Parry.Value = false
		target.AliveData.Block.Value = false
		target.AliveData.Dazed.Value = true
		--target.AliveData.Stun.Value = true
		task.spawn(function()
			target.AliveData.Parry.Value = false
			target.AliveData.Block.Value = false
			task.wait(.4)
			target.AliveData.Parry.Value = false
			target.AliveData.Block.Value = false
			--target.AliveData.Stun.Value = false
			task.wait(5)
			target.AliveData.Dazed.Value = false
			target.AliveData.SkillActive.Value = false
		end)
		-- Play block broken animation
		if properties.damageDelay then
			task.wait(properties.damageDelay)
		end
		-- Free-tier damage multiplier (private-servers change) — local copy only.
		local dazeDamage = (properties.damage or 0) * ServerSettings.DamageMultiplier
		calculateDmg(attacker, target, dazeDamage)

		target.Humanoid:TakeDamage(dazeDamage)

		M1Reposition(attacker, target, .125)

		target.AliveData.BlockVolume.Value = target.AliveData.MaxBlockVolume.Value

		return "ForceDazed"
	end,
	--[[
	Parry = function(attacker, target)
		-- Apply short stun to attacker
		--attacker.AliveData.Stun.Value = true
		attacker.AliveData.Parried.Value = true
		task.spawn(function()
			task.wait(.8)
			--attacker.AliveData.Stun.Value = false
			attacker.AliveData.Parried.Value = false
		end)

		return "Parry"
	end,
	]]

	Dodge = function(attacker, target, properties)
		target.AliveData.Dodge.Value -= 1
		return "Dodged"
	end,

	Parry = function(attacker, target)
		-- Apply short stun to attacker
		attacker.AliveData.Parried.Value = true

		-- REQUIREMENT 1: Reset parry timer on successful parry
		target.AliveData.Parry.Value = true

		--if target.AliveData.MaxBlockVolume.Value > (target.AliveData.BlockVolume.Value + target.AliveData.BlockVolume.Value * .05) then
		--	target.AliveData.BlockVolume.Value += target.AliveData.MaxBlockVolume.Value * .05
		--end
		target.AliveData.BlockVolume.Value = math.min(target.AliveData.BlockVolume.Value + (target.AliveData.MaxBlockVolume.Value * 0.05), target.AliveData.MaxBlockVolume.Value)

		task.delay(1.75, function()
			if target.Parent and target.AliveData.Parry then
				target.AliveData.Parry.Value = false
				CombatManager.parrys[target] = nil
			end
		end)

		task.spawn(function()
			-- Punish window for getting parried: M1/Heavy/Magic (M1.luau) and
			-- Block-start (CombatHandler's "Block" action) both now check
			-- AliveData.Parried, so this isn't just the client-side movement
			-- lockout it used to be — the parried player genuinely can't
			-- attack or block for the whole duration.
			task.wait(1.5)
			attacker.AliveData.Parried.Value = false
		end)

		return "Parry"
	end,

	NullParry = function()
		return "NullParry"
	end,

	Damage = function(attacker, target, properties)
		-- Removed: `if attacker.AliveData.Stun.Value == true then return end`.
		-- This silently discarded the ENTIRE hit — no damage, no Combo
		-- increment, no hit-reaction animation — whenever the attacker
		-- happened to be stunned when their swing landed, even though
		-- handleMeleeTaggedTarget had already committed to "Damage" and
		-- replicated that state to clients. Root cause of "hit lands but no
		-- animation plays": a swing that connects while the attacker is
		-- stunned now fully resolves like any other hit.
		-- Free-tier damage multiplier (private-servers change) — applied to a
		-- local copy, never properties.damage itself, since properties can be a
		-- single table shared across multiple targets in an AOE swing.
		local damage = (properties.damage or 0) * ServerSettings.DamageMultiplier

		--helperFuncs.cleanUpAnimations(attacker)

		-- Combo tracks the target's consecutive landed-hit count so
		-- updateCombo() (Animate/init.local.luau) can play a hitKnockback
		-- reaction on the 5th hit, mirroring the attacker's own client-side
		-- swing-combo counter (AliveData.HitCombo, GeneralTool.local.luau).
		-- Resets on a time gap (no hit landed recently) same as HitCombo does,
		-- and hard-resets after reaching 5 so the cycle can repeat.
		local now = os.clock()
		if (CombatManager.lastComboHitAt[target] or 0) + settings.ComboResetGap < now then
			target.AliveData.Combo.Value = 0
		end
		CombatManager.lastComboHitAt[target] = now

		local newCombo = target.AliveData.Combo.Value + 1
		target.AliveData.Combo.Value = newCombo
		if newCombo >= 5 then
			-- Resetting in the same synchronous step as the increment above
			-- never actually replicates the intermediate 5 to clients — Roblox
			-- only sends the value a Value Instance holds at its next
			-- replication step, so an immediate 4->5->0 in one Lua call is
			-- observed client-side as a single 4->0 jump (confirmed via
			-- client-side print). task.defer alone wasn't a strong enough
			-- yield either — it resolves before the next Heartbeat, the same
			-- replication window as the increment, so 5 still never reached
			-- the client (confirmed: "Update Combo: 5" never printed at all).
			-- task.wait() actually yields past a Heartbeat, giving Value = 5
			-- its own replication step before this resets it.
			task.spawn(function()
				task.wait()
				target.AliveData.Combo.Value = 0
			end)
		end

		---- Play parry animation
		--local animTrack = helperFuncs.playAnimation(attacker, "hit")
		--if animTrack then
		--	Debris:AddItem(animTrack, 0.4)
		--end
		calculateDmg(attacker, target, damage)

		target.Humanoid:TakeDamage(damage)

		M1Reposition(attacker, target)
		-- Clean up block broken state if exists
		if target.AliveData.Dazed.Value and not isInCounterState(CombatManager.counterState, target) then
			target.AliveData.Dazed.Value = false
		end

		return "Damage"
	end
}

local function block(attacker, target, properties)
	local block = target.AliveData.Block.Value
	if not block then return "Damage" end

	target.AliveData.BlockVolume.Value -= properties.damage
	if target.AliveData.BlockVolume.Value <= 0 then
		return CombatStates.BlockBreaker(attacker, target, properties)
	end

	-- Free-tier damage multiplier (private-servers change) — local copy only;
	-- BlockVolume drain above deliberately stays unscaled (guard meter, not HP).
	local blockDamage = properties.damage * .3 * ServerSettings.DamageMultiplier
	calculateDmg(attacker, target, blockDamage)

	target.Humanoid:TakeDamage(blockDamage)

	return "Block"
end

function CombatManager.handleMeleeTaggedTarget(character, target, properties)
	local targetRoot = target:FindFirstChild("HumanoidRootPart")
	if not targetRoot then return end
	-- Calculate direction
	local direction = (character.HumanoidRootPart.Position - targetRoot.Position).Unit
	local lookDirection = targetRoot.CFrame.LookVector.Unit
	-- Determine combat state
	local currentState
	--if target.AliveData.Counter.Value then return "Counter" end
	if target:FindFirstChild("AliveData") and target.AliveData.IFrame.Value then return end

	-- PS+ friendly fire toggle (private-servers change, design.md Decision 2).
	-- Only suppresses damage between two players on the same non-neutral Team;
	-- NPCs and unassigned players are unaffected.
	if ServerSettings.FriendlyFireDisabled then
		local attackerPlr = Players:GetPlayerFromCharacter(character)
		local targetPlr = Players:GetPlayerFromCharacter(target)
		if attackerPlr and targetPlr and attackerPlr.Team and attackerPlr.Team == targetPlr.Team then
			return
		end
	end

	if properties.overwriteCounter then
		--currentState = properties.overwriteState
		CombatStates.Damage(character, target, properties)
	elseif CombatManager.counterState[target] == true then
		-- Only the FIRST hit while armed (counterState[target] == true) may
		-- claim the counter slot. counterState[target] is a single shared
		-- key — if a second attacker also hits target before this claim is
		-- consumed (LightReversal.triggerLightReversal reads it back out
		-- and clears it), their write would silently clobber the first
		-- attacker's claim and both attackers would race for one teleport/
		-- counter outcome. Once claimed (counterState[target] == character,
		-- not `true`), later hits fall through to normal resolution below
		-- instead of re-entering this branch.
		CombatManager.counterState[target] = character
		print(target, " is in counter state table: ", CombatManager.counterState)
		target.AliveData.Counter.Value = not target.AliveData.Counter.Value
		CombatStates.Daze(target, character, properties)
		currentState = "Counter"
	elseif (properties.action == "M1" or properties.action == "Critical") and CombatManager.activeDodgers[target] then
		currentState = CombatStates.Dodge(character, target, properties)
		--currentState = "Dodged"
	elseif (properties.action == "M1" or properties.action == "Critical") and target.AliveData.DashCancelIFrame.Value then
		-- Explicit allowlist, not target.AliveData.IFrame (a separate, broader
		-- flag already checked elsewhere) — Dash-Cancel i-frames only cover
		-- regular attacks (M1/Critical), never techniques/magic/environmental
		-- damage, per openspec/changes/movement-overhaul/proposal.md.
		currentState = "DashCanceled"
	elseif properties.parriable and target.AliveData.Parry.Value and direction:Dot(lookDirection) > -0.6 then
		if properties.nullParry then
			currentState = "Parry"
		else
			currentState = CombatStates.Parry(character, target)
		end
	elseif properties.blockBreaker then
		if target.AliveData.Block.Value then
			currentState = CombatStates.BlockBreaker(character, target, properties)
		elseif properties.forceDaze then
			currentState = CombatStates.Daze(character, target, properties)
		else
			currentState = CombatStates.Damage(character, target, properties)
		end
	elseif target.AliveData.Block.Value and direction:Dot(lookDirection) > -0.6 then
		currentState = block(character, target, properties)
	elseif properties.forceDaze then
		currentState = CombatStates.Daze(character, target, properties)
	else
		currentState = CombatStates.Damage(character, target, properties)
	end

	-- Critical knockback (openspec/changes/movement-overhaul, critical-knockback
	-- capability): only fires when the hit actually landed as a plain, unblocked
	-- Damage resolution — Block/Parry/BlockBreaker/Dodge/DashCanceled/Counter all
	-- return a different currentState above and are correctly excluded here.
	if currentState == "Damage" and properties.action == "Critical" then
		applyCriticalKnockback(character, target, direction)
	end

	-- Prepare properties for replication
	properties.instigator = character
	properties.target = target
	properties.state = currentState

	-- Replicate to nearby players
	local charPos = character.HumanoidRootPart.Position

	--for _, player in pairs(players) do
	--	if player.Character and (player.Character.HumanoidRootPart.Position - charPos).Magnitude < 300 then
	--		ReplicatorHandler:FireClient(player, properties)
	--	end
	--end
	if properties.category ~= false then
		for _, player in pairs(Players:GetPlayers()) do
			if player.Character and (player.Character.HumanoidRootPart.Position - charPos).Magnitude < settings.defaultRenderDistance then
				ReplicatorClient:FireClient(player, properties.category, properties.state, properties)
			end
		end
	end

	return currentState
	--helperFuncs.manageEntityCredit(target, character, properties)
end

function CombatManager.handleMeleeTaggedAOE(character, hbData, properties)
	local states = {}
	for i = 1, #hbData, 1 do
		local target = hbData[i]

		local targetRoot = target:FindFirstChild("HumanoidRootPart")
		if not targetRoot then continue end
		-- Calculate direction
		local direction = (character.HumanoidRootPart.Position - targetRoot.Position).Unit
		local lookDirection = targetRoot.CFrame.LookVector.Unit
		-- Determine combat state
		local currentState

		if target.AliveData.IFrame.Value then return end

		--if CombatManager.counterState[target] then target.AliveData.Counter.Value = true; character.AliveData.Dazed.Value = true return "Counter" end

		if properties.overwriteCounter then
			--currentState = properties.overwriteState
			CombatStates.Damage(character, target, properties)
		elseif CombatManager.counterState[target] == true then
			-- See the matching guard in handleMeleeTaggedTarget above: only the
			-- first hit while armed may claim the shared counterState[target]
			-- slot, so a second target caught in the same AOE swing doesn't
			-- clobber the first one's claim.
			CombatManager.counterState[target] = character
			print(target, " is in counter state table: ", CombatManager.counterState)
			target.AliveData.Counter.Value = not target.AliveData.Counter.Value
			CombatStates.Daze(target, character, properties)
			currentState = "ForceDazed"
		elseif properties.action == "M1" and CombatManager.activeDodgers[target] then
			currentState = CombatStates.Dodge(character, target, properties)
			--currentState = "Dodged"
		elseif properties.action == "M1" and target.AliveData.DashCancelIFrame.Value then
			-- Mirrors the same check in handleMeleeTaggedTarget above (kept scoped
			-- to "M1" here to match this function's existing activeDodgers check,
			-- not widened to "Critical" as part of this change).
			currentState = "DashCanceled"
		elseif properties.parriable and target.AliveData.Parry.Value and direction:Dot(lookDirection) > -0.6 then
			if properties.nullParry then
				currentState = "Parry"
			else
				currentState = CombatStates.Parry(character, target)
			end
		elseif properties.blockBreaker then
			if target.AliveData.Block.Value then
				currentState = CombatStates.BlockBreaker(character, target, properties)
			elseif properties.forceDaze then
				currentState = CombatStates.Daze(character, target, properties)
			else
				currentState = CombatStates.Damage(character, target, properties)
			end
		elseif target.AliveData.Block.Value and direction:Dot(lookDirection) > -0.6 then
			currentState = block(character, target, properties)
		elseif properties.forceDaze then
			currentState = CombatStates.Daze(character, target, properties)
		else
			currentState = CombatStates.Damage(character, target, properties)
		end
		-- Prepare properties for replication
		properties.instigator = character
		properties.target = target
		properties.state = currentState

		-- Replicate to nearby players
		local charPos = character.HumanoidRootPart.Position

		--for _, player in pairs(players) do
		--	if player.Character and (player.Character.HumanoidRootPart.Position - charPos).Magnitude < 300 then
		--		ReplicatorHandler:FireClient(player, properties)
		--	end
		--end
		if properties.category ~= false then
			for _, player in pairs(Players:GetPlayers()) do
				if player.Character and (player.Character.HumanoidRootPart.Position - charPos).Magnitude < settings.defaultRenderDistance then
					ReplicatorClient:FireClient(player, properties.category, properties.state, properties)
				end
			end
		end
		table.insert(states, currentState)
		--helperFuncs.manageEntityCredit(target, character, properties)
	end
	return states
end

-- Called by a channeled skill's Activate right after its windup ends, so a
-- later "Cancel Skill" press knows when the cancelable window actually
-- started (not from Activate's own start, which would let a cancel land
-- before the player ever committed to the barrage).
function CombatManager.RegisterCancelableSkill(character : Model, cancelFn)
	CombatManager.cancelableSkills[character] = {
		startTime = os.clock(),
		cancel = cancelFn,
	}
end

function CombatManager.UnregisterCancelableSkill(character : Model)
	CombatManager.cancelableSkills[character] = nil
end

-- minCancelDelay: how long the skill must have been running before a cancel
-- is honored (e.g. Thrust Barrage's 1s "commit" window) — a press landing
-- before that is silently ignored rather than instantly ending the skill.
function CombatManager.TryCancelSkill(character : Model, minCancelDelay : number)
	local entry = CombatManager.cancelableSkills[character]
	if not entry then return false end
	if os.clock() - entry.startTime < minCancelDelay then return false end
	CombatManager.cancelableSkills[character] = nil
	entry.cancel()
	return true
end

return CombatManager
