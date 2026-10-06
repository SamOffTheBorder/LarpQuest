local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local RunService = game:GetService("RunService")
local Debris = game:GetService("Debris")

local DodgeAnimation = script.Instigator1
local Dodge2Animation = script.Instigator2

local properties = {
	action = "EyeOfForesight",
	category = "Dodge",
	ModuleName = "DemonEye", 
	FunctionName = "EyeOfForesight",
	blockBreaker = false,
	parriable = false,
	nullParry = false,
	damage = 0
}

local SFX = {
	Dodge = "rbxassetid://92399723001907",
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .5
SoundTemplate.RollOffMaxDistance = 100

local EyeOfForesight = {}

function EyeOfForesight.Activate(character, data)
	task.spawn(function()
		CombatManager.activeDodgers[character] = true
		
		local tracks = {
			character.Humanoid.Animator:LoadAnimation(DodgeAnimation),
			character.Humanoid.Animator:LoadAnimation(Dodge2Animation)
		}
		
		local sound = SoundTemplate:Clone()
		sound.Parent = character.HumanoidRootPart
		sound.SoundId = SFX.Dodge
		
		--local DodgeAnimationTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(DodgeAnimation)
		--local DodgeAnimationTrack2 : AnimationTrack = character.Humanoid.Animator:LoadAnimation(DodgeAnimation)
		
		local DodgeObject : IntValue = character.AliveData.Dodge
		DodgeObject.Value = 6
		
		local lastNum =  0
		
		local flag : boolean = false
		local connection
		connection = DodgeObject.Changed:Connect(function(value)
			character.AliveData.M1.Value = true
			if DodgeObject.Value <= 0 then
				CombatManager.activeDodgers[character] = nil
				flag = true
				Debris:AddItem(sound, 1)
			else
				sound:Play()
				Debris:AddItem(sound, 3)
				
				local num = math.random(1,6)
				if lastNum > 3 then
					num -= 1
				else
					num += 1
				end
				if num > 3 then
					tracks[1]:Play()
				else
					tracks[2]:Play()
				end
				lastNum = num
			end
			task.wait(.25)
			character.AliveData.M1.Value = false
		end)
		
		hbTypes.replicateToAllClients(character, properties, true)
		
		local startTime = tick()
		local elapsed = 0
		
		while elapsed < 10 and flag == false do
			elapsed = tick() - startTime
			task.wait()
		end
		
		DodgeObject.Value = 0
		hbTypes.replicateToAllClients(character, properties, false)

		-- tracks[1]/tracks[2] were never stopped anywhere — Play() gets called
		-- repeatedly on DodgeObject.Changed but nothing ever calls Stop(), so
		-- whichever dodge/afterimage track last played kept blending into the
		-- character's pose indefinitely after the ability ended, reported as
		-- the player's right arm getting stuck and throwing off the camera
		-- (the animation includes an arm-raised dodge pose with no exit).
		tracks[1]:Stop()
		tracks[2]:Stop()
	end)
	
	return
end

return EyeOfForesight
