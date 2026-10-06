local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local MovementAuthority = require(game.ServerScriptService.Combat.MovementAuthority)

local InstigatorChargeAnimation = script.InstigatorCharge
local InstigatorAnimation = script.Instigator
local InstigatorEndAnimation = script.InstigatorEnd
local TargetAnimation = script.Target

local dashDuration = .3
local dashSpeed = 200

local BackstepStab = {}

local properties = {
	action = "Backstep Stab",
	category = false,
	ModuleName = "Sword God",
	FunctionName = "BackstepStab",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	damage = 20
}

function BackstepStab.Activate(character)
	-- movement-authority: claim before ANY physics object touches
	-- HumanoidRootPart, at a higher priority than Dash, so activating this
	-- technique mid-dash preempts it immediately — the dash's own loop sees
	-- MovementOwner change and tears down its BodyGyro/BodyVelocity on its
	-- very next tick, instead of leaving a stale rotation lock pinning this
	-- technique's facing (the root cause of the reported bug). A denied claim
	-- (something still-higher-priority already holds this character, e.g. a
	-- hard knockback) is not currently special-cased — see design.md's Risks
	-- section; this technique proceeds either way today, matching its
	-- pre-existing behavior of not checking for concurrent forces at all.
	local movementToken = MovementAuthority.Claim(character, "Backstep Stab", MovementAuthority.Priority.Technique)

	character.AliveData.SkillActive.Value = true
	character.AliveData.Cutscene.Value = true

	local InstigatorChargeTrack = character.Humanoid.Animator:LoadAnimation(InstigatorChargeAnimation)
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	local InstigatorEndTrack = character.Humanoid.Animator:LoadAnimation(InstigatorEndAnimation)

	local bodyVelocity = Instance.new("BodyVelocity")
	local targetHit = false
	local hitTarget = nil

	local function releaseMovementAuthority()
		if movementToken then
			MovementAuthority.Release(movementToken)
			movementToken = nil
		end
	end

	local function stopMovement()
		if bodyVelocity then
			bodyVelocity.MaxForce = Vector3.zero
			bodyVelocity:Destroy()
			bodyVelocity = nil
		end
		character.HumanoidRootPart.AssemblyLinearVelocity = Vector3.zero
	end

	local stabMarker = false
	local hitConfirm = false
	local stopped = false
	-- Handle the stabbing logic after positioning
	InstigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function(marker)
		if marker == "Start" then
			repeat
				task.wait(.01)
			until stabMarker or character.AliveData.Stun.Value or hitTarget.AliveData.Parry.Value or hitTarget.AliveData.Block.Value or hitTarget.AliveData.Counter.Value
			if character.AliveData.Stun.Value or hitTarget.AliveData.Parry.Value or hitTarget.AliveData.Block.Value or hitTarget.AliveData.Counter.Value then stopped = true end
			hitConfirm = true
		elseif marker == "Stab" and hitTarget then
			stabMarker = true
			task.wait(.01)
			local report = CombatManager.handleMeleeTaggedTarget(character, hitTarget, properties)
			if report ~= "Parry" and report ~= "Counter" and report ~= "Block" and hitConfirm and not stopped then
				local TargetTrack = hitTarget.Humanoid.Animator:LoadAnimation(TargetAnimation)
				hitTarget.AliveData.Cutscene.Value = true
				TargetTrack:Play()
				hbTypes.replicateToClient(character, {ModuleName = "Sword God", FunctionName = "BackstepStab", target = hitTarget}, true, 1)
			else
				InstigatorTrack:Stop()
			end
		elseif marker == "Jump" and hitTarget then
			hbTypes.replicateToClient(character, properties, true, 2)

			InstigatorEndTrack:Play()

			character.HumanoidRootPart.Anchored = false

			-- movement-authority: this backflip object is created under the same
			-- claim Activate() took at the top of this function — hitTarget only
			-- reaches this "Jump" marker after a successful hit-confirm, and
			-- nothing releases movementToken between Activate() and here (the
			-- release points are Ended/Stopped/the miss-cleanup branch, none of
			-- which have fired yet at this point in the flow), so this is
			-- covered rather than racing a second, separate claim.
			local bodyVelocity3 = Instance.new("BodyVelocity")
			bodyVelocity3.Velocity = Vector3.zero
			bodyVelocity3.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
			bodyVelocity3.Parent = character.HumanoidRootPart

			local lookVector = character.HumanoidRootPart.CFrame.LookVector
			local startTime = tick()
			local elapsed = 0

			-- Backflip movement
			while elapsed < 0.1 and MovementAuthority.IsHolder(movementToken) do
				elapsed = tick() - startTime
				local t = elapsed / 0.5  -- Normalized time

				-- Exponential decay curve (starts fast, slows down quickly)
				local speed = 120 * math.exp(-1 * t)

				-- Apply velocity (50% backward, 75% upward)
				bodyVelocity3.Velocity = (-lookVector * speed * 0.5) + Vector3.new(0, speed * 0.75, 0)

				task.wait()
			end

			bodyVelocity3:Destroy()
		end
	end)

	InstigatorTrack.Ended:Connect(function()
		character.AliveData.SkillActive.Value = false
		character.AliveData.Cutscene.Value = false
		hbTypes.replicateToAllClients(character, {ModuleName = "Sword God", FunctionName = "BackstepStab", WeaponModelName = ToolManager.GetWeapon(character, 1).Name}, false, 2)
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		releaseMovementAuthority()

		InstigatorTrack:Destroy()

		if hitTarget then hitTarget.AliveData.Cutscene.Value = false end
	end)

	InstigatorTrack.Stopped:Connect(function()
		character.AliveData.SkillActive.Value = false
		character.AliveData.Cutscene.Value = false
		character.HumanoidRootPart.Anchored = false
		hbTypes.replicateToAllClients(character, {ModuleName = "Sword God", FunctionName = "BackstepStab", WeaponModelName = ToolManager.GetWeapon(character, 1).Name}, false, 2)
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		-- A technique interrupted by stun/parry/block (the "stopped" branch in
		-- the Attack marker handler above) must not leak its claim — this is
		-- the exit path that fires for exactly that case.
		releaseMovementAuthority()

		InstigatorTrack:Destroy()
		--character.HumanoidRootPart.Anchored = false

		if hitTarget then hitTarget.AliveData.Cutscene.Value = false end
	end)

	local function onHit(potentialTarget)
		if targetHit or potentialTarget == character then return end
		local root = potentialTarget:FindFirstChild("HumanoidRootPart")
		if not root then return end

		targetHit = true
		hitTarget = potentialTarget
		stopMovement()

		local charLook = character.HumanoidRootPart.CFrame.LookVector
		local flatLookVector = Vector3.new(charLook.X, 0, charLook.Z).Unit 

		-- The direction the target should look (Opposite to you)
		local direction = -flatLookVector 

		local targetPosition = hitTarget.HumanoidRootPart.Position

		-- The stab pose sits ~3 studs lower than HumanoidRootPart.Position, but
		-- blindly subtracting 3 with no floor check let both characters sink
		-- through the ground near ledges, stairs, slopes, or a mid-air hit.
		-- Raycast down to find the real floor and never place either character
		-- below it (small buffer so they don't clip into it either).
		local desiredY = targetPosition.Y - 3
		local groundParams = RaycastParams.new()
		groundParams.FilterType = Enum.RaycastFilterType.Exclude
		groundParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}
		local groundResult = workspace:Raycast(targetPosition + Vector3.new(0, 5, 0), Vector3.new(0, -50, 0), groundParams)
		if groundResult then
			desiredY = math.max(desiredY, groundResult.Position.Y + 0.1)
		end
		local groundedTargetPosition = Vector3.new(targetPosition.X, desiredY, targetPosition.Z)

		-- 2. Pivot the Target
		-- We create a CFrame at their (now grounded) position, looking in the flat direction
		local newTargetCFrame = CFrame.lookAt(groundedTargetPosition, groundedTargetPosition + direction)
		hitTarget:PivotTo(newTargetCFrame)

		-- 3. Snap the Character
		-- Position relative to the target's already-grounded CFrame — no extra
		-- Y offset here anymore, or the attacker would sink past the target's
		-- own ground clamp
		local snapOffset = CFrame.new(.5, 0, -4.75) * CFrame.Angles(0, math.rad(180), 0)
		character:PivotTo(newTargetCFrame * snapOffset)

		character.HumanoidRootPart.Anchored = true

		InstigatorTrack:Play()
	end

	-- START CHARGE

	hbTypes.replicateToAllClients(character, {ModuleName = "Sword God", FunctionName = "BackstepStab", WeaponModelName = ToolManager.GetWeapon(character, 1).Name}, false, 1)

	InstigatorChargeTrack:Play()
	-- movement-authority (design.md Decision 7): Velocity is assigned BEFORE
	-- Parent. Previously MaxForce was set to a huge value and the object
	-- parented while Velocity still held its Instance.new default of
	-- Vector3.zero — for one frame that's an infinitely-strong command to
	-- hold perfectly still, not merely "not yet pushing." Explicit zero here
	-- (the charge itself doesn't move the character) makes that first frame's
	-- intent visible instead of relying on an unset default.
	-- A dash that has already finished its loop can still have its BodyVelocity
	-- parented to the root part: the client only destroys it after a dashCD/6
	-- recovery wait (Animate/init.local.luau's cleanup), and its preemption
	-- check lives INSIDE the dash loop, which has already exited by then. So
	-- claiming MovementAuthority above cannot remove it — nothing is left
	-- polling MovementOwner to react. Two BodyVelocities on one HumanoidRootPart
	-- both apply, and the dash's decaying X/Z command cancels most of this
	-- technique's forward impulse: the lunge visibly fails to jolt when used
	-- right after a dash. Clear any stale mover before adding ours.
	for _, mover in ipairs(character.HumanoidRootPart:GetChildren()) do
		if mover:IsA("BodyVelocity") or mover:IsA("BodyGyro") then
			mover:Destroy()
		end
	end

	bodyVelocity.Velocity = Vector3.zero
	bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
	bodyVelocity.Parent = character.HumanoidRootPart

	-- Raycast parameters for the look-ahead
	local rp = RaycastParams.new()
	rp.FilterType = Enum.RaycastFilterType.Exclude
	rp.FilterDescendantsInstances = {character, workspace.FX}

	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")

	hbTypes.replicateToClient(character, properties, true, 0)

	local startTime = tick()
	while tick() - startTime < dashDuration and not targetHit do
		-- movement-authority: this technique already claimed at a
		-- higher-than-Dash priority above, so losing the claim here means
		-- something even more important (e.g. a hard knockback/fling) has
		-- taken over — stop applying our own movement rather than fighting it.
		if not MovementAuthority.IsHolder(movementToken) then
			break
		end

		local elapsed = tick() - startTime
		local t = math.clamp(elapsed / dashDuration, 0, 1)
		local speed = dashSpeed * (1 - t) * (1 - t) + 5

		-- RAYCAST LOOK-AHEAD (Compensates for high speed)
		local rayDirection = character.HumanoidRootPart.CFrame.LookVector * 6
		local result = workspace:Raycast(character.HumanoidRootPart.Position, rayDirection, rp)

		if result and result.Instance then
			onHit(result.Instance.Parent)
			if targetHit then break end
		end

		if bodyVelocity and bodyVelocity.Parent then
			bodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * speed
		else
			break
		end
		task.wait()
	end

	-- Cleanup if missed
	if not targetHit then
		hbTypes.replicateToAllClients(character, {ModuleName = "Sword God", FunctionName = "BackstepStab", WeaponModelName = ToolManager.GetWeapon(character, 1).Name}, false, 2)
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		stopMovement()
		releaseMovementAuthority()
		character.AliveData.SkillActive.Value = false
		character.AliveData.Cutscene.Value = false
	end
end

return BackstepStab