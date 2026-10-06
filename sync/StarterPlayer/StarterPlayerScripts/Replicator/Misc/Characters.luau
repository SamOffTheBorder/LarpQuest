local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)

local player = game.Players.LocalPlayer

local SFX = {
	ErisModeSwing = "rbxassetid://100803287609068",
	Wind_Dust = "rbxassetid://92513148486267",
	SwordClank = "rbxassetid://103533346299956"
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 1
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 250

local CharactersModule = {}

function CharactersModule.MadDogMode(Properties)
	if Properties.active then
		if Properties.status == 0 then
			if Properties.character == player.Character then
				GeneralFunctions.simpleCutscene({
					cutsceneName = "Mad Dog Awakening",
					focusPoint = Properties.character.HumanoidRootPart,
				})
			end
				
			local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)
			if weapon then
				for i, v in ipairs(weapon:GetChildren()) do
					if v:IsA("Trail") then
						v.Enabled = true
					end
				end
			end
		elseif Properties.status == 0.5 then
			local Sound1 = SoundTemplate:Clone()
			Sound1.SoundId = SFX.SwordClank
			Sound1.PlaybackSpeed = 1.75
			Sound1.TimePosition = .15
			Sound1.Volume = 3
			Sound1.Parent = Properties.character.HumanoidRootPart
			Sound1:Play()

			Debris:AddItem(Sound1, 8)
		elseif Properties.status == 1.5 then --Swing
			local Sound1 = SoundTemplate:Clone()
			Sound1.SoundId = SFX.ErisModeSwing
			Sound1.PlaybackSpeed = 1.25
			Sound1.TimePosition = .1
			Sound1.Volume = 3
			Sound1.Parent = Properties.character.HumanoidRootPart
			Sound1:Play()

			Debris:AddItem(Sound1, 8)
						
		elseif Properties.status == 1.75 then --Dust
			local Sound1 = SoundTemplate:Clone()
			Sound1.SoundId = SFX.Wind_Dust
			Sound1.PlaybackSpeed = 1
			Sound1.Volume = 1
			Sound1.Parent = Properties.character.HumanoidRootPart
			Sound1:Play()
		elseif Properties.status == 1 then
			
			GeneralFunctions.CameraShake(Properties.character.HumanoidRootPart.Position, .5, 5)

			GeneralFunctions.UniversalCrater({
				Round = false,
				--Delayed = true,
				Rotation = 30,
				Radius = 10,
				Tilt = 5,
				EruptionForce = 8,
				ForwardForce = 0,
				RockCount = 20,
				MaxHeight = 5,
				MinHeight = 2,
				character = Properties.character,
			})

			GeneralFunctions.eruptingRocks({
				Position = Properties.character.HumanoidRootPart.Position,
				XSize = 12,
				ZSize = 12,
				RockCount = 50,
				MaxHeight = .05,
				MinHeight = 0,
				EruptionForce = .25,
				ForwardForce = 2,
				Character = Properties.character
			})


		elseif Properties.character == player.Character and Properties.status == 2 then
			print("MadDogMode Status: 2")
			local colorCorrection = Instance.new("ColorCorrectionEffect")
			colorCorrection.Name = "MonsterModeCC"
			colorCorrection.Parent = Lighting -- Parented to character as requested

			local ccTweenInfo = TweenInfo.new(.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
			TS:Create(colorCorrection, ccTweenInfo, {Brightness = -2}):Play()

			task.wait(8)
			if colorCorrection then
				colorCorrection.Enabled = false
				Debris:AddItem(colorCorrection)
			end
		end
		
		--[[
		if Properties.status == 0 then
			GeneralFunctions.CameraShake(Properties.character.HumanoidRootPart.Position, .5, 5)
			
			GeneralFunctions.UniversalCrater({
				Round = false,
				--Delayed = true,
				Rotation = 30,
				Radius = 10,
				Tilt = 5,
				EruptionForce = 8,
				ForwardForce = 0,
				RockCount = 20,
				MaxHeight = 5,
				MinHeight = 2,
				character = Properties.character,
			})
			
			GeneralFunctions.eruptingRocks({
				Position = Properties.character.HumanoidRootPart.Position,
				XSize = 12,
				ZSize = 12,
				RockCount = 50,
				MaxHeight = .05,
				MinHeight = 0,
				EruptionForce = .25,
				ForwardForce = 2,
				Character = Properties.character
			})
			
			
		elseif Properties.character == player.Character and Properties.status == 1 then
			local colorCorrection = Instance.new("ColorCorrectionEffect")
			colorCorrection.Name = "MonsterModeCC"
			colorCorrection.Parent = Lighting -- Parented to character as requested
			
			local ccTweenInfo = TweenInfo.new(.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
			TS:Create(colorCorrection, ccTweenInfo, {Brightness = -2}):Play()
			
			task.wait(8)
			if colorCorrection then
				colorCorrection.Enabled = false
				Debris:AddItem(colorCorrection)
			end
		end
		]]
		
	elseif Properties.character == player.Character and not Properties.active then		
		local colorCorrection = Lighting:FindFirstChild("MonsterModeCC")
		if not colorCorrection then return end
		colorCorrection.Enabled = false
		Debris:AddItem(colorCorrection)
	end
end

function CharactersModule.SuperdWarriorMode(Properties)
	print("Superd Warrior Mode Properties: ", Properties)
	if Properties.active == true then
		GeneralFunctions.simpleCutscene(Properties)
	else
		if Properties.status == 0 then
			
			local rayStart = Properties.Position + Vector3.new(0, 2, 0)
			local rayDist = Vector3.new(0, -15, 0)

			local Params = RaycastParams.new()
			Params.FilterType = Enum.RaycastFilterType.Exclude
			Params.FilterDescendantsInstances = {Properties.character, workspace.FX}

			local Result = workspace:Raycast(rayStart, rayDist, Params)
			
			GeneralFunctions.CameraShake(Result.Position, 4, 1)

			GeneralFunctions.UniversalCrater({
				Result = Result,
				Round = false,
				Rotation = 0,
				Radius = 8,
				EruptionForce = 5,
				ForwardForce = 1,
				RockCount = 15,
				MaxHeight = 5,
				MinHeight = 2,
				character = Properties.character,
			})

			GeneralFunctions.eruptingRocks({
				Position = Properties.Position,
				XSize = 20,
				ZSize = 20,
				RockCount = 40,
				MaxHeight = 40,
				MinHeight = 5,
				EruptionForce = 20,
				ForwardForce = 5,
				Character = Properties.character
			})
		elseif Properties.status == 1 then
			
		end
	end
	
end

function CharactersModule.QuagmireMode(Properties)
	if Properties.active == true then
		if Properties.status == 1 then
			GeneralFunctions.simpleCutscene({
				cutsceneName = "Quagmire Awakening",
				focusPoint = Properties.character.HumanoidRootPart,
			})
		elseif Properties.status == 0 then
			local rayStart = Properties.Position + Vector3.new(0, 2, 0)
			local rayDist = Vector3.new(0, -15, 0)
			
			local Params = RaycastParams.new()
			Params.FilterType = Enum.RaycastFilterType.Exclude
			Params.FilterDescendantsInstances = {Properties.character, workspace.FX}
			
			local Result = workspace:Raycast(rayStart, rayDist, Params)
			
			GeneralFunctions.CameraShake(Result.Position, 4, 1)
			
			GeneralFunctions.UniversalCrater({
				Result = Result,
				Rotation = 0,
				Radius = 8,
				EruptionForce = 5,
				ForwardForce = 1,
				RockCount = 15,
				MaxHeight = 5,
				MinHeight = 2,
				character = Properties.character,
			})
						
			GeneralFunctions.eruptingRocks({
				Position = Properties.Position,
				XSize = 20,
				ZSize = 20,
				RockCount = 40,
				MaxHeight = 40,
				MinHeight = 5,
				EruptionForce = 20,
				ForwardForce = 5,
				Character = Properties.character
			})

		end
	else
		
	end
end

function CharactersModule.FallenNobelMode(Properties)
	if Properties.status == 1 then
		print("FallenNobel Local Mode Pop Reached")
		GeneralFunctions.simpleCutscene({
			cutsceneName = "Fallen Nobel Awakening",
			focusPoint = Properties.character.HumanoidRootPart,
		})
	end
end

return CharactersModule
