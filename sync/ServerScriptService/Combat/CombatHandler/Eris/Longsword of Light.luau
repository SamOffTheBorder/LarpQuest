local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local InstigatorCharge = script.InstigatorCharge
local Instigator = script.Instigator
local InstigatorEnd = script.InstigatorEnd
local Target = script.Target

local hbPart = Instance.new("Part")
hbPart.Name = "LongswordOfSilenceHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Anchored = true
hbPart.Color = Color3.new(0.0745098, 0.647059, 1)
hbPart.Size = Vector3.new(40, 12, 90)

local LongswordOfLight = {}

-- Base properties template (never modify this directly)
local baseProperties = {
	action = "Longsword of Light",
	category = "MeleeDefaults",
	ModuleName = "Sword God",
	FunctionName = "LongswordOfLight",
	blockBreaker = true,
	parriable = false,
	nullParry = false,
	damage = 50,
}

-- Helper function to create a deep copy of properties
--local function copyProperties(original)
--	local copy = {}
--	for key, value in pairs(original) do
--		if type(value) == "table" then
--			copy[key] = copyProperties(value) -- Deep copy for nested tables
--		else
--			copy[key] = value
--		end
--	end
--	return copy
--end

local function calculateSafeTeleportDistance(character, intendedDistance)
	local humanoidRootPart = character.HumanoidRootPart
	local currentCFrame = humanoidRootPart.CFrame
	local forwardDirection = currentCFrame.LookVector -- Negative because we're going backwards

	-- Create raycast params
	local raycastParams = RaycastParams.new()
	raycastParams.FilterType = Enum.RaycastFilterType.Exclude
	raycastParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}

	-- Perform raycast from current position in the intended direction
	local raycastResult = workspace:Raycast(
		currentCFrame.Position,
		forwardDirection * intendedDistance,
		raycastParams
	)
	
	-- If we hit something, calculate safe distance (3 studs away from the wall)
	if raycastResult then
		local hitDistance = raycastResult.Distance
		local safeDistance = math.max(hitDistance - 5, 0) -- Minimum 3 studs from wall, or 0 if too close
		return safeDistance
	else
		-- No obstacle found, can teleport full distance
		return intendedDistance
	end
end

