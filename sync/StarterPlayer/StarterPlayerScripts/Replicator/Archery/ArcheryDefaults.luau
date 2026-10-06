local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local itemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local Default = RS.Assets.Archery.Default
local cam = game.Workspace.Camera
local FOVChecker

local SFX = {
	Damage = {"rbxassetid://129261193241256", "rbxassetid://113201578444282"},
	Block = "rbxassetid://80154181173931",
	BlockBreaker = "rbxassetid://18879924932",
	Parry = "rbxassetid://15817917163",
}

local VFX = {
	["Arrow"] = Default.Arrow,
	["ArrowStreak"] = Default.ArrowStreak,
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 5
SoundTemplate.RollOffMaxDistance = 300

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local ArcheryModule = {}

function ArcheryModule.M1(Properties)
	--local clone = VFX.ArrowStreak:Clone()
	--clone.CFrame = Properties.target.HumanoidRootPart.CFrame * CFrame.new(0,0,-1) * CFrame.Angles(0,math.rad(90),0)
	--clone.Streak:Emit(1)
	--Debris:AddItem(clone, .5)
	local startCFrame = Properties.character[Properties.itemName].Handle.CFrame * CFrame.Angles(math.rad(90), 0, 0)
	local arrowClone = VFX.Arrow:Clone()
	arrowClone.ArrowRod.CFrame = startCFrame
	arrowClone.Parent = workspace.FX

	local tweenInfo = TweenInfo.new(
		.1, -- Duration of flight
		Enum.EasingStyle.Linear,
		Enum.EasingDirection.Out,
		0,
		false
	)

	local endPosition = arrowClone.ArrowRod.Position + (Properties.character.HumanoidRootPart.CFrame.LookVector * itemIndex.Index[Properties.itemName].HBCasting.Range)

	local tween = TS:Create(arrowClone.ArrowRod, tweenInfo, {
		CFrame = CFrame.new(endPosition) * startCFrame.Rotation
	})
	--math.rad(0)

	tween:Play()

	tween.Completed:Connect(function()
		Debris:AddItem(arrowClone)

		task.wait(.1)
		for i, v : Part in ipairs(Properties.character[Properties.itemName].Handle.Arrow:GetChildren()) do
			v.Transparency = 0
		end
	end)

	for i, v : Part in ipairs(Properties.character[Properties.itemName].Handle.Arrow:GetChildren()) do
		v.Transparency = 1
	end
end

function ArcheryModule.Damage(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.Damage[math.random(1,2)]
	Sound.TimePosition = .125
	playSFX(Sound)

	--Properties.target.HumanoidRootPart.MidpointVFX.BloodDrops1:Emit(math.random(5, 15))
	--Properties.target.HumanoidRootPart.MidpointVFX.BloodDrops2:Emit(math.random(5, 15))
	--Properties.target.HumanoidRootPart.MidpointVFX.BloodDrops3:Emit(math.random(5, 15))
	Properties.target.UpperTorso.MidpointVFX.BloodDrops1:Emit(math.random(5, 15))
	Properties.target.UpperTorso.MidpointVFX.BloodDrops2:Emit(math.random(5, 15))
	Properties.target.UpperTorso.MidpointVFX.BloodDrops3:Emit(math.random(5, 15))

	if math.random(1,10) > 9 then
		Properties.target.UpperTorso.MidpointVFX.BloodSpread:Emit(1)
	end

	Debris:AddItem(Sound, 1)
end

function ArcheryModule.Block(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.Block
	Sound.TimePosition = .15
	playSFX(Sound)

	Debris:AddItem(Sound, 1)
end

function ArcheryModule.BlockBreaker(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.BlockBreaker
	playSFX(Sound)

	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(5)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(7)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	Debris:AddItem(Sound, 5)
end

function ArcheryModule.Parry(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.Parry
	Sound.TimePosition = 1
	Sound.RollOffMaxDistance = 100
	playSFX(Sound)

	Properties.target.UpperTorso.ParryVFX.Parry:Emit(15)
	Properties.target.UpperTorso.ParryVFX.PointLight.Enabled = true
	task.spawn(function()
		task.wait(.1)
		Properties.target.UpperTorso.ParryVFX.PointLight.Enabled = false
	end)

	Debris:AddItem(Sound, 1)
end

return ArcheryModule
