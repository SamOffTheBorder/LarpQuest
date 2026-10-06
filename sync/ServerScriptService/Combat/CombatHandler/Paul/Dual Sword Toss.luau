--[[
	Dual Sword Toss — Paul's Mode [R], replacing Throwing Sword while Fallen
	Nobel Mode is active. See openspec/changes/paul-dual-sword-toss/.

	Why a separate module instead of a Mode branch inside Throwing Sword
	(design D1): cooldowns live in Techniques.luau keyed by technique NAME as a
	flat CoolDownTime. This ability needs 20s for one sword and 30s for two —
	one name cannot carry two values. Throwing Sword is left untouched and
	remains Paul's out-of-Mode [R].

	Flow:
	  1. Throw the OFF-HAND Magic Sword (D2 — the harsher loss, main-hand
	     melee, is the opt-in second cost, so the QTE press is a real risk).
	  2. Open a 6s QTE. Pressing [R] again throws the main-hand Short Sword
	     and escalates the cooldown to 30s.
	  3. Each blade returns 7s after ITS OWN throw, so the returns stagger.

	The single most important invariant here: a thrown blade ALWAYS comes
	back. Its return task.delay is armed at throw time and is not gated on
	Paul being alive, Mode still running, or the clone still existing. A blade
	whose return is conditional on live state is a blade that can be lost
	forever — and because ToolManager's database survives respawn, losing one
	leaves Paul permanently one-handed.
]]

local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local Debris = game:GetService("Debris")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local Events = RS:WaitForChild("Events")
local CombatServer : RemoteFunction = Events.CombatServer

local itemFolder = RS.Items

local LeftThrowAnimation = script.Left
local RightThrowAnimation = script.Right

-- Throw order is off-hand first (D2). bodyPart is recorded per blade so the
-- returning sword goes back to the hand it actually left from.
local OFFHAND = { weapon = "Nobels Magic Sword", bodyPart = "LeftHand", damage = 30 }
local MAINHAND = { weapon = "Nobels Short Sword", bodyPart = "RightHand", damage = 20 }

local SWORD_SPEED = 125    -- studs/sec, matches base Throwing Sword
local SPIN_SPEED = 5       -- rotations/sec
local RETURN_TIME = 7      -- per blade, from its own throw (vault)
local QTE_WINDOW = 6       -- seconds to press [R] again (vault)
local MIN_GAP_BETWEEN_THROWS = 1.5 -- second throw cannot register before this
local COOLDOWN_ONE = 20
local COOLDOWN_TWO = 30
local CLONE_LIFETIME = RETURN_TIME  -- NOT Debris' 3s: a 3s destroy against a
                                    -- 7s return leaves the blade invisible
                                    -- for 4 seconds.

local DualSwordToss = {}


local properties = {
	action = "Dual Sword Toss",
	category = "MeleeDefaults",
	ModuleName = "North God",
	FunctionName = "DualSwordToss",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	damage = OFFHAND.damage,
}