function LongswordOfLight.Activate(character)
	character.AliveData.SkillActive.Value = true
	character.AliveData.Cutscene.Value = true
	character.AliveData.IFrame.Value = true
	
	CombatManager.TechniqueQueueMod(character, true, 3)

	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")

	local InstigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorCharge)
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(Instigator)
	local instigatorEndTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorEnd)
	
	--==================== vv Phase 1 vv ====================--
	
	--character.AliveData.ForceAction.Value = true
	
	--local activationProps = table.clone(baseProperties) --copyProperties(baseProperties)
	--activationProps.status = 1
	--hbTypes.replicateToSingleClient(character, activationProps, nil, 1)
	hbTypes.replicateToSingleClient(character, baseProperties, false, 1)

	local hb
	local targets
	local maxDistance
	local attackProps = table.clone(baseProperties)
	
	print("Longsword of Light [Server] 1")
	
	InstigatorChargeTrack:GetMarkerReachedSignal("Attack"):Connect(function()
		maxDistance = calculateSafeTeleportDistance(character, 90)
		hb = hbPart:Clone()
		hb.Size = Vector3.new(40, 12, maxDistance + 10)
		hb.Parent = workspace.FX
		hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -maxDistance/2)
		character.Humanoid.AutoRotate = false
		targets = hbTypes.hbCheck(character, hb, attackProps)
		
		print("Longsword of Light [Server] 3")
		
		local lightReversalCheck = false
		local lightReversalChar = nil
		for i, v in ipairs(targets) do
			if v.AliveData:FindFirstChild("LightReversalCounter") then 
				print("Light Reversal Counter Found In Target: ", v)
				lightReversalCheck = true 
				v.AliveData:FindFirstChild("LightReversalCounter").Value = true
				CombatManager.counterState[v] = character
				
				character.AliveData.SkillActive.Value = false
				character.AliveData.IFrame.Value = false
				--character.AliveData.ForceAction.Value = false
				character.AliveData.Cutscene.Value = false
				CombatManager.UnlockPlayers(character, nil)
				if hb then hb:Destroy() end
				print("Longsword of Light [Server] 3.5")
				--hbTypes.replicateToSingleClient(character, activationProps, nil, 0)
				--Send VFX again
				return
			end
		end
		
		print("Longsword of Light [Server] 4")
		
		for i, v in ipairs(targets) do
			v.AliveData.Cutscene.Value = true
			GripCarryRagdollManager.SetCharacterCollisions(v, false, "NonCollideEntity")
		end
		
		print("Longsword of Light [Server] 5")
		
		InstigatorTrack:Play()
		InstigatorChargeTrack:Stop()
		
		--Invisible User for teleport
		for _, part in pairs(character:GetDescendants()) do
			if part:IsA("BasePart") and part.Name ~= "HumanoidRootPart" and part.Name ~= "HB" and part.Name ~= "ArcherCameraPart" and not string.match(part.Name, "HB") then
				part.Transparency = 1
			end
		end
		
		print("Longsword of Light [Server] 6")
		
		character.HumanoidRootPart.Anchored = true
		character.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -maxDistance)
		-- Create another fresh copy for the attack phase
		
		
		--local attackProps = table.clone(baseProperties) --copyProperties(baseProperties)
		attackProps.hitTargets = targets
		--attackProps.status = 2
		attackProps.maxDistance = maxDistance
		--hbTypes.replicateToTargets(character, attackProps, false)
		hbTypes.replicateToTargets(character, attackProps, true, 2)
		hbTypes.replicateToSingleClient(character, attackProps, true, 2)
		
		print("Longsword of Light [Server] 7")
	end)
	
	InstigatorTrack.Ended:Connect(function()
		print("Longsword of Light [Server] 8")
		instigatorEndTrack:Play()
		task.wait(.15)
		for _, part in pairs(character:GetDescendants()) do
			if part:IsA("BasePart") and part.Name ~= "HumanoidRootPart" and part.Name ~= "HB" and part.Name ~= "ArcherCameraPart" and not string.match(part.Name, "HB") and part.Name ~= "GripPoint" then
				part.Transparency = 0
			end
		end
		
		task.spawn(function()
			local tools = ToolManager.GetAllHoslteredWeapons(character)
			ToolManager.ForceTransparency(character, tools[1], 1)
			ToolManager.ForceTransparency(character, tools[2], 1)
		end)
		
		print("Longsword of Light [Server] 9")
		
		task.wait(.2)
		
		-- Create a final fresh copy for the completion phase
		--local completionProps = copyProperties(baseProperties)
		--completionProps.hitTargets = targets
		--completionProps.active = true -- This triggers the cleanup in your client code
		--completionProps.maxDistance = maxDistance
		--hbTypes.replicateToClient(character, completionProps, true, 2, 500)
		hbTypes.replicateToClient(character, attackProps, true, 1, 500)
		
		print("Longsword of Light [Server] 10")
		
		--[[
		for i, v in ipairs(targets) do
			task.spawn(function()
				local bodyVelocity = Instance.new("BodyVelocity")
				bodyVelocity.MaxForce = Vector3.new(0, math.huge, 0)
				bodyVelocity.Parent = v.HumanoidRootPart

				GripCarryRagdollManager.setUpRagdollTrue(v)
				local startTime = tick()
				local elapsed = 0

				while elapsed < .125 do
					elapsed = tick() - startTime
					local t = elapsed / 2
					local speed = 75 * (1 - t) * (1 - t) + 5
					bodyVelocity.Velocity = Vector3.new(0, speed, 0)
					task.wait()
				end

				bodyVelocity:Destroy()
				GripCarryRagdollManager.SetCharacterCollisions(v, true)
				GripCarryRagdollManager.setUpRagdollFalse(v)
				v.AliveData.Cutscene.Value = false
			end)
		end
		]]
		
		for i, v in ipairs(targets) do
			task.spawn(function()
				local bodyVelocity = Instance.new("BodyVelocity")
				bodyVelocity.MaxForce = Vector3.new(0, math.huge, 0)
				bodyVelocity.Parent = v.HumanoidRootPart

				GripCarryRagdollManager.setUpRagdollTrue(v)

				local totalDuration = 1
				local initialSpeed = 60
				local startTime = tick()
				local elapsed = 0

				while elapsed < totalDuration do
					elapsed = tick() - startTime
					local t = elapsed / totalDuration
					-- Exponential decay from initial speed down to floating speed
					local speed = initialSpeed * math.exp(-t * 6) + -6
					bodyVelocity.Velocity = Vector3.new(0, speed, 0)
					task.wait()
				end

				bodyVelocity:Destroy()
				
				task.wait(2)
				
				GripCarryRagdollManager.SetCharacterCollisions(v, true)
				GripCarryRagdollManager.setUpRagdollFalse(v)
				v.AliveData.Cutscene.Value = false
				CombatManager.UnlockPlayers(nil, v)
				print("Longsword of Light [Server] 11.5")
			end)
		end
		
		print("Longsword of Light [Server] 11")
		
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		CombatManager.handleMeleeTaggedAOE(character, targets, attackProps)
		CombatManager.UnlockPlayers(character, nil)
		
		task.wait(1.25)
		character.HumanoidRootPart.Anchored = false
		character.AliveData.SkillActive.Value = false
		character.AliveData.ForceAction.Value = false
		character.AliveData.Cutscene.Value = false
		character.Humanoid.AutoRotate = true
		character.AliveData.IFrame.Value = false
		
		print("Longsword of Light [Server] 12")
		
		if hb then hb:Destroy() end
		
		print("Longsword of Light [Server] 13")
		--hb:Destroy()
	end)

	InstigatorChargeTrack:Play()
	
	print("Longsword of Light [Server] 2")
end

return LongswordOfLight