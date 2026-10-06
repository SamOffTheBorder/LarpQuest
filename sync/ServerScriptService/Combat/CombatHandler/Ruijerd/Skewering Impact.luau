local Debris = game:GetService("Debris")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorChargeAnimation = script.InstigatorCharge
local InstigatorAnimation = script.Instigator
local TargetAnimmation = script.Target

local propertiesSkewer = {
	action = "Skewering Impact Air",
	category = "MeleeDefaults",
	ModuleName = "Spear",
	FunctionName = "SkeweringImpact",
	blockBreaker = false,
	parriable = true,
	nullParry = true,
	damage = 10,
	status = 1,
}

local propertiesImpact = {
	action = "Skewering Impact Ground",
	category = "MeleeDefaults",
	ModuleName = "Spear",
	FunctionName = "SkeweringImpact",
	blockBreaker = true,
	forceDaze = true,
	parriable = false,
	nullParry = false,
	damage = 25,
	status = 2,
}

local hbPart = Instance.new("Part")
hbPart.Name = "SkeweringImpactHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(4, 8, 4)

local hbPartSphere = Instance.new("Part")
hbPartSphere.Shape = Enum.PartType.Ball
hbPartSphere.Name = "SkeweringImpactBallHB"
hbPartSphere.CollisionGroup = "Entity"
hbPartSphere.CanCollide = false
hbPartSphere.CanQuery = true
hbPartSphere.Transparency = 1
hbPartSphere.Massless = true
hbPartSphere.Anchored = false
hbPartSphere.Color = Color3.new(0.380392, 1, 0.94902)
hbPartSphere.Size = Vector3.new(16, 16, 16)

local SkeweringImpact = {}

local function getGroundCFrame(character)
	local root = character:FindFirstChild("HumanoidRootPart")
	if not root then return nil end

	local rayOrigin = root.Position
	local rayDirection = Vector3.new(0, -1000, 0) -- Far enough to hit ground

	local params = RaycastParams.new()
	params.FilterDescendantsInstances = {character} -- Ignore self
	params.FilterType = Enum.RaycastFilterType.Exclude

	local result = workspace:Raycast(rayOrigin, rayDirection, params)
	if result then
		-- CFrame facing same direction as player, at ground height
		return CFrame.new(Vector3.new(root.Position.X, result.Position.Y, root.Position.Z))
	else
		return CFrame.new(root.Position) -- fallback if no ground hit
	end
end