local SFX = {
	PullOut = "rbxassetid://80590120539142",
	Wind = "rbxassetid://125684148278704",
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 1
SoundTemplate.RollOffMaxDistance = 300

-- modelNames is shared ToolManager state. Removing the thrown weapon's name is
-- what produces "degraded melee" (D5) — DualMeleeM1 iterates this array and
-- emits one hitbox + damage instance per weapon, so a missing name costs Paul
-- a hitbox with no damage-multiplier code.
--
-- NOTE: DualMeleeM1 currently has ZERO callers (Misc/M1.luau:156, invoked
-- nowhere; all melee routes through MeleeM1). So this hook is correct but its
-- effect is unobservable until the Mode M1 chain wires up the dual path. What
-- IS verifiable today, and what actually matters, is that the array returns to
-- its exact pre-throw contents — a leaked removal permanently breaks Paul.
local function removeWeaponName(character, weaponName)
	local names = ToolManager.dataBase.modelNames[character]
	if not names then return end
	for i, name in ipairs(names) do
		if name == weaponName then
			table.remove(names, i)
			return
		end
	end
end

-- Idempotent by design: the return path can be reached twice (timer fires and
-- cleanup runs), and a double re-insert would give Paul a phantom third weapon.
--
-- It is also conditional on Paul STILL OWNING the weapon. The blade's return is
-- unconditional (D4) and fires up to 7s later, by which time Mode may have
-- ended — and deactivateMode runs ClearWeapons and rebuilds the base one-sword
-- kit. Blindly re-inserting there hands Paul the Mode-only Magic Sword while he
-- is out of Mode. Verified live: with the ability used, Mode ended leaving
-- [Short, Magic]; the no-ability control correctly ended with [Short].
--
-- The equipped model is the ownership record: ToolManager parents the real
-- weapon under the character, and ClearWeapons removes it. If it is gone, the
-- character no longer owns that weapon and the name must not come back.
local function restoreWeaponName(character, weaponName)
	local names = ToolManager.dataBase.modelNames[character]
	if not names then return end

	if not (character and character.Parent and character:FindFirstChild(weaponName)) then
		return -- weapon no longer owned (Mode ended, weapons cleared, char gone)
	end

	for _, name in ipairs(names) do
		if name == weaponName then return end
	end
	table.insert(names, weaponName)
end

-- Cooldown lives in the shared ReplicatedStorage index and is read by the
-- client at press time. Writing it here is what escalates 20s -> 30s.
local techniqueIndex = require(RS.Modules.Index.Techniques)

local function setCooldownTime(seconds)
	local entry = techniqueIndex.Melee and techniqueIndex.Melee[properties.action]
	if entry then
		entry.CoolDownTime = seconds
	end
end

-- Hiding is easy (everything goes to 1); RESTORING is the part that has to be
-- careful. An earlier version set every part back to 0, which forced the
-- normally-invisible HB hitbox visible -- a big red box floating on the blade,
-- because HB ships at Transparency = 1 / BrickColor "Really red" on both swords.
--
-- So the original value is captured per-part on the way down and replayed on the
-- way back up. Stored as an attribute on the part itself rather than in a module
-- table: it survives the character being replaced, cannot leak between players,
-- and is self-cleaning because the part dies with the character.
local ORIGINAL_TRANSPARENCY_ATTR = "DualSwordToss_OrigTransparency"

local function forEachPart(weapon, fn)
	if weapon:IsA("BasePart") then fn(weapon) end
	for _, v in ipairs(weapon:GetDescendants()) do
		if v:IsA("BasePart") then fn(v) end
	end
end

local function setBladeVisible(character, weaponName, visible)
	local weapon = character:FindFirstChild(weaponName)
	if not weapon then return end

	forEachPart(weapon, function(part)
		if visible then
			-- Restore what this part actually was, not a blanket 0.
			local orig = part:GetAttribute(ORIGINAL_TRANSPARENCY_ATTR)
			if orig ~= nil then
				part.Transparency = orig
				part:SetAttribute(ORIGINAL_TRANSPARENCY_ATTR, nil)
			end
		else
			-- Only capture on the FIRST hide. Re-capturing on a second hide would
			-- record the already-hidden 1 and lose the real value forever.
			if part:GetAttribute(ORIGINAL_TRANSPARENCY_ATTR) == nil then
				part:SetAttribute(ORIGINAL_TRANSPARENCY_ATTR, part.Transparency)
			end
			part.Transparency = 1
		end
	end)
end

-- One blade: hide it, remove its name, launch the projectile, and arm an
-- UNCONDITIONAL return. Returns the blade record.
local function throwBlade(character, spec, blades)
	local record = {
		weaponName = spec.weapon,
		bodyPart = spec.bodyPart,
		damage = spec.damage,
		clone = nil,
		thrownAt = os.clock(),
		returned = false,
	}
	table.insert(blades, record)

	setBladeVisible(character, spec.weapon, false)
	removeWeaponName(character, spec.weapon)

	local template = itemFolder:FindFirstChild(spec.weapon)
	if not template then
		warn("[Dual Sword Toss] missing item template: " .. spec.weapon)
	else
		local clone = template:Clone()
		record.clone = clone
		clone.Parent = workspace.FX

		-- The two swords are modelled on DIFFERENT local axes -- Magic Sword's blade
		-- runs along local Y (root rotation 0,0,180), Short Sword's along local Z
		-- (root rotation 0,0,-90). A single hardcoded orientation is therefore
		-- correct for one and visibly wrong for the other, which is why one blade
		-- tumbled on the wrong axis in flight.
		--
		-- Derive the blade's long axis from its own Size instead of assuming, so a
		-- re-modelled or newly added sword stays correct without touching this file.
		local bladeAxis, spinAxis = spec.bladeAxis, spec.spinAxis
		if not bladeAxis then
			local s = clone.Size
			if s.X >= s.Y and s.X >= s.Z then
				bladeAxis, spinAxis = Vector3.xAxis, Vector3.yAxis
			elseif s.Y >= s.Z then
				bladeAxis, spinAxis = Vector3.yAxis, Vector3.xAxis
			else
				bladeAxis, spinAxis = Vector3.zAxis, Vector3.yAxis
			end
		end

		-- Point the blade's long axis along the throw direction, whatever that axis
		-- is locally, rather than applying one fixed CFrame.Angles to both swords.
		local throwCF = character.HumanoidRootPart.CFrame
		local lookAt = CFrame.lookAt(throwCF.Position, throwCF.Position + throwCF.LookVector)
		if bladeAxis == Vector3.yAxis then
			-- local +Y must face forward: pitch the model up onto the look vector
			clone.CFrame = lookAt * CFrame.Angles(math.rad(-90), 0, 0)
		elseif bladeAxis == Vector3.xAxis then
			clone.CFrame = lookAt * CFrame.Angles(0, math.rad(90), 0)
		else
			-- local +Z already faces forward under lookAt's convention (-Z forward),
			-- so flip 180 to put the tip out front rather than behind.
			clone.CFrame = lookAt * CFrame.Angles(0, math.rad(180), 0)
		end
		record.spinAxis = spinAxis

		if clone:FindFirstChild("WeaponTrail") then
			clone.WeaponTrail.Enabled = true
		end

		local wind = SoundTemplate:Clone()
		wind.SoundId = SFX.Wind
		wind.Looped = true
		wind.Parent = clone
		wind:Play()

		-- Per-blade damage: the second sword is worth less (50 total across the
		-- pair), so properties are built per throw rather than shared.
		local bladeProps = table.clone(properties)
		bladeProps.damage = spec.damage

		local hitTargets = {}
		local hb = clone:FindFirstChild("HB")
		if hb then
			local connection
			connection = hb.Touched:Connect(function(part)
				local target = part.Parent
				if not target or not target:FindFirstChild("HumanoidRootPart") then return end
				if target == character or hitTargets[target] then return end
				hitTargets[target] = true
				CombatManager.handleMeleeTaggedTarget(character, target, bladeProps)
			end)
			clone.Destroying:Connect(function()
				if connection then connection:Disconnect() end
			end)
		end

		local bv = Instance.new("BodyVelocity")
		bv.Velocity = character.HumanoidRootPart.CFrame.LookVector * SWORD_SPEED
		bv.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		bv.Parent = clone

		-- Spin around the axis PERPENDICULAR to the blade, derived above. A
		-- hardcoded local Y here is only correct for a blade whose length runs on
		-- Z; applied to the Y-axis Magic Sword it spins the blade about its own
		-- length, which reads as a wobble rather than an end-over-end throw.
		local bav = Instance.new("BodyAngularVelocity")
		bav.AngularVelocity = clone.CFrame:VectorToWorldSpace(spinAxis * math.rad(360 * SPIN_SPEED))
		bav.MaxTorque = Vector3.new(math.huge, math.huge, math.huge)
		bav.Parent = clone

		-- Clone lifetime is owned here, not by Debris' base-module 3s.
		Debris:AddItem(clone, CLONE_LIFETIME)
	end

	-- THE INVARIANT. Armed at throw time, gated on nothing. Not on Paul being
	-- alive, not on Mode, not on the clone existing.
	task.delay(RETURN_TIME, function()
		DualSwordToss.returnBlade(character, record)
	end)

	return record
end

-- Idempotent — reachable from both the return timer and cleanup.
function DualSwordToss.returnBlade(character, record)
	if record.returned then return end
	record.returned = true

	if record.clone and record.clone.Parent then
		record.clone:Destroy()
	end
	record.clone = nil

	-- Guard on the character still existing, but only for the cosmetic half.
	-- The array restore below must run regardless, because ToolManager's
	-- database outlives the character instance.
	if character and character.Parent then
		setBladeVisible(character, record.weaponName, true)
	end
	restoreWeaponName(character, record.weaponName)
end

function DualSwordToss.Activate(character, data)
	local alive = character:FindFirstChild("AliveData")
	if not alive then return end

	-- 2.1 Refuse while busy, mutating nothing on refusal.
	for _, flag in ipairs({"SkillActive", "Cutscene", "Ragdoll", "Stun", "Dazed", "Dying"}) do
		local v = alive:FindFirstChild(flag)
		if v and v.Value then return end
	end

	-- 2.2 Refuse with nothing in hand. Without this, a cooldown edge case lets
	-- Paul "throw" a sword that is already airborne and desync the array.
	local names = ToolManager.dataBase.modelNames[character]
	if not names or #names < 1 then return end

	local hasOffhand = false
	for _, n in ipairs(names) do
		if n == OFFHAND.weapon then hasOffhand = true break end
	end
	if not hasOffhand then return end
	
	alive.SkillActive.Value = true

	local player = Players:GetPlayerFromCharacter(character)
	local blades = {}
	local cleaned = false
	local leftAttackReached = Instance.new("BindableEvent")
	local rightAttackReached = Instance.new("BindableEvent")
	local leftThrowStarted = false
	local rightThrowStarted = false
	local firstThrowAt

	local leftThrowTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(LeftThrowAnimation)
	local rightThrowTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(RightThrowAnimation)

	local leftAttackConnection = leftThrowTrack:GetMarkerReachedSignal("Attack"):Connect(function()
		if leftThrowStarted then return end
		leftThrowStarted = true
		if not cleaned then
			firstThrowAt = os.clock()
			throwBlade(character, OFFHAND, blades)
		end
		leftAttackReached:Fire()
	end)

	local rightAttackConnection = rightThrowTrack:GetMarkerReachedSignal("Attack"):Connect(function()
		if rightThrowStarted then return end
		rightThrowStarted = true
		if not cleaned then
			throwBlade(character, MAINHAND, blades)
		end
		rightAttackReached:Fire()
	end)

	-- D8, split into two jobs that an earlier version wrongly conflated.
	--
	-- finish() ends the ABILITY: clears SkillActive, nothing else. It must NOT
	-- touch the blades — they are mid-flight and come home on their own armed
	-- timers, which deliberately outlive this scope. (Having the teardown also
	-- return the blades made every throw resolve instantly: the weapon array
	-- dipped 2 -> 1 -> 2 inside a single synchronous call, so no sword ever
	-- visibly left Paul's hand.)
	--
	-- recoverBlades() is the EMERGENCY path, for death and disconnect only.
	-- There nobody is left to catch the swords, so pulling them back early is
	-- the correct recovery — the alternative is a permanently missing weapon,
	-- which survives respawn through ToolManager's database.
	
	local function finish(reason)
		if cleaned then return end
		cleaned = true
		print("[Dual Sword Toss] finish: " .. tostring(reason))

		if leftAttackConnection then leftAttackConnection:Disconnect() end
		if rightAttackConnection then rightAttackConnection:Disconnect() end
		leftAttackReached:Fire()
		rightAttackReached:Fire()

		if alive:FindFirstChild("SkillActive") then
			alive.SkillActive.Value = false
		end
	end

	local function recoverBlades(reason)
		print("[Dual Sword Toss] recoverBlades: " .. tostring(reason))
		for _, record in ipairs(blades) do
			DualSwordToss.returnBlade(character, record)
		end
		finish(reason)
	end

	-- Death is signalled by AliveData.Dying, NOT Humanoid.Died. This game runs
	-- a custom downed/ragdoll system: setting Health to 0 sets Dying = true and
	-- leaves the character parented, so Humanoid.Died never fires and a binding
	-- to it is dead code. Verified live — Died did not fire on a real kill,
	-- while Dying flipped true.
	local diedConn, ancestryConn
	local dyingValue = alive:FindFirstChild("Dying")
	if dyingValue then
		diedConn = dyingValue.Changed:Connect(function(isDying)
			if isDying then recoverBlades("instigator died") end
		end)
	end
	ancestryConn = character.AncestryChanged:Connect(function(_, parent)
		if not parent then recoverBlades("instigator left") end
	end)

	local pullOut = SoundTemplate:Clone()
	pullOut.SoundId = SFX.PullOut
	pullOut.Parent = character.HumanoidRootPart
	pullOut:Play()
	Debris:AddItem(pullOut, 3)

	hbTypes.replicateToClient(character, properties, false, 1)

	-- Throw 1: off-hand. The projectile is launched by the animation's
	-- "Attack" marker so the sword leaves the hand on the authored beat.
	leftThrowTrack:Play()
	if not leftThrowStarted and not cleaned then
		leftAttackReached.Event:Wait()
	end
	if cleaned then return end
	leftAttackConnection:Disconnect()

	-- QTE (D6). The first throw always happens; this gates only the second,
	-- and a miss is an ordinary outcome, not a failure path.
	--
	-- abilityConfirmation() client-side returns true only when the player
	-- pressed THE SAME slot that fired the ability (PressedID == TargetID),
	-- which is exactly "press [R] again". No new client code needed.
	local threwSecond = false
	if player then
		local ok, result = pcall(function()
			return CombatServer:InvokeClient(player, "Ability Confirmation", QTE_WINDOW)
		end)
		-- Coerced per Soul Piercer:165 — a client that errors, disconnects, or
		-- never answers resolves as "no second throw", never as a hang. The
		-- server trusts the client for exactly one boolean and nothing more.
		local confirmed = ok and result or false

		-- MIN_GAP_BETWEEN_THROWS: a legitimate confirm that lands too soon after
		-- the first throw is not rejected outright -- the player DID press in
		-- time, so denying the throw would read as a dropped input. Instead the
		-- server holds the confirm until the gap has elapsed, then proceeds,
		-- same as Soul Piercer already holds on QuickTimeResolved. This can push
		-- the effective throw past QTE_WINDOW on a press right at the wire; that
		-- is accepted here since the player's input was still within the window
		-- when it was made.
		if confirmed and not cleaned then
			local elapsed = os.clock() - firstThrowAt
			if elapsed < MIN_GAP_BETWEEN_THROWS then
				task.wait(MIN_GAP_BETWEEN_THROWS - elapsed)
			end
		end

		if confirmed and not cleaned then -- 'cleaned' true = the emergency path already ran
			local stillHasMain = false
			for _, n in ipairs(ToolManager.dataBase.modelNames[character] or {}) do
				if n == MAINHAND.weapon then stillHasMain = true break end
			end
			if stillHasMain then
				threwSecond = true
				hbTypes.replicateToClient(character, properties, false, 2)
				-- Throw 2: main-hand. Its projectile is also launched by the
				-- animation's "Attack" marker.
				rightThrowTrack:Play()
				if not rightThrowStarted and not cleaned then
					rightAttackReached.Event:Wait()
				end
				if cleaned then return end
				rightAttackConnection:Disconnect()
			end
		end
	end

	-- D7 (revised — see design.md): cooldown is enforced CLIENT-side. The
	-- client reads CoolDownTime out of the shared ReplicatedStorage Techniques
	-- index at press time (GeneralTool.client.luau:1590) and tweens the UI from
	-- it; there is no server-side cooldown gate anywhere in the codebase.
	--
	-- So escalation works by writing the index entry the client will read on
	-- its NEXT press, then restoring the one-sword default after the escalated
	-- window elapses. The index still DECLARES the weaker 20s value, so a bug
	-- in this path fails toward the shorter-but-correct-for-one-sword cooldown
	-- rather than silently granting a stronger outcome.
	if threwSecond then
		setCooldownTime(COOLDOWN_TWO)
		task.delay(COOLDOWN_TWO, function()
			setCooldownTime(COOLDOWN_ONE)
		end)
	end

	-- The ability is over once the throws resolve; the blades are still out.
	finish(threwSecond and "both thrown" or "one thrown")

	-- The death/leave handlers must stay live until the LAST blade is home,
	-- not merely until the ability ends — dying at t+3 with a blade airborne is
	-- exactly the case that strands a weapon. Disconnect only after the final
	-- return timer would have fired.
	task.delay(RETURN_TIME + 0.5, function()
		if diedConn then diedConn:Disconnect() end
		if ancestryConn then ancestryConn:Disconnect() end
	end)
end

return DualSwordToss
