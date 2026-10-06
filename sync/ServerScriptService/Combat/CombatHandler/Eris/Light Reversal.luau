local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorAnimation = script.Instigator
local InstigatorChargeAnimation = script.InstigatorCharge
local LongswordOfLightAlternateEndingAnimation = script.LongswordOfLightAlternateEnding

local hbPart = Instance.new("Part")
hbPart.Name = "LongswordOfSilenceHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Anchored = true
hbPart.Color = Color3.new(0.0745098, 0.647059, 1)
hbPart.Size = Vector3.new(20, 12, 65)

local LightReversal = {}

-- Base properties template (never modify this directly)
local properties = {
	action = "Light Reversal",
	category = false,
	ModuleName = "Sword God",
	FunctionName = "LightReversal",
	blockBreaker = true,
	parriable = false,
	nullParry = false,
	damage = 30,
	damageDelay = 1,
}

local function teleportNStuff(character, target)
	--[[
	What to fix?
	
	- Always make sure to teleport being the target
	- Dont teleport into walls / buildings
	(If you will then just teleport to the characters exact position without a distance change)
	]]
	
	--CounterConnection:Disconnect()
	--hitFlag = true

	--character:FindFirstChild("LightReversalTrail", true).Enabled = true

	--Teleport the player to the enemy
	target = CombatManager.counterState[character]
	if not target then return end

	target.AliveData.Cutscene.Value, character.AliveData.Cutscene.Value = true, true
	character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = false, false
	
	character.HumanoidRootPart.Anchored = true
	target.HumanoidRootPart.Anchored = true

	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
	GripCarryRagdollManager.SetCharacterCollisions(target, false, "NonCollideEntity")
	local targetCF = target.HumanoidRootPart.CFrame
	local targetPos = targetCF.Position
	local distance = 3
	
	local rayOrigin = targetCF.Position
	local rayDirection = targetCF.LookVector * -distance -- Shooting backwards

	local raycastParams = RaycastParams.new()
	raycastParams.FilterType = Enum.RaycastFilterType.Exclude

	-- Safely build the ignore list so it doesn't error if FX is missing
	local ignoreList = {character, target}
	local fxFolder = workspace:FindFirstChild("FX")
	if fxFolder then
		table.insert(ignoreList, fxFolder)
	end

	raycastParams.FilterDescendantsInstances = ignoreList

	local raycastResult = workspace:Raycast(rayOrigin, rayDirection, raycastParams)

	-- 2. Determine Teleport Position based on Raycast
	if raycastResult then
		-- A WALL WAS HIT: Teleport to the exact position of the target without distance change.
		local exactPos = Vector3.new(targetCF.Position.X, character.HumanoidRootPart.Position.Y, targetCF.Position.Z)

		-- We apply the position, and just copy the target's rotation so CFrame math doesn't break
		character.HumanoidRootPart.CFrame = CFrame.new(exactPos) * targetCF.Rotation
	else
		-- PATH IS CLEAR: Teleport behind the target
		local teleportPos = targetCF.Position + rayDirection
		teleportPos = Vector3.new(teleportPos.X, character.HumanoidRootPart.Position.Y, teleportPos.Z)

		local lookAtTarget = Vector3.new(targetCF.Position.X, character.HumanoidRootPart.Position.Y, targetCF.Position.Z)
		character.HumanoidRootPart.CFrame = CFrame.new(teleportPos, lookAtTarget)
	end
	--[[
	-- Teleport position in front of target
	local teleportPos = targetPos + (targetCF.LookVector * -distance)

	-- Keep character's current height
	teleportPos = Vector3.new(teleportPos.X, character.HumanoidRootPart.Position.Y, teleportPos.Z)

	-- Look at target (at same height)
	local lookAtTarget = Vector3.new(targetPos.X, character.HumanoidRootPart.Position.Y, targetPos.Z)

	character.HumanoidRootPart.CFrame = CFrame.new(teleportPos, lookAtTarget)

	character.HumanoidRootPart.CFrame = CFrame.new(character.HumanoidRootPart.Position,  lookAtTarget)
	]]
end