function SkeweringImpact.Activate(character)
	character.AliveData.SkillActive.Value = true
	--character.AliveData.Combat.Value = true
	
	local instigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorChargeAnimation)
	
	instigatorChargeTrack:GetMarkerReachedSignal("Hold"):Connect(function()
		instigatorChargeTrack:AdjustSpeed(0)
	end)
	
	instigatorChargeTrack:Play()
	
	local bodyVelocity = Instance.new("BodyVelocity")
	bodyVelocity.MaxForce = Vector3.new(0, math.huge, 0)
	bodyVelocity.Parent = character.HumanoidRootPart

	-- The launch burst above only steers the Y axis, and Roblox's default air
	-- control is weak — once airborne the player had no real way to steer
	-- horizontally for the rest of the hang/fall, reading as "limited range."
	-- This runs the whole time the player is airborne (destroyed alongside
	-- everything else in hb.Destroying below) and pushes toward whatever
	-- direction the player is currently holding, giving direct air-strafing
	-- instead of relying on the humanoid's own weak in-air acceleration.
	local AIR_STRAFE_SPEED = 45
	local airStrafeVelocity = Instance.new("BodyVelocity")
	airStrafeVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
	airStrafeVelocity.Velocity = Vector3.new(0, 0, 0)
	airStrafeVelocity.Parent = character.HumanoidRootPart

	local airStrafeConnection = game:GetService("RunService").Heartbeat:Connect(function()
		local moveDirection = character.Humanoid.MoveDirection
		airStrafeVelocity.Velocity = moveDirection * AIR_STRAFE_SPEED
	end)

	local startTime = tick()
	local elapsed = 0
	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
	--hbTypes.replicateToSingleClient(character, propertiesSkewer)
	--hbTypes.replicateToClient(character, propertiesSkewer)
	hbTypes.replicateToClient(character, propertiesSkewer, true, 0)
	--hbTypes.replicateToClient(character, propertiesImpact, false, 1)
	while elapsed < .25 do
		elapsed = tick() - startTime
		local t = elapsed / 2
		--local speed = AnimSystem.Misc.dashSpeed * (1 - t) * (1 - t) + 5
		local speed = 125 * (1 - t) * (1 - t) + 5
		bodyVelocity.Velocity = Vector3.new(0, speed, 0)
		task.wait()
	end
	-- Clean up
	GripCarryRagdollManager.SetCharacterCollisions(character, true)
	bodyVelocity:Destroy()
	--hbTypes.replicateToSingleClient(character, propertiesImpact)
	hbTypes.replicateToClient(character, propertiesImpact, false, 0)
	local instigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	
	local hb = hbPart:Clone()
	hb.Parent = workspace.FX
	hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, -6, 0)
	
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = character.HumanoidRootPart
	weld.Part1 = hb
	weld.Name = "SkeweringImpactHBWeld"
	weld.Parent = character.HumanoidRootPart
	
	--hbSphere.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, -2, 0)
	
	local yPos
	local foundGround = false
	local hitTargetsSkewer = {}
	local targetTracks = {}
	local connection

	-- SkillActive only ever got released inside hb.Destroying, which only
	-- runs once the ground-detection branch below calls hb:Destroy() (or the
	-- timeout/stun cleanup below does it instead) — if the player never lands
	-- on a "Ground"/"Structure" part (falls into a void, gets stunned/parried
	-- mid-air, walks off collision the raycast didn't anticipate), hb was
	-- never destroyed and the player was locked out of M1/every other action
	-- forever. This mirrors Thrust Barrage's Stun-watcher pattern, plus a
	-- flat timeout as a backstop for the "never lands" case specifically.
	local done = false
	local stunWatcher
	local timeoutThread

	local function forceCleanup()
		if done then return end
		done = true
		if stunWatcher then stunWatcher:Disconnect() end
		if timeoutThread then task.cancel(timeoutThread) end
		if connection then connection:Disconnect() end
		if weld.Parent then weld:Destroy() end
		if hb.Parent then hb:Destroy() end
	end

	stunWatcher = character.AliveData.Stun:GetPropertyChangedSignal("Value"):Connect(function()
		if character.AliveData.Stun.Value then
			forceCleanup()
		end
	end)

	timeoutThread = task.delay(5, forceCleanup)

	connection = hb.Touched:Connect(function(part)
		--local target = hbTypes.findTargetInPart(part)
		
		local target = part.Parent
		local targetHumanoidRootPart = target:FindFirstChild("HumanoidRootPart")
		
		if part.CollisionGroup == "Ground"  or part.CollisionGroup == "Structure" then
			if foundGround then return end
			foundGround = true
			
			yPos = part.Position.Y + part.Size.Y/2

			instigatorTrack:Play()
			forceCleanup()
			print("HB Destroying")
		end
		
		if not targetHumanoidRootPart or hitTargetsSkewer[target] then return end
		local report = CombatManager.handleMeleeTaggedTarget(character, target, propertiesSkewer)
		if report ~= "Parry" and report ~= "Counter" then
			if not hitTargetsSkewer[target] then --This is where they get grabbed
				local targetTrack : AnimationTrack = target.Humanoid.Animator:LoadAnimation(TargetAnimmation)
				targetTracks[target] = targetTrack
				targetTrack:Play()
				print("Skwering Impact - Skewer Target: ", target)
				local weldTarget = Instance.new("WeldConstraint")
				hitTargetsSkewer[target] = weldTarget
				weldTarget.Part0 = character.HumanoidRootPart
				weldTarget.Part1 = targetHumanoidRootPart
				--weldTarget.Name = "SkeweringImpactTargetHBWeld"
				targetHumanoidRootPart.CFrame = CFrame.new(targetHumanoidRootPart.Position.X, character.HumanoidRootPart.Position.Y - math.random(5, 8), targetHumanoidRootPart.Position.Z)
				weldTarget.Parent = character.HumanoidRootPart
				--SetCharacterCollisions(target, false)
				GripCarryRagdollManager.SetCharacterCollisions(target, false, "NoCollide")
			end
		end
	end)

	hb.Destroying:Connect(function()
		--instigatorTrack:Play()
		instigatorChargeTrack:Stop()

		airStrafeConnection:Disconnect()
		airStrafeVelocity:Destroy()
		
		for i, v in pairs(hitTargetsSkewer) do
			--targetTracks[i]:Stop()
			--i.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame
			
			v:Destroy()
			--SetCharacterCollisions(i, true)
			GripCarryRagdollManager.SetCharacterCollisions(i, true)
			i.HumanoidRootPart.CFrame = CFrame.new(i.HumanoidRootPart.Position.X, character.HumanoidRootPart.Position.Y - 2, i.HumanoidRootPart.Position.Z)
			
			task.spawn(function()
				task.wait(.75)
				targetTracks[i]:Stop()
			end)
		end
		
		hbTypes.replicateToClient(character, propertiesImpact, false, 1)
		
		--task.wait(.125)
		task.wait(.1)
		--local hitTargetsImpact = hbTypes.magnitudeCheck(character, {range = 12, angle = 180,  fullAOE = true}, "AOE")
		--hbSphere.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, -2, 0)
		local hbSphere = hbPartSphere:Clone()
		hbSphere.Parent = workspace.FX
		hbSphere.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, -3, 0)

		local weldConstraint = Instance.new("WeldConstraint")
		weldConstraint.Part0 = character.HumanoidRootPart
		weldConstraint.Part1 = hbSphere
		weldConstraint.Parent = hbSphere
		
		print("HBSphere: ", hbSphere)
		
		local hitTargetsImpact = hbTypes.hbCheck(character, hbSphere, propertiesImpact)
		--table.remove(hitTargetsImpact, character)
		print("Skewering Impact Targets: ", hitTargetsImpact)
		if #hitTargetsImpact > 0 then CombatManager.handleMeleeTaggedAOE(character, hitTargetsImpact, propertiesImpact) end
		
		--weld2:Destroy()
		Debris:AddItem(hbSphere, 1) -- auto cleanup
		
		character.AliveData.SkillActive.Value = false
		--hbTypes.replicateToClient(character, propertiesImpact, false, 1)
	end)
		
	--repeat
	--	task.wait()
	--until character.Humanoid.FloorMaterial ~= Enum.Material.Air or character.Humanoid.FloorMaterial == Enum.Material.Plastic
	
	--instigatorTrack:Play()
	--========== vv Impact vv ==========--
	--task.wait(.125) --Might make for some fun interactions with time this long? kinda like a middle finger to the players lmao
	
	--character.AliveData.Combat.Value = false
end

return SkeweringImpact
