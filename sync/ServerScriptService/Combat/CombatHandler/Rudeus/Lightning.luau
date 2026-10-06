local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorAnimation = script.Instigator

local properties = {
	action = "Lightning",
	category = 	false,
	ModuleName = "Water",
	FunctionName = "Lightning",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	--hitUser = true,
	damage = 100,
	attackType = "AOE",
}

local propertiesRapid = {
	action = "Lightning",
	category = 	false,
	ModuleName = "Water",
	FunctionName = "Lightning",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	--hitUser = true,
	damage = 10,
	attackType = "AOE",
}

local MAX_DIST = 300

local AshRemains = RS.Assets.General.AshRemains

local Lightning = {}

function Lightning.Activate(character, data)
	character.AliveData.SkillActive.Value = true
	--character.AliveData.ForceAction.Value = true
	--character.AliveData.Cutscene.Value = true
	character.AliveData.M1.Value = true
	
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	InstigatorTrack:Play()

	local replicatorRangeTargets = hbTypes.magnitudeCheck(character, {range = 1250, angle = 180, fullAOE = true, targetUser = true}, "AOE")

	-- Compute base position from mouse
	local mousePos = data.mouseCFrame
	local charPos = character.HumanoidRootPart.Position
	local direction = Vector3.new(mousePos.X, 0, mousePos.Z) - Vector3.new(charPos.X, 0, charPos.Z)
	direction = direction.Unit
	local distance = math.min((mousePos - charPos).Magnitude, MAX_DIST)
	local targetPos = charPos + (direction * distance)

	-- Raycast to ground
	local rayOrigin = targetPos + Vector3.new(0, 50, 0) -- start above
	local rayDirection = Vector3.new(0, -500, 0) -- cast downward

	local raycastParams = RaycastParams.new()
	raycastParams.FilterType = Enum.RaycastFilterType.Exclude
	raycastParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}

	local raycastResult = workspace:Raycast(rayOrigin, rayDirection, raycastParams)
	if raycastResult then
		targetPos = raycastResult.Position
		print("RAYCAST RESULT")
	end

	-- Package replication properties
	local newProps = table.clone(properties)
	newProps.hitTargets = replicatorRangeTargets
	newProps.targetPosition = CFrame.new(targetPos)

	-- Replication sequence
	--hbTypes.replicateToTargets(character, newProps, false)
	hbTypes.replicateToAllClients(character, newProps, false)

	--task.wait(.75)
	
	local varTime = 0
	repeat
		task.wait(.05)
		varTime += .05
	until varTime >= .75 or character.AliveData.Cutscene.Value
	
	character.AliveData.Cutscene.Value = true
	character.AliveData.IFrame.Value = true
	task.spawn(function()
		task.wait(3)
		character.AliveData.IFrame.Value = false
	end)
	
	task.wait(3)
	--task.wait(2)

	--hbTypes.replicateToTargets(character, newProps, true, 1)
	hbTypes.replicateToAllClients(character, newProps, true, 1)

	task.wait(.25)
	
	character.AliveData.IFrame.Value = false

	local targets1 = hbTypes.magnitudeCheck(character, {range = 25, angle = 180, fullAOE = true}, "AOE", targetPos)
	print("Lightning Targets: ", targets1)
	CombatManager.handleMeleeTaggedAOE(character, targets1, properties)
	
	local repTargets = hbTypes.magnitudeCheck(character, {range = 25, angle = 180, fullAOE = true, MagnitudeCheckOverride = true}, "AOE", targetPos)
	local newProps2 = table.clone(properties)
	newProps2.hitTargets = repTargets
	newProps2.targetPosition = targetPos
	--newProps2.targetUser = false
	hbTypes.replicateToTargets(character, newProps2, true, 2)
	
	--print("Lightning Targets", targets1)
	for i, v in ipairs(targets1) do
		print(v)
		if v.Humanoid.Health < 0 then
			local ash : Model = AshRemains:Clone()
			ash.Parent = workspace.FX
			
			ash.HumanoidRootPart.CFrame = v.HumanoidRootPart.CFrame * CFrame.new(0, -1, 0) * CFrame.Angles(90, 0, 0)
			ash.HumanoidRootPart.Anchored = false
			
			ash.HumanoidRootPart.Smoke.Ember.Enabled = true
			
			--local weld = Instance.new("Weld")
			--weld.Part0 = ash.HumanoidRootPart
			--weld.Part1 = v.HumanoidRootPart
			--weld.Parent = ash
			--ash.HumanoidRootPart.Anchored = true
			
			
			--ash.HumanoidRootPart.CFrame = v.HumanoidRootPart.CFrame
			
			--GripCarryRagdollManager.setUp(ash)
			--GripCarryRagdollManager.CreateJoints(ash)
			--GripCarryRagdollManager.setUpRagdollTrue(ash)

			Debris:AddItem(ash, 12)
			--Debris:AddItem(weld, 7)
			print("Model: ", ash)
		end
	end

	task.spawn(function()
		local i = 6
		repeat
			local targets2 = hbTypes.magnitudeCheck(character, {range = 25, angle = 180, fullAOE = true}, "AOE", targetPos)
			CombatManager.handleMeleeTaggedAOE(character, targets2, propertiesRapid)
			i -= 1
			task.wait(.025)
		until i < 1
	end)

	--character.AliveData.ForceAction.Value = false
	character.AliveData.Cutscene.Value = false
	character.AliveData.SkillActive.Value = false
	character.AliveData.M1.Value = false
end

return Lightning
