local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local ItemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local player = game.Players.LocalPlayer


local SFX = {
	--Damage = "rbxassetid://17593059931",
	Damage = {"rbxassetid://105853474964636", "rbxassetid://140122084127377", "rbxassetid://96495231498817"}, --"rbxassetid://118183518986696", "rbxassetid://96243233355428", "rbxassetid://133461431050424"
	Block = "rbxassetid://17593058964",
	BlockBreaker = "rbxassetid://18879924932",
	Parry = {"rbxassetid://114922946617140", "rbxassetid://84920422640653", "rbxassetid://88604549633544", "rbxassetid://136239739685294"},
	WindupPunch = "rbxassetid://127347923264415",
	GroundThud = "rbxassetid://111039269897675",
	--["Parry"] = "rbxassetid://15817917163",
}

local Default = RS.Assets.Melee.Default

local VFX = {
	["Sparks"] = Default.Sparks,
	["Break"] = Default.Break,
	["BloodSplat"] = Default.BloodSplat,
	["Dazed"] = Default.Dazed,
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


local FistModule = {}

function FistModule.BeatDown(Properties)
	if Properties.status == 0 then --Inital Punch
		local sound = SoundTemplate:Clone()
		sound.SoundId = SFX.WindupPunch
		sound.Parent = Properties.character
		playSFX(sound)

		task.wait(.25)

		sound:Stop()

		Debris:AddItem(sound, 3)
	elseif Properties.status == 1.5 then
		local sound = SoundTemplate:Clone()
		sound.SoundId = SFX.WindupPunch
		sound.Parent = Properties.character
		sound.TimePosition = .2
		playSFX(sound)

		Debris:AddItem(sound, 3)
	elseif Properties.status == 1 then --Target Hits ground		
		local sound = SoundTemplate:Clone()
		sound.SoundId = SFX.GroundThud
		sound.Parent = Properties.target
		sound.Volume = 1
		sound.RollOffMaxDistance = 150
		playSFX(sound)

		Debris:AddItem(sound, 3)

	elseif Properties.status == 2 then

	end
end

function FistModule.Damage(Properties)
	--if Properties.SFXDamage ~= nil then
	local Sound = SoundTemplate:Clone()
	Sound.SoundId = SFX.Damage[math.random(1,2)]
	Sound.TimePosition = 0

	Sound.Parent = Properties.target.HumanoidRootPart
	playSFX(Sound)

	Debris:AddItem(Sound, 1)
	--end

	--Properties.target.HumanoidRootPart.MidpointVFX.BloodDrops1:Emit(math.random(5, 15))
	--Properties.target.HumanoidRootPart.MidpointVFX.BloodDrops2:Emit(math.random(5, 15))
	--Properties.target.HumanoidRootPart.MidpointVFX.BloodDrops3:Emit(math.random(5, 15))
	Properties.target.UpperTorso.MidpointVFX.BloodDrops1:Emit(math.random(5, 15))
	Properties.target.UpperTorso.MidpointVFX.BloodDrops2:Emit(math.random(5, 15))
	Properties.target.UpperTorso.MidpointVFX.BloodDrops3:Emit(math.random(5, 15))

	if math.random(1,10) > 8 then
		Properties.target.UpperTorso.MidpointVFX.BloodSpread:Emit(1)
	end

end

function FistModule.Block(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.Block
	Sound.TimePosition = .2
	playSFX(Sound)

	Debris:AddItem(Sound, 1)
end

function FistModule.BlockBreaker(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.BlockBreaker
	playSFX(Sound)

	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	Debris:AddItem(Sound, 5)
end

function FistModule.ForceDazed(Properties)
	--local Sound = SoundTemplate:Clone()
	--Sound.Parent = Properties.target.HumanoidRootPart

	--Sound.SoundId = SFX.BlockBreaker
	--Sound:Play()

	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	--Debris:AddItem(Sound, 5)
end

function FistModule.Counter(Properties)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(5)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(7)
	Properties.instigator.Head.VFX.Zzz.Enabled = true
	task.wait(3)
	Properties.instigator.Head.VFX.Zzz.Enabled = false
end

function FistModule.Parry(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	--Sound.SoundId = SFX.Parry
	--local randomID = SFX.Parry[math.random(1, #SFX.Parry)]
	Sound.SoundId = SFX.Parry[math.random(1, #SFX.Parry)]
	Sound.Volume = 2
	Sound.PlaybackSpeed = 1.5
	Sound.TimePosition = 0
	Sound.RollOffMaxDistance = 100
	playSFX(Sound)

	Properties.target.UpperTorso.ParryVFX.Parry:Emit(15)
	Properties.target.UpperTorso.ParryVFX.PointLight.Enabled = true

	task.spawn(function()
		task.wait(.1)
		Properties.target.UpperTorso.ParryVFX.PointLight.Enabled = false
	end)

	--if Properties.character == player.Character then
	--	local ParryHighlight = player.Character.ParryHighlight
	--	ParryHighlight.
	--end

	Debris:AddItem(Sound, 1)
end


return FistModule
