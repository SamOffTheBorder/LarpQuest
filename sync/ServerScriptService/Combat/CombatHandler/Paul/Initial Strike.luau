-- Rush/charge template note (applies to any future ability with a committed
-- forward dash — see Four Legged Form for the fuller version of this pattern):
-- the dash should auto-"jump" at a target the moment one enters range, OR let
-- the player force that jump early by pressing the same ability key again
-- mid-dash. Never require the dash to run its full distance before it can
-- connect, and never let a re-press start a second, independent dash.

local Debris = game:GetService("Debris")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local InstigatorAnimation = script.Instigator

local hbPart = Instance.new("Part")
hbPart.Name = "InitialStrikeHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(4, 6, 4)

local dashDuration = .25
local dashSpeed = 200

-- Auto-jump acquisition: polled the same way Four Legged Form polls its rush
-- (a welded .Touched hitbox can tunnel past a fast-moving target between
-- frames, so the jump instead homes in on the closest valid target found by
-- magnitudeCheck once one is in range).
local ACQUIRE_RANGE = 14
local ACQUIRE_ANGLE = 45

-- The Dash marker (see instigatorTrack:GetMarkerReachedSignal("Attack")
-- below) sits at 0.75s into the authored Instigator track (measured via
-- KeyframeSequenceProvider). Jumping the track's TimePosition here to
-- pre-empt the windup is purely a VISUAL sync -- Roblox does not refire
-- marker signals for a TimePosition seek, so the actual dash-start logic is
-- never triggered by the seek itself; startDash() below is called directly.
local DASH_MARKER_TIME = 0.75

-- Re-pressing the ability key mid-dash signals "commit now" — same idiom as
-- Four Legged Form's FORCE_LEAP_FLAG_NAME. Every press calls Activate fresh
-- through CombatServer.OnServerInvoke, so a BoolValue parented to the
-- character is the only way a second press can reach the first call's
-- locals. cleanup() destroys it on every terminal path so a stale flag can
-- never survive into the next dash.
local FORCE_JUMP_FLAG_NAME = "InitialStrikeForceJump"

local InitialStrike = {}

local properties = {
	action = "Initial Strike",
	category = "MeleeDefaults",
	ModuleName = "Sword God",
	FunctionName = "InitialStrike",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	forceDaze = false,
	damage = 30
}

