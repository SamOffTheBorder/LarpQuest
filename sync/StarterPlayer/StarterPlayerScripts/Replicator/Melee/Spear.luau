local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local SpearAssets = RS.Assets.Melee.Spear
local Assets = RS.Assets

local player = game.Players.LocalPlayer

local SFX = {
	ThrustBarrage = "rbxassetid://99402606570008",
	Leap = "rbxassetid://83935395355069",
	GroundBreak = "rbxassetid://76420326169026",
	Falling = "rbxassetid://75180072857257",
}

local VFX = {
	ThrustBarrage = SpearAssets.ThrustBarrageSparks,
	BlastAway = Assets.General.BlastAway,
	WarnOutline = Assets.General.WarnOutline,
	
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .8
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 75

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local SpearModule = {}

function SpearModule.ThrustBarrage(Properties)
	if Properties.active then
		local clone = VFX.ThrustBarrage:Clone()
		clone.Name = "ThrustBarrageVFX"
		clone.Parent = Properties.character.HumanoidRootPart
		clone.Enabled = true

		local Sound = SoundTemplate:Clone()
		Sound.Name = "ThrustBarrageSFX"
		Sound.Parent = Properties.character.HumanoidRootPart
		Sound.SoundId = SFX.ThrustBarrage
		playSFX(Sound)
		task.wait(4)
		clone:Destroy()
		Sound:Destroy()
	else
		if Properties.character.HumanoidRootPart:FindFirstChild("ThrustBarrageVFX") then
			Properties.character.HumanoidRootPart:FindFirstChild("ThrustBarrageVFX"):Destroy()
		end
		if Properties.character.HumanoidRootPart:FindFirstChild("ThrustBarrageSFX") then
			Properties.character.HumanoidRootPart:FindFirstChild("ThrustBarrageSFX"):Destroy()
		end
	end
end
--[[
local craterProperties = {
	Rotation = 0,
	Radius = 8,
	Result = {
		Position = Properties.character.HumanoidRootPart.Position,
		Normal = Vector3.new(0, 1, 0)
	}
}
]]
function SpearModule.SkeweringImpact(Properties)
	if Properties.active then --Jump/Skewer
		local Sound = SoundTemplate:Clone()
		Sound.Parent = Properties.character.HumanoidRootPart

		Sound.SoundId = SFX.Leap
		playSFX(Sound)

		Properties.character.UpperTorso.Bottom:FindFirstChild("Dust"):Emit(100)
		--local PVDust = Properties.character.UpperTorso.Bottom:FindFirstChild("PVDust")

		--local BlastAway = VFX.BlastAway:Clone()
		--BlastAway.Anchored = true
		--BlastAway.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -2) * CFrame.Angles(math.random(90), 0, 0)
		--BlastAway.Parent = workspace.FX

		Debris:AddItem(Sound, 2)
		if Properties.character == player.Character then
			GeneralFunctions.FOVChanger(250, 2.5)
		end
	else--Impact
		if Properties.status == 1 then --Hit Ground
			--local newProps = craterProperties
			--craterProperties.Position = Properties.character.HumanoidRootPart.Position
			--GeneralFunctions.Crater(newProps)
			--if Properties.character.HumanoidRootPart:FindFirstChild(Properties.character.Name .. "FallingSFX") then
			--	print("YASSSSSSSS")
			--end

			if Properties.character.HumanoidRootPart:FindFirstChild(Properties.character.Name .. "FallingSFX") then
				Properties.character.HumanoidRootPart:FindFirstChild(Properties.character.Name .. "FallingSFX"):Destroy()
			end
			--Debris:AddItem(sound1)

			local sound = SoundTemplate:Clone()
			sound.SoundId = SFX.GroundBreak
			sound.Parent = Properties.character.HumanoidRootPart
			playSFX(sound)

			GeneralFunctions.CameraShake(Properties.character.HumanoidRootPart.Position, 4, .25)

			if Properties.character == player.Character then
				GeneralFunctions.FOVChanger(20, 2.5)
			end

			Properties.character.UpperTorso.Bottom:FindFirstChild("Dust"):Emit(40)

			GeneralFunctions.UniversalCrater({
				Round = false,
				--Delayed = true,
				Rotation = 30,
				Radius = 10,
				Tilt = 5,
				EruptionForce = 8,
				ForwardForce = 1,
				RockCount = 20,
				MaxHeight = 3,
				MinHeight = 1,
				character = Properties.character,
			})

			GeneralFunctions.UniversalCrater({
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
				Position = Properties.character.HumanoidRootPart.Position,
				XSize = 12,
				ZSize = 12,
				RockCount = 30,
				MaxHeight = .05,
				MinHeight = 0,
				EruptionForce = .25,
				ForwardForce = 2,
				Character = Properties.character
			})

			--GeneralFunctions.Crater({Rotation = 0,
			--	Radius = 8,
			--	Result = {
			--		Position = Properties.character.HumanoidRootPart.Position,
			--		Normal = Vector3.new(0, 1, 0)
			--	}})

		elseif Properties.status == 0 then --Falling
			--if Properties.status == 0 then
			local sound = SoundTemplate:Clone()
			sound.Volume = .5
			sound.Name = Properties.character.Name .. "FallingSFX"
			sound.SoundId = SFX.Falling
			sound.Parent = Properties.character.HumanoidRootPart
			playSFX(sound)
			--Debris:AddItem(sound, .5)
			if Properties.character == player.Character then
				GeneralFunctions.FOVChanger(70, 2.5)
			end
			--elseif Properties.status == 1 then
			--	local sound = Properties.character.HumanoidRootPart:FindFirstChild(Properties.character.Name .. "FallingSFX")
			--	Debris:AddItem(sound)
			--end
		end
	end
end

return SpearModule