function LightReversal.Activate(character)
	character.AliveData.SkillActive.Value = true
	character.AliveData.Combat.Value = true
	--character.AliveData.M1.Value = true
	
	local InstigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorChargeAnimation)
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	
	local target
	local targetCharacterClone
	
	CombatManager.counterState[character] = true
	
	local LightReversalBool : BoolValue = Instance.new("BoolValue")
	LightReversalBool.Name = "LightReversalCounter"
	LightReversalBool.Value = false
	LightReversalBool.Parent = character.AliveData
	
	local LightReversalBoolConnection
	local CounterConnection
	local hitFlag = false
	
	hbTypes.replicateToClient(character, properties, false, 0)
	
	local function triggerLightReversal()
		if hitFlag then return end -- Prevents the double-fire!
		hitFlag = true

		-- Disconnect both immediately
		if CounterConnection then CounterConnection:Disconnect() end
		if LightReversalBoolConnection then LightReversalBoolConnection:Disconnect() end

		target = CombatManager.counterState[character]
		if not target then return end

		teleportNStuff(character, target)

		print("Light Reversal Triggered")

		hbTypes.replicateToClient(character, properties, true, 1)
		InstigatorTrack:Play()
		task.wait(.5)
		InstigatorChargeTrack:Stop()
	end
	
	LightReversalBoolConnection = LightReversalBool.Changed:Connect(function()
		if LightReversalBool.Value == true then
			triggerLightReversal()
		end
	end)

	CounterConnection = character.AliveData.Counter.Changed:Connect(triggerLightReversal)
	
	Debris:AddItem(LightReversalBool, 5)

	--local CounterConnection
	--CounterConnection = character.AliveData.Counter.Changed:Connect(function()
	--	CounterConnection:Disconnect()
	--	hitFlag = true
	--	target = CombatManager.counterState[character]
		
	--	teleportNStuff(character, target)
		
	--	print("Light Reversal B")
		
	--	hbTypes.replicateToClient(character, properties, true, 1)
		
	--	InstigatorTrack:Play()
	--end)
	
	InstigatorTrack:GetMarkerReachedSignal("End"):Connect(function()
		--character:FindFirstChild("LightReversalTrail", true).Enabled = false
		local startTime = tick()
		local elapsed = 0

		--task.spawn(function()
		--	GripCarryRagdollManager.setUpRagdollTrue(target)
		--end)
		character.HumanoidRootPart.Anchored = false
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		character.AliveData.Cutscene.Value = false
		character.Humanoid.AutoRotate = true
		character.AliveData.SkillActive.Value = false
		character.AliveData.Combat.Value = false
		if LightReversalBool.Value then
			local LongswordOfLightAlternateEndingTrack : AnimationTrack = target.Humanoid.Animator:LoadAnimation(LongswordOfLightAlternateEndingAnimation)
			LongswordOfLightAlternateEndingTrack:Play()
			LongswordOfLightAlternateEndingTrack.Stopped:Wait()
			CombatManager.handleMeleeTaggedTarget(character, target, properties)
		end

		if target.Humanoid.Health - properties.damage < 0 then
			print("CUT IN HALF")
			--Cut in half vfx, detach the legs from hrp. Maybe just clone the character then detach the clone and make the actual character invisible
			targetCharacterClone = RS.Assets.General.PlayerDummy:Clone()
			--targetCharacterClone

			--Copy Character (Code coppied from PlayerJoin Script)

			local player = Players:GetPlayerFromCharacter(target)
			if not player then return end

			local humanoid = targetCharacterClone:WaitForChild("Humanoid")
			local userId = player.UserId

			--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
			--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
			--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Physics, false)

			local success, description = pcall(function()
				return Players:GetHumanoidDescriptionFromUserIdAsync(userId)
			end)

			GripCarryRagdollManager.setUp(targetCharacterClone)
			GripCarryRagdollManager.SetCharacterCollisions(targetCharacterClone, false, "NonCollideEntity")
			targetCharacterClone.HumanoidRootPart.CFrame = target.HumanoidRootPart.CFrame
			targetCharacterClone.Parent = workspace.FX

			if success and description then
				-- Disable scaling changes
				description.HeightScale = 1
				description.WidthScale = 1
				description.DepthScale = 1
				description.HeadScale = 1
				description.ProportionScale = 0  -- R15 style: 0 = blocky
				description.BodyTypeScale = 0    -- R15 style: 0 = classic body

				-- Apply everything else (clothes, accessories, etc.)
				humanoid:ApplyDescriptionAsync(description)
				humanoid.RigType = Enum.HumanoidRigType.R15
			else
				warn("Failed to get HumanoidDescription for", player)
			end

			for i, v in ipairs(targetCharacterClone:GetDescendants()) do
				if v:IsA("MeshPart") then
					v.Transparency = 0
				end
			end

			print("POSITIONED")
			local weldConstraint = Instance.new("WeldConstraint")
			weldConstraint.Part0 = target.HumanoidRootPart
			weldConstraint.Part1 = targetCharacterClone.HumanoidRootPart
			weldConstraint.Parent = targetCharacterClone.HumanoidRootPart
			weldConstraint.Enabled = true

			--targetCharacterClone.Parent = workspace.FX

			for i, v in ipairs(target:GetDescendants()) do
				if v:IsA("MeshPart") then
					v.Transparency = 1
				end
			end

			task.wait(1)

			--GripCarryRagdollManager.setUp(targetCharacterClone)
			--GripCarryRagdollManager.setUpRagdollTrue(targetCharacterClone)

			-- DETACH LOWER BODY: Destroy all joints connecting lower torso to upper body
			local lowerTorso = targetCharacterClone:FindFirstChild("LowerTorso")
			local upperTorso = targetCharacterClone:FindFirstChild("UpperTorso")

			if lowerTorso then
				-- Destroy the Root joint (connects lower torso to upper torso)
				if lowerTorso:FindFirstChild("Root") then
					lowerTorso.Root:Destroy()
					print("Destroyed Root joint")
				end

				-- Destroy Waist joint (another connection point)
				if lowerTorso:FindFirstChild("Waist") then
					lowerTorso.Waist:Destroy()
					print("Destroyed Waist joint")
				end

				-- Destroy Motor6D joints from lower torso to legs
				--for _, joint in ipairs(lowerTorso:GetChildren()) do
				--	if joint:IsA("Motor6D") then
				--		joint:Destroy()
				--		print("Destroyed joint:", joint.Name)
				--	end
				--end
			end

			-- Also destroy connections from upper torso to lower torso
			if upperTorso then
				for _, joint in ipairs(upperTorso:GetChildren()) do
					if joint:IsA("Motor6D") and 
						(joint.Name == "Waist" or joint.Name == "Root" or 
							joint.Part1 == lowerTorso or joint.Part0 == lowerTorso) then
						joint:Destroy()
						print("Destroyed upper torso joint:", joint.Name)
					end
				end
			end

			--GripCarryRagdollManager.setUpRagdollTrue(targetCharacterClone)
			--GripCarryRagdollManager.Death(target)
		else
			--GripCarryRagdollManager.setUpRagdollTrue(target)
			--task.spawn(function()
			--	task.wait(3)
			--	GripCarryRagdollManager.setUpRagdollFalse(target)
			--end)

			GripCarryRagdollManager.setUpRagdollTrue(target)
			print("A")
			--GripCarryRagdollManager.setUpRagdollTrue(targetCharacterClone)
			print("B")
			task.spawn(function()
				task.wait(3)
				GripCarryRagdollManager.setUpRagdollFalse(target)
				--GripCarryRagdollManager.setUpRagdollFalse(targetCharacterClone)
			end)
		end

		CombatManager.handleMeleeTaggedTarget(character, target, properties)

		--character.HumanoidRootPart.Anchored = false
		--GripCarryRagdollManager.SetCharacterCollisions(character, true)
		--character.AliveData.Cutscene.Value = false
		--character.Humanoid.AutoRotate = true
		--character.AliveData.SkillActive.Value = false
		if target and target:FindFirstChild("HumanoidRootPart") then
			target.HumanoidRootPart.Anchored = false
		end

		--local weldConstraint = Instance.new("WeldConstraint")
		--weldConstraint.Part0 = target.HumanoidRootPart
		--weldConstraint.Part1 = targetCharacterClone.HumanoidRootPart
		--weldConstraint.Parent = targetCharacterClone.HumanoidRootPart
		--weldConstraint.Enabled = true

		local bodyVelocity = Instance.new("BodyVelocity")
		bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		bodyVelocity.Parent = target.UpperTorso

		local lookVector = character.HumanoidRootPart.CFrame.LookVector

		while elapsed < .25 do
			elapsed = tick() - startTime
			local t = elapsed / 2

			-- Exponential decay curve (starts fast, slows down quickly)
			local speed = 100 * (1 - t) * (1 - t) + 5

			-- Apply velocity (50% backward, 75% upward)
			bodyVelocity.Velocity = (lookVector * speed * 0.25) + Vector3.new(0, speed * .8, 0)

			task.wait()
		end

		bodyVelocity:Destroy()

		task.wait(.5)

		--GripCarryRagdollManager.setUpRagdollFalse(target)

		--GripCarryRagdollManager.SetCharacterCollisions(character, true)
		GripCarryRagdollManager.SetCharacterCollisions(target, true)
		target.AliveData.Cutscene.Value = false
		--character.AliveData.Cutscene.Value = false
		--character.Humanoid.AutoRotate = true
		target.Humanoid.AutoRotate = true

		--character.AliveData.M1.Value = false
		--character.AliveData.SkillActive.Value = false

		Debris:AddItem(targetCharacterClone, 10)
	end)
	--[[
	InstigatorTrack.Ended:Connect(function()
		--character:FindFirstChild("LightReversalTrail", true).Enabled = false
		local startTime = tick()
		local elapsed = 0

		--task.spawn(function()
		--	GripCarryRagdollManager.setUpRagdollTrue(target)
		--end)
		if LightReversalBool.Value then
			local LongswordOfLightAlternateEndingTrack : AnimationTrack = target.Humanoid.Animator:LoadAnimation(LongswordOfLightAlternateEndingAnimation)
			LongswordOfLightAlternateEndingTrack:Play()
			LongswordOfLightAlternateEndingTrack.Stopped:Wait()
			CombatManager.handleMeleeTaggedTarget(character, target, properties)
		end
		
		if target.Humanoid.Health - properties.damage < 0 then
			print("CUT IN HALF")
			--Cut in half vfx, detach the legs from hrp. Maybe just clone the character then detach the clone and make the actual character invisible
			targetCharacterClone = RS.Assets.General.PlayerDummy:Clone()
			--targetCharacterClone
			
			--Copy Character (Code coppied from PlayerJoin Script)
			
			local player = Players:GetPlayerFromCharacter(target)
			if not player then return end

			local humanoid = targetCharacterClone:WaitForChild("Humanoid")
			local userId = player.UserId

			--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
			--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
			--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Physics, false)

			local success, description = pcall(function()
				return Players:GetHumanoidDescriptionFromUserIdAsync(userId)
			end)
			
			GripCarryRagdollManager.setUp(targetCharacterClone)
			GripCarryRagdollManager.SetCharacterCollisions(targetCharacterClone, false, "NonCollideEntity")
			targetCharacterClone.HumanoidRootPart.CFrame = target.HumanoidRootPart.CFrame
			targetCharacterClone.Parent = workspace.FX
			
			if success and description then
				-- Disable scaling changes
				description.HeightScale = 1
				description.WidthScale = 1
				description.DepthScale = 1
				description.HeadScale = 1
				description.ProportionScale = 0  -- R15 style: 0 = blocky
				description.BodyTypeScale = 0    -- R15 style: 0 = classic body

				-- Apply everything else (clothes, accessories, etc.)
				humanoid:ApplyDescriptionAsync(description)
				humanoid.RigType = Enum.HumanoidRigType.R15
			else
				warn("Failed to get HumanoidDescription for", player)
			end
			
			for i, v in ipairs(targetCharacterClone:GetDescendants()) do
				if v:IsA("MeshPart") then
					v.Transparency = 0
				end
			end
			
			print("POSITIONED")
			local weldConstraint = Instance.new("WeldConstraint")
			weldConstraint.Part0 = target.HumanoidRootPart
			weldConstraint.Part1 = targetCharacterClone.HumanoidRootPart
			weldConstraint.Parent = targetCharacterClone.HumanoidRootPart
			weldConstraint.Enabled = true
			
			--targetCharacterClone.Parent = workspace.FX
			
			for i, v in ipairs(target:GetDescendants()) do
				if v:IsA("MeshPart") then
					v.Transparency = 1
				end
			end
			
			task.wait(1)
			
			--GripCarryRagdollManager.setUp(targetCharacterClone)
			--GripCarryRagdollManager.setUpRagdollTrue(targetCharacterClone)
			
			-- DETACH LOWER BODY: Destroy all joints connecting lower torso to upper body
			local lowerTorso = targetCharacterClone:FindFirstChild("LowerTorso")
			local upperTorso = targetCharacterClone:FindFirstChild("UpperTorso")

			if lowerTorso then
				-- Destroy the Root joint (connects lower torso to upper torso)
				if lowerTorso:FindFirstChild("Root") then
					lowerTorso.Root:Destroy()
					print("Destroyed Root joint")
				end

				-- Destroy Waist joint (another connection point)
				if lowerTorso:FindFirstChild("Waist") then
					lowerTorso.Waist:Destroy()
					print("Destroyed Waist joint")
				end

				-- Destroy Motor6D joints from lower torso to legs
				--for _, joint in ipairs(lowerTorso:GetChildren()) do
				--	if joint:IsA("Motor6D") then
				--		joint:Destroy()
				--		print("Destroyed joint:", joint.Name)
				--	end
				--end
			end

			-- Also destroy connections from upper torso to lower torso
			if upperTorso then
				for _, joint in ipairs(upperTorso:GetChildren()) do
					if joint:IsA("Motor6D") and 
						(joint.Name == "Waist" or joint.Name == "Root" or 
							joint.Part1 == lowerTorso or joint.Part0 == lowerTorso) then
						joint:Destroy()
						print("Destroyed upper torso joint:", joint.Name)
					end
				end
			end
			
			--GripCarryRagdollManager.setUpRagdollTrue(targetCharacterClone)
			--GripCarryRagdollManager.Death(target)
		else
			--GripCarryRagdollManager.setUpRagdollTrue(target)
			--task.spawn(function()
			--	task.wait(3)
			--	GripCarryRagdollManager.setUpRagdollFalse(target)
			--end)
			
			GripCarryRagdollManager.setUpRagdollTrue(target)
			print("A")
			--GripCarryRagdollManager.setUpRagdollTrue(targetCharacterClone)
			print("B")
			task.spawn(function()
				task.wait(3)
				GripCarryRagdollManager.setUpRagdollFalse(target)
				--GripCarryRagdollManager.setUpRagdollFalse(targetCharacterClone)
			end)
		end
		
		CombatManager.handleMeleeTaggedTarget(character, target, properties)
		
		character.HumanoidRootPart.Anchored = false
		if target and target:FindFirstChild("HumanoidRootPart") then
			target.HumanoidRootPart.Anchored = false
		end
		
		--local weldConstraint = Instance.new("WeldConstraint")
		--weldConstraint.Part0 = target.HumanoidRootPart
		--weldConstraint.Part1 = targetCharacterClone.HumanoidRootPart
		--weldConstraint.Parent = targetCharacterClone.HumanoidRootPart
		--weldConstraint.Enabled = true

		local bodyVelocity = Instance.new("BodyVelocity")
		bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		bodyVelocity.Parent = target.UpperTorso

		local lookVector = character.HumanoidRootPart.CFrame.LookVector

		while elapsed < .25 do
			elapsed = tick() - startTime
			local t = elapsed / 2

			-- Exponential decay curve (starts fast, slows down quickly)
			local speed = 100 * (1 - t) * (1 - t) + 5

			-- Apply velocity (50% backward, 75% upward)
			bodyVelocity.Velocity = (lookVector * speed * 0.25) + Vector3.new(0, speed * .8, 0)

			task.wait()
		end

		bodyVelocity:Destroy()

		task.wait(.5)

		--GripCarryRagdollManager.setUpRagdollFalse(target)
		
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		GripCarryRagdollManager.SetCharacterCollisions(target, true)
		target.AliveData.Cutscene.Value = false
		character.AliveData.Cutscene.Value = false
		character.Humanoid.AutoRotate = true
		target.Humanoid.AutoRotate = true
		
		--character.AliveData.M1.Value = false
		character.AliveData.SkillActive.Value = false
		
		Debris:AddItem(targetCharacterClone, 10)
	end)
	
	]]
	
	local startCounterFlag = false
	
	InstigatorChargeTrack:GetMarkerReachedSignal("Counter"):Connect(function(value)
		if value == "Start" then
			startCounterFlag = true
		end
	end)
	
	InstigatorChargeTrack.Ended:Connect(function()
		if hitFlag and startCounterFlag then
			--character.AliveData.M1.Value = true
			CombatManager.counterState[character] = nil
		else
			character.AliveData.SkillActive.Value = false
			character.AliveData.Combat.Value = false
			--character.AliveData.M1.Value = false
			InstigatorChargeTrack:Destroy()
			InstigatorTrack:Destroy()
			CounterConnection:Disconnect()
			CombatManager.counterState[character] = nil
			
			hbTypes.replicateToClient(character, properties, false, 1)
		end
	end)
	
	InstigatorChargeTrack:Play()
	
end

return LightReversal