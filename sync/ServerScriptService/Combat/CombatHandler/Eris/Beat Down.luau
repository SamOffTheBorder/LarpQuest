local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local BeatDownInstigatorChargeAnimation = script.InstigatorCharge
local BeatDownInstigatorAnimation = script.Instigator
local BeatDownTargetAnimation = script.Target

local BeatDown = {}

local propertiesFirstHit = {
	action = "Beat Down",
	category = false,
	ModuleName = "Fist",
	FunctionName = "BeatDown",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	damage = 10
}

local propertiesReg = {
	action = "Beat Down",
	category = "Fist",
	ModuleName = "Fist",
	FunctionName = "BeatDown",
	blockBreaker = true,
	parriable = false,
	nullParry = false,
	damage = 2.5
}

-- Alternative: transChange for all weapons
local function transChangeAllWeapons(character, value)
	if ToolManager.dataBase.modelPointers[character] then
		for _, weapon in ipairs(ToolManager.dataBase.modelPointers[character]) do
			if weapon and weapon.Parent then
				weapon.Transparency = value
				for i, v in ipairs(weapon:GetChildren()) do
					if v:IsA("MeshPart") then
						v.Transparency = value
					end
				end
			end
		end
	end
end

local function transChange(character, value)
	character:FindFirstChild("Single Edge Falchion").Transparency = value
	for i, v in ipairs(character:FindFirstChild("Single Edge Falchion"):getChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = value
		end
	end
end

function BeatDown.Activate(character)
	character.AliveData.SkillActive.Value = true
	character.AliveData.WeaponActive.Value = false
	transChangeAllWeapons(character, 1)
	local target = nil

	local InstigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(BeatDownInstigatorChargeAnimation)

	--local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(BeatDownInstigatorAnimation)
	--local TargetTrack : AnimationTrack

	InstigatorChargeTrack:Play()
	task.wait(.25)
	hbTypes.replicateToClient(character, propertiesFirstHit, true, 0)
	repeat
		task.wait(.01)
		--target = hbTypes.magnitudeCheck(character, {range = 8, angle = 60}, "Target")
		target = hbTypes.magnitudeCheck(character, {range = 6, angle = 60}, "Target")
	until not InstigatorChargeTrack.IsPlaying or target or character.AliveData.Stun.Value
	if not target or target == {} or character.AliveData.Stun.Value then character.AliveData.SkillActive.Value = false; character.AliveData.WeaponActive.Value = true; transChangeAllWeapons(character, 0) return end
	hbTypes.replicateToClient(character, propertiesFirstHit, true, 1.5)
	print("Beatdown Target: ", target)
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(BeatDownInstigatorAnimation)
	local TargetTrack : AnimationTrack = target.Humanoid.Animator:LoadAnimation(BeatDownTargetAnimation)

	-- Freeze both characters BEFORE resolving the first hit, not after.
	-- handleMeleeTaggedTarget can resolve to CombatStates.Damage, which calls
	-- M1Reposition — that function only skips nudging the target when
	-- Cutscene.Value is already true. Freezing after the hit resolved (the
	-- old order) let the target get a small, distance-dependent lerp/rotation
	-- nudge from M1Reposition right before we read their position below,
	-- which made the final snap land differently attempt to attempt.
	character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = true, true
	character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = false, false
	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity"); GripCarryRagdollManager.SetCharacterCollisions(target, false, "NonCollideEntity");

	--local report = CombatManager.handleMeleeTagged(character, {target}, propertiesFirstHit)
	local report = CombatManager.handleMeleeTaggedTarget(character, target, propertiesFirstHit)
	if report == "Parry" or report == "Counter" then
		-- Whiffed after already freezing — release immediately instead of
		-- leaving them stuck frozen.
		character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = true, true
		GripCarryRagdollManager.SetCharacterCollisions(character, true); GripCarryRagdollManager.SetCharacterCollisions(target, true);
		character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = false, false
		character.AliveData.SkillActive.Value = false
		character.AliveData.WeaponActive.Value = true
		transChangeAllWeapons(character, 0)
		InstigatorTrack:Destroy()
		TargetTrack:Destroy()
		return
	end --First hit can be parried

	-- Positioned exactly like BackStep Stab.lua's onHit: ground-clamp the
	-- TARGET where they stand (raycast down, never let them sit below the
	-- real floor), turn them to face back toward the attacker, then flip the
	-- ATTACKER 180 degrees around to the target's front. Only the ATTACKER's
	-- HumanoidRootPart gets anchored, and only AFTER both CFrame sets —
	-- anchoring the target too lets it fight the CFrame set depending on when
	-- physics last replicated their old (mid-charge, moving) CFrame, which is
	-- what made the old single-line CFrame snap land inconsistently.
	--
	-- Sets HumanoidRootPart.CFrame directly instead of Model:PivotTo() — all
	-- the math below is computed relative to HumanoidRootPart, but PivotTo
	-- moves the model's PIVOT, which only equals HumanoidRootPart when
	-- PrimaryPart is set to it. If it isn't (e.g. on the dummy), PivotTo
	-- offsets by whatever gap exists between the bounding-box center and the
	-- real root — exactly the "studs above, wrong angle" mismatch reported.
	local charLook = character.HumanoidRootPart.CFrame.LookVector
	local flatLookVector = Vector3.new(charLook.X, 0, charLook.Z).Unit

	-- The direction the target should look (back toward the attacker)
	local direction = -flatLookVector

	local targetPosition = target.HumanoidRootPart.Position

	local groundParams = RaycastParams.new()
	groundParams.FilterType = Enum.RaycastFilterType.Exclude
	groundParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}
	local desiredY = targetPosition.Y
	local groundResult = workspace:Raycast(targetPosition + Vector3.new(0, 5, 0), Vector3.new(0, -50, 0), groundParams)
	if groundResult then
		desiredY = math.max(desiredY, groundResult.Position.Y + 0.1)
	end
	local groundedTargetPosition = Vector3.new(targetPosition.X, desiredY, targetPosition.Z)

	local newTargetCFrame = CFrame.lookAt(groundedTargetPosition, groundedTargetPosition + direction)
	target.HumanoidRootPart.CFrame = newTargetCFrame

	-- Flip the attacker 180 around to the target's front, facing them (same
	-- 1-stud gap the original snap used)
	local snapOffset = CFrame.new(0, 0, -1) * CFrame.Angles(0, math.rad(0), 0)
	character.HumanoidRootPart.CFrame = newTargetCFrame * snapOffset

	character.HumanoidRootPart.Anchored = true

	InstigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function(marker)
		if marker == "Hit" then
			CombatManager.handleMeleeTaggedTarget(character, target, propertiesReg)
		end
	end)
	InstigatorTrack:Play(); TargetTrack:Play()
	hbTypes.replicateToClient(character, {ModuleName = propertiesReg.ModuleName, FunctionName = propertiesReg.FunctionName, target = target}, true, 1)
	InstigatorTrack:GetMarkerReachedSignal("End"):Connect(function(marker)
		print("TRACKENDED")
		character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = true, true
		character.HumanoidRootPart.Anchored, target.HumanoidRootPart.Anchored = false, false
		--SetCharacterCollisions(character, true); SetCharacterCollisions(target, true)
		GripCarryRagdollManager.SetCharacterCollisions(character, true); GripCarryRagdollManager.SetCharacterCollisions(target, true); 
		transChangeAllWeapons(character, 0)
		character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = false, false
		character.AliveData.SkillActive.Value = false
		character.AliveData.WeaponActive.Value = false
		InstigatorTrack:Stop()
	end)
	--InstigatorTrack.Ended:Connect(function()
	--	print("TRACKENDED")
	--	character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = true, true
	--	character.HumanoidRootPart.Anchored, target.HumanoidRootPart.Anchored = false, false
	--	--SetCharacterCollisions(character, true); SetCharacterCollisions(target, true)
	--	GripCarryRagdollManager.SetCharacterCollisions(character, true); GripCarryRagdollManager.SetCharacterCollisions(target, true); 
	--	transChangeAllWeapons(character, 0)
	--	character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = false, false
	--	character.AliveData.SkillActive.Value = false
	--	character.AliveData.WeaponActive.Value = false
	--	InstigatorTrack:Stop()
	--end)
	--task.wait(5)

end

return BeatDown
