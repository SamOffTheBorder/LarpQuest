local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local Debris = game:GetService("Debris")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
--local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local Events = RS:WaitForChild("Events")
local CombatServer : RemoteFunction = Events.CombatServer

local SuperdiaSpear = RS.Items["Superdia Spear"]

local InstigatorSuccess = script.InstigatorSuccess
local InstigatorFail = script.InstigatorFail
local InstigatorSweep = script.InstigatorSweep

local TargetSuccess = script.TargetSuccess
local TargetFail = script.TargetFail
local targetFalls = {
	script.TargetFall1,
	script.TargetFall2
}
local TargetFall1 = script.TargetFall1
local TargetRise = script.TargetRise

local SoulPiercer = {}

local properties = {
	action = "Soul Piercer",
	category = false,
	ModuleName = "North God",
	FunctionName = "SoulPiercer",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	damage = 30,
	--status = 1,
}

local quickTimeProperties = {
	time = .75
}

local function transChange(character, value)
	local sword
	if character:FindFirstChild("Superdia Spear") then
		sword = character:FindFirstChild("Superdia Spear")
	end
	sword.Transparency = value
	for i, v in ipairs(sword:getChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = value
		end
	end
end

function SoulPiercer.Activate(character)
	character.AliveData.SkillActive.Value = true
	CombatManager.TechniqueQueueMod(character, true)

	local InstigatorSweepTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorSweep)
	local InstigatorSuccessTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorSuccess)
	local TargetMainRiseTrack : AnimationTrack = nil
	
	hbTypes.replicateToClient(character, properties, false, 1)
	
	local targetSweep
	local targetAnimData = {}
	local targetMain = nil
	
	local QuickTimeBool : boolean = false
	local QuickTimeEnded : boolean = false
	local QuickTimeResolved : boolean = false
	
	InstigatorSweepTrack:GetMarkerReachedSignal("Attack"):Connect(function(Reze)
		
		if Reze == "AOE" then
			character.AliveData.Cutscene.Value = true
			character.AliveData.IFrame.Value = true
			task.spawn(function()
				task.wait(3)
				character.AliveData.IFrame.Value = false
			end)
			character.HumanoidRootPart.Anchored = true	
			
			targetSweep = hbTypes.magnitudeCheck(character, {range = 10, angle = 90, fullAOE = true, targetUser = false})
			if #targetSweep == 0 then
				InstigatorSweepTrack:Stop()
				CombatManager.UnlockPlayers(character, nil)
				character.AliveData.SkillActive.Value = false
				character.AliveData.Cutscene.Value = false
				character.HumanoidRootPart.Anchored = false
				return 
			end
			
			targetMain = targetSweep[1]
			
			if not CombatManager.TryGrabLock(character, targetMain) then
				character.AliveData.SkillActive.Value = false
				character.AliveData.Cutscene.Value = false
				character.HumanoidRootPart.Anchored = false

				CombatManager.UnlockPlayers(character, nil)
				return
			end
			table.remove(targetSweep, 1)
			
			targetMain.AliveData.Cutscene.Value = true
			--targetMain.HumanoidRootPart.Anchored = true
			targetMain.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -4) * CFrame.Angles(math.rad(0), math.rad(0), math.rad(0))
			local TargetMainTrack : AnimationTrack = targetMain.Humanoid.Animator:LoadAnimation(TargetFall1):Play()
			--TargetMainTrack:Play()
			
			for i, targetChar in ipairs(targetSweep) do
				targetChar.AliveData.Cutscene.Value = true
				local tempTargetTrack : AnimationTrack = targetChar.Humanoid.Animator:LoadAnimation(targetFalls[math.random(1,2)])
				targetChar.HumanoidRootPart.Anchored = true
				targetChar.Humanoid.AutoRotate = false
				hbTypes.replicateToClient(targetChar, properties, false, 2)

				tempTargetTrack:GetMarkerReachedSignal("Hold"):Connect(function(Reze)
					if Reze == "End" then
						tempTargetTrack:AdjustSpeed(0)
					end
				end)

				tempTargetTrack:AdjustSpeed(.5)
				tempTargetTrack:Play()

				table.insert(targetAnimData, {
					character = targetChar,
					track = tempTargetTrack
				})
			end
			
			--Weld
			local weldConstraint : WeldConstraint = Instance.new("WeldConstraint")
			weldConstraint.Name = "SoulPiercer-TargetWeld"
			weldConstraint.Part1 = targetMain.HumanoidRootPart
			weldConstraint.Part0 = character.HumanoidRootPart
			weldConstraint.Parent = targetMain.HumanoidRootPart
			
			CombatManager.handleMeleeTaggedAOE(character, targetSweep, properties)
			CombatManager.handleMeleeTaggedTarget(character, targetMain, properties)
			
			TargetMainRiseTrack = targetMain.Humanoid.Animator:LoadAnimation(TargetRise)
			print("AOE Targets")
			GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity"); GripCarryRagdollManager.SetCharacterCollisions(targetMain, false, "NonCollideEntity");
		elseif Reze == "Target" then
			if not targetMain then return end
			TargetMainRiseTrack:Play()
			print("Single Target")
		end
	end)
	
	InstigatorSweepTrack:GetMarkerReachedSignal("QuickTime"):Connect(function(Reze)
		if Reze == "Start" then
			print("QuickTime Event Started")
			local ok, result = pcall(function()
				return CombatServer:InvokeClient(Players:GetPlayerFromCharacter(character), "Ability Confirmation", quickTimeProperties.time)
			end)
			QuickTimeBool = ok and result or false
			QuickTimeResolved = true
			--QuickTimeBool = CombatServer:InvokeClient(Players:GetPlayerFromCharacter(character), "Ability Confirmation", quickTimeProperties.time)
			--QuickTimeBool = CombatServer:InvokeClient(Players:GetPlayerFromCharacter(character), "Ability Confirmation")
			--QuickTimeBool = true
			
		elseif Reze == "End" then
			QuickTimeEnded = true
			character.AliveData.Cutscene.Value = false
			character.AliveData.SkillActive.Value = false
			character.HumanoidRootPart.Anchored = false
			GripCarryRagdollManager.SetCharacterCollisions(character, true);
			if targetMain == nil then return end
			
			--if QuickTimeBool then
				local TargetMainSuccessTrack : AnimationTrack = targetMain.Humanoid.Animator:LoadAnimation(TargetSuccess)
				print("QuickTime Event Ended")
				InstigatorSuccessTrack:Play(); TargetMainSuccessTrack:Play()
				print("SuccessTracks Playing")
				--Do other targets first
				
				task.wait(1)
				character.AliveData.IFrame.Value = false
				
				for _, targetData in ipairs(targetAnimData) do
					local tChar = targetData.character
					local track = targetData.track

					tChar.AliveData.Cutscene.Value = false
					tChar.HumanoidRootPart.Anchored = false
					tChar.Humanoid.AutoRotate = true
					-- Stop the animation track
					track:Stop()
				end
				
				--CombatManager.TechniqueQueueMod(character, false)
			--else  --I forgot tbh lmao
				
			--end
			
			--[[
			targetMain.HumanoidRootPart:FindFirstChild("SoulPiercer-TargetWeld"):Destroy()
			
			GripCarryRagdollManager.setUpRagdollTrue(targetMain)
			local lookVector = character.HumanoidRootPart.CFrame.LookVector

			local bodyVelocity = Instance.new("BodyVelocity")
			bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
			bodyVelocity.Parent = targetMain.HumanoidRootPart

			targetMain.AliveData.WallBounce.Value = true

			local startTime = tick()
			local elapsed = 0
			
			--GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
			while elapsed < .75 do
				elapsed = tick() - startTime
				local t = elapsed / 4
				local speed = 100 * (1 - t) * (1 - t) + 5
				bodyVelocity.Velocity = Vector3.new(speed, speed, speed) * lookVector
				task.wait()
			end

			--GripCarryRagdollManager.SetCharacterCollisions(character, true)
			GripCarryRagdollManager.SetCharacterCollisions(targetMain, true);
			bodyVelocity:Destroy()
			
			targetMain.AliveData.WallBounce.Value = false
			task.wait(2)
			GripCarryRagdollManager.setUpRagdollFalse(targetMain)
			
			targetMain.AliveData.Cutscene.Value = false
			]]
			
		end
	end)
	
	InstigatorSweepTrack:Play()
	--InstigatorSuccessTrack = character.Humanoid.Animator:LoadAnimation(InstigatorSuccess)
	
	InstigatorSuccessTrack:GetMarkerReachedSignal("Attack"):Connect(function(Reze)
		print("Marker Value: ", Reze)
		if Reze == "Stab" then
			print("STAB")
		elseif Reze == "Blast" then
			print("BLAST")
			
			local newProps = table.clone(properties)
			newProps.target = targetMain
			hbTypes.replicateToClient(character, newProps, true, 4)
			
			task.wait(.1)
			
			--if QuickTimeBool then --Attach the spear inside of the target and do the weaponactive stuff
			while not QuickTimeResolved do task.wait() end  -- wait for InvokeClient to finish
			if QuickTimeBool then
				character.AliveData.WeaponActive.Value = false
				
				--transChange(character, 1)
				ToolManager.Unequip(character, true, true)
				
				local bodyVelocity = Instance.new("BodyVelocity")
				bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
				bodyVelocity.Parent = targetMain.HumanoidRootPart
				
				local swordClone = SuperdiaSpear:Clone()
				swordClone.Parent = workspace.FX
				swordClone.CFrame = targetMain.HumanoidRootPart.CFrame * CFrame.Angles(math.rad(-90), math.rad(0), math.rad(0)) * CFrame.new(0, 1, 0)
				
				local weld = Instance.new("WeldConstraint")
				weld.Part0 = swordClone
				weld.Part1 = targetMain.HumanoidRootPart
				weld.Parent = swordClone
								
				local connection
				connection = swordClone.HB.Touched:Connect(function(part)
					if part.CollisionGroup == "Structure" then
						bodyVelocity:Destroy()
						connection:Disconnect()
						hbTypes.replicateToClient(targetMain, properties, true, 3) --Sending out sounds and stuff from the hit target
						GripCarryRagdollManager.setUpRagdollFalse(targetMain)
						print("SPEAR CONNECTED")
						swordClone.Anchored = true
						--task.wait(.75)
						--GripCarryRagdollManager.setUpRagdollTrue(targetMain)
						
						--task.wait()
						--targetMain.HumanoidRootPart.CFrame = CF
						--targetMain.HumanoidRootPart.Anchored = true
					end
				end)
				
				targetMain.HumanoidRootPart:FindFirstChild("SoulPiercer-TargetWeld"):Destroy()

				GripCarryRagdollManager.setUpRagdollTrue(targetMain)
				local lookVector = character.HumanoidRootPart.CFrame.LookVector

				targetMain.AliveData.WallBounce.Value = true

				local startTime = tick()
				local elapsed = 0

				--GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
				while elapsed < .75 do
					elapsed = tick() - startTime
					local t = elapsed / 4
					local speed = 125 * (1 - t) * (1 - t) + 5
					bodyVelocity.Velocity = Vector3.new(speed, speed, speed) * lookVector
					task.wait()
				end

				--GripCarryRagdollManager.SetCharacterCollisions(character, true)
				GripCarryRagdollManager.SetCharacterCollisions(targetMain, true);
				bodyVelocity:Destroy()

				task.wait(.75)
				targetMain.AliveData.WallBounce.Value = false
				task.wait(1)
				print("Sword Clone!!!!!!!!!!!!: ", swordClone)
				Debris:AddItem(swordClone, 1.25)
				--swordClone.Anchored = true
				--transChange(character, 0)
				ToolManager.Equip(character, true, false)
				character.AliveData.WeaponActive.Value = true				
				task.wait(1.25)
				GripCarryRagdollManager.setUpRagdollTrue(targetMain)
				task.wait(2)
				GripCarryRagdollManager.setUpRagdollFalse(targetMain)
				--task.wait(15)
				
				connection:Disconnect()
				--GripCarryRagdollManager.setUpRagdollFalse(targetMain)
				
				targetMain.AliveData.Cutscene.Value = false
				targetMain.HumanoidRootPart.Anchored = false
				
				CombatManager.UnlockPlayers(character, targetMain)
			else
				targetMain.HumanoidRootPart:FindFirstChild("SoulPiercer-TargetWeld"):Destroy()
				
				--hbTypes.replicateToClient(character, properties, false, 1)

				GripCarryRagdollManager.setUpRagdollTrue(targetMain)
				local lookVector = character.HumanoidRootPart.CFrame.LookVector

				local bodyVelocity = Instance.new("BodyVelocity")
				bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
				bodyVelocity.Parent = targetMain.HumanoidRootPart

				targetMain.AliveData.WallBounce.Value = true

				local startTime = tick()
				local elapsed = 0

				--GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
				while elapsed < .75 do
					elapsed = tick() - startTime
					local t = elapsed / 4
					local speed = 100 * (1 - t) * (1 - t) + 5
					bodyVelocity.Velocity = Vector3.new(speed, speed, speed) * lookVector
					task.wait()
				end

				--GripCarryRagdollManager.SetCharacterCollisions(character, true)
				GripCarryRagdollManager.SetCharacterCollisions(targetMain, true);
				bodyVelocity:Destroy()

				task.wait(.75)
				targetMain.AliveData.WallBounce.Value = false
				task.wait(1.25)
				GripCarryRagdollManager.setUpRagdollFalse(targetMain)

				targetMain.AliveData.Cutscene.Value = false
				
				CombatManager.UnlockPlayers(character, targetMain)
			end
		end
	end)
	
	--Do Cinematics to targets
	
	while not QuickTimeEnded do
		task.wait()
	end
end

return SoulPiercer