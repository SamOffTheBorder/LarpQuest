local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local Items = RS.Items
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local SFX = {
	KnifeThrustPullOut = "rbxassetid://96436597087933",
	KnifeThrustStab = "rbxassetid://96946191463453",
}

local VFX = {
	Knife = Items["Huntress Dagger"],
	--Tool = Items.Tool,
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 2
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 100

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local DaggerModule = {}

local function transChange(character, item : string, value)
	character:FindFirstChild(item).Handle.Transparency = value
	for i, v in ipairs(character:FindFirstChild(item).Handle:getChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = value
		end
	end
	for i, v in ipairs(character:FindFirstChild(item).Handle.Arrow:getChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = value
		end
	end
end

function DaggerModule.KnifeThrust(Properties)
	if Properties.status == 1 then
		local Sound = SoundTemplate:Clone()
		Sound.Name = "KnifeThrustPullOutSFX"
		Sound.Parent = Properties.character.HumanoidRootPart
		Sound.SoundId = SFX.KnifeThrustPullOut
		Sound.TimePosition = .05
		playSFX(Sound)
		Debris:AddItem(Sound, 1)

		transChange(Properties.character, "Huntress Bow", 1)
		local KnifeClone = VFX.Knife:Clone()
		KnifeClone.Name = "KnifeThrustVFX"
		KnifeClone.WeaponTrail.Enabled = true

		--local toolClone = VFX.Tool:Clone()
		--toolClone.Name = "KnifeThrustVFX"

		--KnifeClone.Parent = toolClone
		--toolClone.Parent = Properties.character
		KnifeClone.Parent = Properties.character.RightHand
		KnifeClone.CFrame = Properties.character.RightHand.CFrame

		local weld = Instance.new("WeldConstraint")
		weld.Part0 = Properties.character.RightHand
		weld.Part1 = KnifeClone
		weld.Name = "KnifeThrustWeld"
		weld.Parent = KnifeClone
	elseif Properties.status == 2 then
		transChange(Properties.character, "Huntress Bow", 0)
		Properties.character.RightHand:FindFirstChild("KnifeThrustVFX"):Destroy()
	else
		local Sound = SoundTemplate:Clone()
		Sound.Name = "KnifeThrustStabSFX"
		Sound.Parent = Properties.character.HumanoidRootPart
		Sound.SoundId = SFX.KnifeThrustStab
		Sound.TimePosition = .05
		playSFX(Sound)
		Debris:AddItem(Sound, 1)
	end
end

return DaggerModule
