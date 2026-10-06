local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local ItemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local player = game.Players.LocalPlayer

local Assets = RS.Assets
local Default = Assets.Melee.Default
local cam = game.Workspace.Camera
local FOVChecker
local SFX = {
 
	--Damage = "rbxassetid://17593059931",
	-- TODO: Add Hit Roll Back mechanic (enemies play rolling emote on hit) for attacks like criticals.
	--       Note: Mechanic name will be changed from "Hit Roll Back" to something else later.
	Damage = {"rbxassetid://17593059509", "rbxassetid://17593059931"}, --"rbxassetid://118183518986696", "rbxassetid://96243233355428", "rbxassetid://133461431050424"
	Block = "rbxassetid://17593058964",
	BlockBreaker = "rbxassetid://18879924932",
	Parry = {"rbxassetid://114922946617140", "rbxassetid://84920422640653", "rbxassetid://88604549633544", "rbxassetid://136239739685294"},
	["Short Falchion CriticalCharge"] = "rbxassetid://118747881863691",
	["Short Falchion CriticalSwing"] = "rbxassetid://113298068984581",
	["Short Falchion CriticalDamage"] = "rbxassetid://133461431050424",
	["Falchion CriticalCharge"] = "rbxassetid://118747881863691",
	["Falchion CriticalSwing"] = "rbxassetid://113298068984581",
	["Falchion CriticalDamage"] = "rbxassetid://133461431050424",
	["Spear CriticalCharge"] = "rbxassetid://78940401788998",
	["Spear CriticalSwing"] = "rbxassetid://122291204199453",
	["Spear CriticalDamage"] = "rbxassetid://118183518986696",
	--["Parry"] = "rbxassetid://15817917163",
}

local VFX = {
	Sparks = Default.Sparks,
	Break = Default.Break,
	BloodSplat = Default.BloodSplat,
	Dazed = Default.Dazed,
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

local MeleeModule = {}

function MeleeModule.M1(Properties)
	if Properties.active then
		local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)
		if not weapon then return end
		for i, v in ipairs(weapon:GetChildren()) do
			if v:IsA("Trail") then
				v.Enabled = true
			end
		end
		if Properties.SFXSwing ~= nil then
			task.wait(.05)
			local Sound = SoundTemplate:Clone()
			Sound.SoundId = Properties.SFXSwing
			Sound.Volume = .4
			Sound.TimePosition = 0
			Sound.Parent = Properties.character.HumanoidRootPart
			playSFX(Sound)

			Debris:AddItem(Sound, 2)
		end
	else
		local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)

		if not weapon then return end

		for i, v in ipairs(weapon:GetChildren()) do
			if v:IsA("Trail") then
				v.Enabled = false
			end
		end
	end
end

function MeleeModule.Critical(Properties)
	if Properties.active then
		local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)
		if not weapon then return end
		for i, v in ipairs(weapon:GetChildren()) do
			if v:IsA("Trail") then
				v.Enabled = true
			end
		end

		local Copy = VFX.WarnOutline:Clone()
		Copy.Parent = Properties.character

		local tweenInfo = TweenInfo.new(
			0.9, -- Duration in seconds (adjust as needed)
			Enum.EasingStyle.Linear, -- Easing style
			Enum.EasingDirection.Out -- Easing direction
		)

		local goal = {
			FillTransparency = 1,
			OutlineTransparency = 1
		}

		TS:Create(Copy, tweenInfo, goal):Play()
		--task.wait(.25)
		Debris:AddItem(Copy, .6)

		
		--if Properties.SFXSwing ~= nil then
		--task.wait(.05)
		local Sound = SoundTemplate:Clone()
		Sound.SoundId = SFX[Properties.WeaponType.." CriticalCharge"]
		Sound.Volume = 1
		Sound.TimePosition = 0.15
		Sound.Parent = Properties.character.HumanoidRootPart
		playSFX(Sound)

		Debris:AddItem(Sound, 2)
		
		task.wait(.35)
		
		local Sound2 = SoundTemplate:Clone()
		Sound2.SoundId = SFX[Properties.WeaponType.." CriticalSwing"]
		Sound2.Volume = .6
		--Sound2.TimePosition = 0
		Sound2.Parent = Properties.character.HumanoidRootPart
		playSFX(Sound2)

		Debris:AddItem(Sound2, 2)
		--end
		
	else
		local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)

		if not weapon then return end

		for i, v in ipairs(weapon:GetChildren()) do
			if v:IsA("Trail") then
				v.Enabled = false
			end
		end
	end
end

function MeleeModule.Damage(Properties)
	--if Properties.SFXDamage ~= nil then
	if Properties.action == "Critical" then
		local Sound = SoundTemplate:Clone()
		Sound.SoundId = SFX[Properties.weaponType.." CriticalDamage"]
		Sound.Volume = 1
		Sound.TimePosition = 0.05

		Sound.Parent = Properties.target.HumanoidRootPart
		playSFX(Sound)

		Debris:AddItem(Sound, 1)
	else
		local Sound = SoundTemplate:Clone()
		Sound.SoundId = SFX.Damage[math.random(1,2)]
		Sound.TimePosition = .15

		Sound.Parent = Properties.target.HumanoidRootPart
		playSFX(Sound)

		Debris:AddItem(Sound, 1)
	end
	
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

function MeleeModule.Block(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.Block
	Sound.TimePosition = .2
	playSFX(Sound)

	Debris:AddItem(Sound, 1)
end

function MeleeModule.BlockBreaker(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.BlockBreaker
	playSFX(Sound)

	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	Debris:AddItem(Sound, 5)
end

function MeleeModule.ForceDazed(Properties)
	--local Sound = SoundTemplate:Clone()
	--Sound.Parent = Properties.target.HumanoidRootPart

	--Sound.SoundId = SFX.BlockBreaker
	--Sound:Play()

	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	--Debris:AddItem(Sound, 5)
end

function MeleeModule.Counter(Properties)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(5)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(7)
	Properties.instigator.Head.VFX.Zzz.Enabled = true
	task.wait(3)
	Properties.instigator.Head.VFX.Zzz.Enabled = false
end

function MeleeModule.Parry(Properties)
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

function MeleeModule.Dodged(Properties)

end

function MeleeModule.Trail(Properties)
	print("MeleeModule Trail: ", Properties)
	local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName, true)
	print("Weps ", weapon)
	for i, v in ipairs(weapon:GetDescendants()) do
		if v:IsA("Trail") then
			print("Trail Name: ", v.Name)
			v.Enabled = Properties.active
		end
	end
end

return MeleeModule