function InitialStrike.Activate(character, data)
	local aliveData = character:FindFirstChild("AliveData")
	local humanoid = character:FindFirstChild("Humanoid")
	local hrp = character:FindFirstChild("HumanoidRootPart")
	if not aliveData or not humanoid or not hrp then return "No rig" end

	-- A second press of the ability key lands here while the first dash is
	-- still SkillActive. Set the force-jump flag and return -- do NOT fall
	-- through into a second dash. Mirrors Four Legged Form's re-press branch.
	if aliveData.SkillActive.Value then
		local flag = character:FindFirstChild(FORCE_JUMP_FLAG_NAME)
		if flag then
			flag.Value = true
			return "Jump Forced"
		end
		return "Busy"
	end

	-- Busy-gate (matches Four Legged Form/Dual Sword Toss): refuse without
	-- mutating anything if Paul can't act right now. A stunned/ragdolled/dying
	-- character starting a 200-stud dash is the bug this guards against.
	if aliveData.Cutscene.Value
		or aliveData.Ragdoll.Value
		or aliveData.Stun.Value
		or aliveData.Dazed.Value
		or aliveData.Dying.Value
	then
		return "Busy"
	end

	local sword = character:FindFirstChild("Nobels Short Sword")
	local weaponTrail = sword and sword:FindFirstChild("WeaponTrail")
	local originalWalkSpeed = humanoid.WalkSpeed

	aliveData.SkillActive.Value = true
	aliveData.ForceAction.Value = true
	aliveData.Dash.Value = true

	local instigatorTrack : AnimationTrack = humanoid.Animator:LoadAnimation(InstigatorAnimation)

	local hb = hbPart:Clone()

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = hrp
	weld.Part1 = hb
	weld.Name = "InitialStrikeWeld"

	local bodyVelocity2 = Instance.new("BodyVelocity")
	local bodyVelocity = Instance.new("BodyVelocity")
	bodyVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
	bodyVelocity2.MaxForce = Vector3.new(math.huge, 0, math.huge)

	local runFlag = false
	local dashFlag = true
	local dashStarted = false
	local finished = false
	local connections = {}

	-- Parented AFTER the busy-gate above so a press that lands before this
	-- line correctly falls through to "Busy" rather than silently forcing a
	-- jump that has no dash to attach to yet.
	local forceJumpFlag = Instance.new("BoolValue")
	forceJumpFlag.Name = FORCE_JUMP_FLAG_NAME
	forceJumpFlag.Value = false
	forceJumpFlag.Parent = character

	if weaponTrail then weaponTrail.Enabled = true end

	-- Single idempotent teardown (Four Legged Form's cleanup() idiom) so
	-- death/removal mid-dash, the "End" marker, and a landed hit all funnel
	-- through the same forward-movement stop + hitbox destroy instead of each
	-- needing its own copy.
	local function cleanup(reason)
		if finished then return end
		finished = true
		runFlag = true
		dashFlag = false

		for _, c in ipairs(connections) do
			if c.Connected then c:Disconnect() end
		end
		table.clear(connections)

		if bodyVelocity2.Parent then bodyVelocity2:Destroy() end
		if bodyVelocity.Parent then bodyVelocity:Destroy() end
		if hb.Parent then hb:Destroy() end

		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		if weaponTrail then weaponTrail.Enabled = false end

		-- Destroy on every terminal path. Leaving it parented past this dash
		-- would let a stray late press from THIS activation bleed into the
		-- next one and force-commit a jump the player never intended.
		if forceJumpFlag and forceJumpFlag.Parent then
			forceJumpFlag:Destroy()
		end

		if humanoid.Parent then humanoid.WalkSpeed = originalWalkSpeed end

		if aliveData.Parent then
			aliveData.Dash.Value = false
			aliveData.SkillActive.Value = false
			aliveData.ForceAction.Value = false
		end

		print("[Initial Strike] cleanup:", reason)
	end

	local dyingValue = aliveData:FindFirstChild("Dying")
	if dyingValue then
		table.insert(connections, dyingValue.Changed:Connect(function(isDying)
			if isDying then cleanup("instigator died") end
		end))
	end
	table.insert(connections, character.AncestryChanged:Connect(function(_, parent)
		if not parent then cleanup("instigator removed") end
	end))

	-- Dash start, extracted so it can be reached two ways: the normal path
	-- (the "Dash" animation marker below) and the early path (auto-acquire or
	-- a force-press during the windup, see the pre-dash loop further down).
	-- Guarded by dashStarted so whichever path gets there first wins and the
	-- other becomes a no-op -- an acquisition landing the same frame the
	-- marker fires must never start two overlapping dashes.
	local function startDash()
		if finished or dashStarted then return end
		dashStarted = true
		runFlag = true
		humanoid.WalkSpeed = 28
		hb.Parent = workspace.FX
		hb.CFrame = hrp.CFrame * CFrame.new(0, 0, -2)
		weld.Parent = hrp

		hbTypes.replicateToClient(character, properties,  false, 1)

		bodyVelocity2:Destroy()
		local startTime = tick()
		bodyVelocity.Parent = hrp
		GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
		while dashFlag and not finished do
			local elapsed = tick() - startTime
			local t = elapsed / dashDuration
			local speed = dashSpeed * (1 - t) * (1 - t) + 5
			bodyVelocity.Velocity = hrp.CFrame.LookVector * speed
			task.wait()
		end
		if finished then return end
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		bodyVelocity:Destroy()
		aliveData.ForceAction.Value = false
	end

	table.insert(connections, instigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function(value)
		if finished then return end
		if value == "Dash" then
			startDash()
		else
			-- "End" marker: stop the forward dash immediately (breaks the loop
			-- above) and force-destroy the hitbox right here rather than only
			-- relying on instigatorTrack.Ended or the 3s Debris fallback — if
			-- nothing was touched, the hitbox would otherwise keep existing
			-- (and keep being weld-carried) for however long the animation's
			-- tail/recovery frames run past this marker.
			dashFlag = false
			if weaponTrail then weaponTrail.Enabled = false end
			if hb.Parent then hb:Destroy() end
		end
	end))

	local targetHit = false
	local hbConnection
	hbConnection = hb.Touched:Connect(function(part)
		if targetHit or finished then return end
		local target = part.Parent
		local targetHumanoidRootPart = target and target:FindFirstChild("HumanoidRootPart")

		if not targetHumanoidRootPart then return end
		targetHit = true
		hbConnection:Disconnect()
		hb:Destroy()
		local report = CombatManager.handleMeleeTaggedTarget(character, target, properties)
		if report ~= "Parry" and report ~= "Counter" then
			target.AliveData.SkillActive.Value = true
			target.AliveData.Equip.Value = false
			local tabs = table.clone(properties)
			tabs.target = target
			hbTypes.replicateToClient(character, tabs, true, 1)
			-- Raw transparency toggling (old transChangeAllWeapons) hid the weapon
			-- model but left the target's Animate script still playing its
			-- weapon-equipped stance/run animations and never told the client to
			-- drop into default anims — ToolManager.Unequip both hides the weapon
			-- AND fires ForceUnequip to the target's client, which is what actually
			-- resets Animate back to base run/idle. Mirrored by Equip below to
			-- restore the weapon-specific stance once the disarm window ends.
			ToolManager.Unequip(target, true, false)
			target.AliveData.WeaponActive.Value = false
			task.delay(5, function()
				if target.Parent then
					ToolManager.Equip(target, true, false)
					target.AliveData.SkillActive.Value = false
					target.AliveData.WeaponActive.Value = true
				end
			end)
		end
	end)
	table.insert(connections, hbConnection)

	table.insert(connections, instigatorTrack.Ended:Connect(function()
		cleanup("animation ended")
	end))
	instigatorTrack:Play()
	Debris:AddItem(hb, 3)

	humanoid.WalkSpeed = 42

	bodyVelocity2.Parent = hrp

	-- Auto-jump / force-jump: polled every frame of the windup, same idiom as
	-- Four Legged Form's rush loop. A target entering ACQUIRE_RANGE, or the
	-- player re-pressing the ability key (forceJumpFlag), skips the rest of
	-- the windup and jumps straight into startDash() instead of waiting for
	-- the "Dash" marker to arrive on its own. TimePosition is seeked to
	-- DASH_MARKER_TIME purely so the animation reads as "already leaning into
	-- the dash" rather than snapping -- it does not drive any logic here.
	while not runFlag and not finished do
		task.wait()
		if bodyVelocity2.Parent then
			bodyVelocity2.Velocity = hrp.CFrame.LookVector * 42
		end

		local target = hbTypes.magnitudeCheck(character, {
			range = ACQUIRE_RANGE,
			angle = ACQUIRE_ANGLE,
			targetUser = false,
		}, "Target")

		if target or forceJumpFlag.Value then
			pcall(function() instigatorTrack.TimePosition = DASH_MARKER_TIME end)
			startDash()
			break
		end
	end

	if bodyVelocity2.Parent then bodyVelocity2:Destroy() end
end

return InitialStrike