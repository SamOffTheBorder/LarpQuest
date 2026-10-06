local RS = game:GetService("ReplicatedStorage")
local SSS = game:GetService("ServerScriptService")
local SS = game:GetService("ServerStorage")
local Debris = game:GetService("Debris")
local TS = game:GetService("TweenService")
local Players = game:GetService("Players")

local Items = RS.Items
local Accessories = RS.Accessories

local ReplicatorClient = RS.Events.ReplicatorClient
local CharacterHandlerEvent = RS.Events.CharacterHandler
local CharacterHandlerEventBindable = RS.Events.CharacterHandlerBindable
local ToolHandlerClient : RemoteEvent = RS.Events.ToolHandlerClient
local PlayerRespawnEvent = RS.Events.PlayerRespawn
--local FinishedLoadingEvent = RS.Events.FinishedLoading

local PlayerDefaults = require(SSS.PlayerData.PlayerJoin.Defaults)
local GripCarryRagdollManager = require(SS.Modules.GripCarryRagdollManager)
local ToolManager = require(SSS.PlayerData.ToolManager)
local CombatManager = require(SSS.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local StatusEffectManager = require(game.ServerScriptService.Combat.StatusEffectManager)

local SFX = {
	FireSizzle = "rbxassetid://96090319047289",
	FireballImpact = "rbxassetid://124595173863652",
	FireBurnDamage = "rbxassetid://85745218315159",

	StillWater = "rbxassetid://106310601064899",
	Wind = "rbxassetid://118081125018471",

	WallCrash = "rbxassetid://96522648016298",
	EarthLanceEnd = "rbxassetid://106013129950151",
	EarthRumble = "rbxassetid://106013129950151",
	GroundBreak = "rbxassetid://76420326169026",
	MadDogMode = "rbxassetid://136804796174010",

	WindyMountain = "rbxassetid://118081125018471",

	LSOLTeleport = "rbxassetid://82668611103030",
	Leap = "rbxassetid://83935395355069",
	TeleportWhoosh = "rbxassetid://114001514277369",

	Grip = "rbxassetid://137923763188117",
	Stab1 = "rbxassetid://133461431050424",
	BodyPullOut = "rbxassetid://81983071632873",
	BloodDrip1 = "rbxassetid://138307400954643",
	BloodDrip2 = "rbxassetid://105680643049619",
}
local VFX = {
	RedGem = Accessories["Red Gem"],
	RedMonsterAura = RS.Assets.Mode.RedMonsterAura,
	RedMonsterDust = RS.Assets.Mode.RedMonsterDust,
	ImpactFrameWhite = RS.Assets.General.ImpactFrameWhite,

	QuagmireAura = RS.Assets.Mode.QuagmireAura,
	Fireball = RS.Assets.Magic.Fire.Fireball,
	FireballImpact = RS.Assets.Magic.Fire.FireballImpact,
	BlastExplosion1 = RS.Assets.Magic.Fire["Blast-Explosion-01"],

	SuperdSpearCrashDust = RS.Assets.Mode.SuperdWarriorDust,
	SuperdSpear = RS.Items["Superdia Spear"],
	MirageDanceImpale = RS.Assets.Melee.Techniques.MirrageDanceImpale,
	SuperdWind = RS.Assets.Mode.SpearWindToss,
	BlastAway = RS.Assets.General.BlastAway,

	BloodDrops = RS.Assets.Melee.Basic.BloodDrops,
}

local pinpoint = Instance.new("Part")
pinpoint.Anchored = true
pinpoint.CanCollide = false
pinpoint.CanTouch = false
pinpoint.Transparency = 1
pinpoint.Size = Vector3.new(1,1,1)

local SoundTemplate = Instance.new("Sound")
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.Volume = .75
SoundTemplate.RollOffMaxDistance = 1000

local Animations = {
	SuperdWarriorModeStart = "rbxassetid://72525334585918",
	SuperdWarriorModeTargetHitOne = "rbxassetid://102156595679494",
	SuperdWarriorModeUserPt2 = "rbxassetid://119118563360091",
	SuperdWarriorModeTargetPt2 = "rbxassetid://112052448010130",
	QuagmireModeStart = "rbxassetid://119999147930896",
	QuagmireModeEnd = "rbxassetid://106419743717571",
	MadDogModeStart = "rbxassetid://116420953466139",
	MadDogModeEnd = "rbxassetid://70552853384171",
	FallenNobelMode = "rbxassetid://115796034748036",
}

local characterAssets = {}

local animationInstance = Instance.new("Animation")

local CharacterManager = {}

local function switchCharacterCheck(player)
	if not PlayerDefaults.activeDefaults.ActiveCombat[player.Character] then

	else -- Cant Switch
		--Send error message
	end
end

function CharacterManager.NewCharacter(player : Player)

end

function CharacterManager.MadDog(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Beat Down"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Backstep Stab"
	--player.PlayerData.Techniques.TechniqueSlot2.Value = "Backstep Slice"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "Longsword of Silence"
	-- Base characters never populate slots 4/5 themselves (only *Mode does) —
	-- without resetting them here, switching from a character whose Mode was
	-- active (e.g. LoneArcher's Storm Volley in slot 4) straight into this one
	-- leaves the stale technique name showing in TechniquesUIFrame.
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Single Edge Falchion", "RightHand")

	local DeadEndHeadBand = Accessories["DeadEnd Headband"]:Clone()
	DeadEndHeadBand.Parent = player.Character.Head
	DeadEndHeadBand.Motor6D.Part0 = DeadEndHeadBand
	DeadEndHeadBand.Motor6D.Part1 = player.Character.Head
	DeadEndHeadBand.Motor6D.C1 = CFrame.new(0, .25, -.25) * CFrame.Angles(math.rad(80), math.rad(180), math.rad(180))

end

local RedMonsterModeproperties = {
	action = "M1",
	category = "MeleeDefaults",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	forceDaze = false,
	damage = 15
}

function CharacterManager.MadDogMode(player : Player)

	local sound8 = SoundTemplate:Clone()
	sound8.SoundId = SFX.WindyMountain
	sound8.PlaybackSpeed = 2
	sound8.Parent = player.Character.HumanoidRootPart
	sound8.Volume = 2.5
	sound8:Play()

	Debris:AddItem(sound8, 6)

	player.PlayerData.Techniques.TechniqueSlot3.Value = "Longsword of Light"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "Light Reversal"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "Sword Kings Tempest"

	player.Character.AliveData.IFrame.Value = true
	player.Character.AliveData.Cutscene.Value = true
	player.Character.HumanoidRootPart.Anchored = true

	local AnimClone1 = animationInstance:Clone()
	AnimClone1.AnimationId = Animations.MadDogModeStart
	local AnimTrack1 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(AnimClone1)

	local AnimClone2 = animationInstance:Clone()
	AnimClone2.AnimationId = Animations.MadDogModeEnd
	local AnimTrack2 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(AnimClone2)

	AnimTrack1:GetMarkerReachedSignal("Effects"):Connect(function(value)
		if value == "Clank" then
			hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", active = true, status = 0.5})
		elseif value == "Swing" then
			--Swing
			hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", active = true, status = 1.5})
		elseif value == "Dust" then
			hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", active = true, status = 1.75})
			local weld = Instance.new("Weld")
			local RedMonsterDust = VFX.RedMonsterDust:Clone()
			RedMonsterDust.Parent = player.Character.HumanoidRootPart

			weld.Part0 = RedMonsterDust
			weld.Part1 = player.Character.HumanoidRootPart
			weld.Parent = RedMonsterDust

			RedMonsterDust.Body.Dust:Emit(200)
			RedMonsterDust.Front.Dust1:Emit(500)
			RedMonsterDust.Front.Dust2:Emit(500)
			RedMonsterDust.Front.Dust3:Emit(500)

			-- 1. Tween Brightness to -2

			local sound1 = SoundTemplate:Clone()
			sound1.SoundId = SFX.MadDogMode
			sound1.Parent = player.Character.HumanoidRootPart
			sound1.Volume = .5
			sound1:Play()
			Debris:AddItem(sound1, 13)

			local sound2 = SoundTemplate:Clone()
			sound2.SoundId = SFX.GroundBreak
			sound2.Parent = player.Character.HumanoidRootPart
			sound2:Play()
			Debris:AddItem(sound2, 4)

			local sound3 = SoundTemplate:Clone()
			sound3.SoundId = SFX.EarthRumble
			sound3.Parent = player.Character.HumanoidRootPart
			sound3:Play()
			Debris:AddItem(sound3, 4)

			--ReplicatorClient:FireClient(player, "Characters", "RedMonsterMode", {character = player.Character, active = true, status = 0})
			hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", active = true, status = 1})

			local hbdata = hbTypes.magnitudeCheck(player.Character, {angle = 30, range = 21.5}, "AOE")

			local hitReports = CombatManager.handleMeleeTaggedAOE(player.Character, hbdata, RedMonsterModeproperties)

			for i, v in ipairs(hbdata) do
				-- Pro-Tip: Check the hitReports so you don't fling someone who successfully parried or iframed!
				local state = hitReports[i] 
				if state ~= "Parry" and state ~= "Dodged" and state ~= "Counter" and state ~= "Block" then

					-- The updated Fling Call
					CombatManager.CharacterFling(v, {
						KnockbackDirection = player.Character.HumanoidRootPart.CFrame.LookVector, 
						StartSpeed = 100, 
						Duration = 1,
						KnockbackPath = "Quad", -- Adding a curve makes it look much more natural than linear speed
						Ragdoll = true          -- Might as well let the manager handle the ragdolling for you!
					}, 3) -- Giving it a Priority of 2 (or whatever fits your tier list)

				end
			end

			Debris:AddItem(RedMonsterDust, 4)
		end
	end)

	AnimTrack1:Play()

	--ReplicatorClient:FireClient(player, "Characters", "RedMonsterMode", {character = player.Character, active = true, status = 0, WeaponModelName = ToolManager.GetWeapon(player.Character, 1).Name})
	--Sword trail
	hbTypes.replicateToAllClients(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", WeaponModelName = ToolManager.GetWeapon(player.Character, 1).Name}, true, 0) 

	task.wait(.5)

	-- === OLD ===

	player.PlayerData.Techniques.TechniqueSlot3.Value = "Longsword of Light"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "Light Reversal"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "Sword Kings Tempest"

	player.Character.AliveData.IFrame.Value = true
	player.Character.AliveData.Cutscene.Value = true

	--local colorCorrection = Instance.new("ColorCorrectionEffect")
	--colorCorrection.Name = "MonsterModeCC"
	--colorCorrection.Parent = player

	task.wait(.5)

	local weld = Instance.new("Weld")
	local RedMonsterAura = VFX.RedMonsterAura:Clone()
	RedMonsterAura.Parent = player.Character.HumanoidRootPart

	weld.Part0 = RedMonsterAura
	weld.Part1 = player.Character.HumanoidRootPart
	weld.Parent = RedMonsterAura

	RedMonsterAura.A1.Aura1.Enabled = true
	RedMonsterAura.A1.Aura2.Enabled = true
	RedMonsterAura.B1.Lines.Enabled = true
	RedMonsterAura.B2.Lines.Enabled = true
	RedMonsterAura.B3.Lines.Enabled = true
	RedMonsterAura.B4.Lines.Enabled = true

	-- 1. Tween Brightness to -2

	--local sound1 = SoundTemplate:Clone()
	--sound1.SoundId = SFX.RedMonsterMode
	--sound1.Parent = player.Character.HumanoidRootPart
	--sound1.Volume = .5
	--sound1:Play()
	--Debris:AddItem(sound1, 13)

	task.wait(1.5)
	AnimTrack2:Play()
	task.wait(.5)

	--ReplicatorClient:FireClient(player, "Characters", "RedMonsterMode", {active = true, status = 1})
	hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", active = true, status = 2})

	local highlightClone = VFX.ImpactFrameWhite:Clone()
	highlightClone.FillTransparency = .6 -- Ensure it starts at 1
	--highlightClone.OutlineTransparency = .95
	highlightClone.Parent = player.Character
	highlightClone.Enabled = true

	---- 2. Tween Highlight FillTransparency 1 to 0 Exponentially
	--local highlightTweenInfo = TweenInfo.new(1.5, Enum.EasingStyle.Exponential, Enum.EasingDirection.In)
	--TS:Create(highlightClone, highlightTweenInfo, {FillTransparency = 0}):Play()

	--if player.Character:FindFirstChild("DeadEnd Headband", true) then
	--	player.Character:FindFirstChild("DeadEnd Headband", true):Destroy()
	--end

	local DeadEndHeadBand = Accessories["DeadEnd Headband"]:Clone()
	DeadEndHeadBand.CanCollide = false
	DeadEndHeadBand.Massless = true
	DeadEndHeadBand.Parent = player.Character.Head
	DeadEndHeadBand.Motor6D.Part0 = DeadEndHeadBand
	DeadEndHeadBand.Motor6D.Part1 = player.Character.Head
	DeadEndHeadBand.Motor6D.C1 = CFrame.new(0, .25, -.25) * CFrame.Angles(math.rad(80), math.rad(180), math.rad(180))

	ToolManager.Unequip(player, true)

	ToolManager.ClearWeapons(player)
	ToolManager.NewHolsterWeapon(player, "Single Edge Falchion")
	task.wait()
	ToolManager.NewWeapon(player, "Phoenix Elegant Dragon Sword", "RightHand")
	ToolManager.Equip(player, true)

	task.wait(1)

	local highlightTweenInfo = TweenInfo.new(2, Enum.EasingStyle.Linear, Enum.EasingDirection.In)
	TS:Create(highlightClone, highlightTweenInfo, {FillTransparency = 0}):Play()

	--task.wait(.5)

	RedMonsterAura.A1.Aura1.Enabled = false
	RedMonsterAura.A1.Aura2.Enabled = false
	RedMonsterAura.A2.Aura1.Enabled = true
	RedMonsterAura.A2.Aura2.Enabled = true
	RedMonsterAura.B1.Lines.Enabled = false
	RedMonsterAura.B2.Lines.Enabled = false
	RedMonsterAura.B3.Lines.Enabled = false
	RedMonsterAura.B4.Lines.Enabled = false

	--ReplicatorClient:FireClient(player, "Characters", "RedMonsterMode", {active = false})
	--task.wait(2)
	hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "MadDogMode", active = false})

	highlightClone.Enabled = false


	-- Cleanup CC and Aura
	Debris:AddItem(RedMonsterAura, 4)
	Debris:AddItem(highlightClone)

	task.wait(1.5)

	player.Character.HumanoidRootPart.Anchored = false
	player.Character.AliveData.IFrame.Value = false
	player.Character.AliveData.Cutscene.Value = false

	task.wait(1)

	RedMonsterAura.A2.Aura1.Enabled = false
	RedMonsterAura.A2.Aura2.Enabled = false

end

function CharacterManager.SuperdWarrior(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Thrust Barrage"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Skewering Impact"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "Superds Curse"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Superdia Spear", "RightHand")

	local DeadEndHeadBand = Accessories["DeadEnd Headband"]:Clone()
	DeadEndHeadBand.Parent = player.Character.Head
	DeadEndHeadBand.Motor6D.Part0 = DeadEndHeadBand
	DeadEndHeadBand.Motor6D.Part1 = player.Character.Head
	DeadEndHeadBand.Motor6D.C1 = CFrame.new(0, .4, 0) * CFrame.Angles(math.rad(0), math.rad(180), math.rad(0))

end

function CharacterManager.SuperdWarriorMode(player : Player)
	player.PlayerData.Techniques.TechniqueSlot4.Value = "Mirage Dance"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "Soul Piercer"

	player.Character.AliveData.IFrame.Value = true
	-- Block Slot4/5 mode abilities for the entire spear flight — reset to
	-- false in Spear.Destroying below, which fires once either way (pin or miss)
	player.Character.AliveData.SkillActive.Value = true
	--Return cutscene later
	--player.Character.AliveData.Cutscene.Value = true

	local Sound1 = SoundTemplate:Clone()
	Sound1.SoundId = SFX.LSOLTeleport
	Sound1.Parent = player.Character.HumanoidRootPart
	Sound1.Volume = 2

	local Sound2 = SoundTemplate:Clone()
	Sound2.SoundId = SFX.Leap
	Sound2.Parent = player.Character.HumanoidRootPart
	Sound2.Volume = 1.5

	local Sound3 = SoundTemplate:Clone()
	Sound3.SoundId = SFX.TeleportWhoosh
	Sound3.Parent = player.Character.HumanoidRootPart
	Sound3.Volume = 3

	local AnimClone1 = animationInstance:Clone()
	AnimClone1.AnimationId = Animations.SuperdWarriorModeStart
	local AnimTrack1 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(AnimClone1)

	local TargetAnimTrack1 : AnimationTrack = nil

	Sound1:Play()
	AnimTrack1:Play()

	AnimTrack1:GetMarkerReachedSignal("Throw"):Connect(function(value)
		ToolManager.Unequip(player, true)
		ToolManager.ClearWeapons(player)
		Sound2:Play()

		local SpearWind = VFX.SuperdWind:Clone()
		local Spear = VFX.SuperdSpear:Clone()
		Spear.Parent = workspace.FX
		Spear.CFrame = player.Character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -3) * CFrame.Angles(math.rad(0), math.rad(-90), math.rad(90))

		SpearWind.Parent = Spear
		SpearWind.WindSparks.Parent = Spear

		local BlastAway = VFX.BlastAway:Clone()
		BlastAway.Anchored = true
		BlastAway.CFrame = player.Character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -3)
		BlastAway.Parent = workspace.FX
		BlastAway.Main.Circles:Emit(BlastAway.Main.Circles:GetAttribute("EmitCount"))
		BlastAway.A.Gas:Emit(BlastAway.A.Gas:GetAttribute("EmitCount"))
		BlastAway.Lines:Emit(BlastAway.Lines:GetAttribute("EmitCount"))
		Debris:AddItem(BlastAway, 3)

		local hitTargets = {}
		local pinnedTarget = nil
		local target = nil
		local pinnedWeld = nil
		local spearStabilizer = nil
		local wallHitHandled = false
		local connection

		local hitbox : Part = Spear:FindFirstChild("HB")

		local BodyVelocity = Instance.new("BodyVelocity")
		BodyVelocity.Velocity = player.Character.HumanoidRootPart.CFrame.LookVector * 100 --150
		BodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		BodyVelocity.Parent = Spear

		Sound3:Play()

		local function cleanupSpear()
			if pinnedWeld and pinnedWeld.Parent then
				pinnedWeld:Destroy()
			end
			if spearStabilizer and spearStabilizer.Parent then
				spearStabilizer:Destroy()
			end
		end

		local function cleanupPinnedTarget()
			if target == nil then return end

			GripCarryRagdollManager.SetCharacterCollisions(target, true)
			-- Ragdoll recovery isn't toggled here anymore (setUpRagdollFalse below is
			-- disabled), so there's nothing left to wait 2s for — unlock immediately or
			-- the target stays action-locked (Cutscene gates nearly every input) for a
			-- few extra seconds after they're already free and unanchored.
			--GripCarryRagdollManager.setUpRagdollFalse(pinnedTarget)
			target.AliveData.Cutscene.Value = false
			CombatManager.UnlockPlayers(player.Character, target)
		end

		-- Constant flight data for wall detection (spear flies in a straight line)
		local travelDir = player.Character.HumanoidRootPart.CFrame.LookVector
		-- Spear extent along the travel axis; abs projections, so the 180° flip at pin time doesn't affect it
		local halfLength = (math.abs(Spear.CFrame.RightVector:Dot(travelDir)) * Spear.Size.X
			+ math.abs(Spear.CFrame.UpVector:Dot(travelDir)) * Spear.Size.Y
			+ math.abs(Spear.CFrame.LookVector:Dot(travelDir)) * Spear.Size.Z) / 2

		local sound4 = SoundTemplate:Clone()
		sound4.SoundId = SFX.WallCrash

		local sound5 = SoundTemplate:Clone()
		sound5.SoundId = SFX.EarthRumble
		sound5.PlaybackSpeed = 1.5

		local sound6 = SoundTemplate:Clone()
		sound6.SoundId = SFX.Stab1
		sound6.PlaybackSpeed = 1
		sound6.Volume = 1.2

		local sound7 = SoundTemplate:Clone()
		sound7.SoundId = SFX.Grip
		sound7.PlaybackSpeed = 1
		sound7.Volume = .9

		local sound8 = SoundTemplate:Clone()
		sound8.SoundId = SFX.BodyPullOut
		sound8.Volume = .8

		local Sound9 = SoundTemplate:Clone()
		Sound9.SoundId = SFX.BloodDrip1

		local Sound10 = SoundTemplate:Clone()
		Sound10.SoundId = SFX.BloodDrip1

		local Sound11 = SoundTemplate:Clone()
		Sound11.SoundId = SFX.BloodDrip2

		local Sound12 = SoundTemplate:Clone()
		Sound12.SoundId = SFX.BloodDrip2

		local BloodPierce = VFX.MirageDanceImpale:Clone()
		Debris:AddItem(BloodPierce, 10)
		--BloodPierce.Parent = workspace.FX

		local function pinSpearToWall(wallPart, rayResult)
			if wallHitHandled then return end
			wallHitHandled = true
			connection:Disconnect()

			if BodyVelocity then BodyVelocity:Destroy() end

			if pinnedTarget then -- Pinned To wall or ground. This is where we do part2 for the teleport and stuff
				-- Find the wall face if the sweep didn't already provide it (Touched fallback path)
				if not rayResult then
					local rayParams = RaycastParams.new()
					rayParams.FilterType = Enum.RaycastFilterType.Include
					rayParams.FilterDescendantsInstances = {wallPart}
					rayResult = workspace:Raycast(Spear.Position - travelDir * 15, travelDir * 60, rayParams)
				end
				if not rayResult then
					-- Spear already buried past the touched part — search the whole environment behind us
					local rayParams = RaycastParams.new()
					rayParams.FilterType = Enum.RaycastFilterType.Exclude
					rayParams.FilterDescendantsInstances = {Spear, player.Character, workspace.Entities, workspace.FX}
					rayResult = workspace:Raycast(Spear.Position - travelDir * 25, travelDir * 80, rayParams)
				end

				if rayResult then
					local EMBED_DEPTH = .5 -- how far the tip sinks into the wall; raise to bury deeper
					local tipPosition = Spear.Position + travelDir * halfLength
					Spear.CFrame = Spear.CFrame + (rayResult.Position - tipPosition) + travelDir * EMBED_DEPTH
					-- pinnedTarget follows automatically — the Weld (Part0 = Spear) holds them together
				end

				task.spawn(function()

					hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "SuperdWarriorMode", Position = pinnedTarget.HumanoidRootPart.Position}, false, 0)

					--hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "SuperdWarriorMode"}, false, 1)

					sound4.Parent = pinnedTarget.HumanoidRootPart
					sound4:Play()
					Debris:AddItem(sound4, 5)

					sound5.Parent = pinnedTarget.HumanoidRootPart
					sound5:Play()
					Debris:AddItem(sound5, 5)

					sound6.Parent = pinnedTarget.HumanoidRootPart
					sound6:Play()
					Debris:AddItem(sound6, 5)

					sound7.Parent = pinnedTarget.HumanoidRootPart
					sound7:Play()
					Debris:AddItem(sound7, 5)

					task.wait(.5)

					sound8.Parent = player.Character.HumanoidRootPart
					sound8:Play()
					Debris:AddItem(sound8, 5)

					task.wait(.25)

					Sound9.Parent = player.Character.HumanoidRootPart
					Sound9:Play()
					Debris:AddItem(Sound9, 5)

					Sound11.Parent = player.Character.HumanoidRootPart
					Sound11:Play()
					Debris:AddItem(Sound11, 5)

					task.wait(.5)

					Sound10.Parent = player.Character.HumanoidRootPart
					Sound10:Play()
					Debris:AddItem(Sound10, 5)

					Sound12.Parent =  player.Character.HumanoidRootPart
					Sound12:Play()
					Debris:AddItem(Sound12, 5)

					BloodPierce.Parent = workspace.FX
					BloodPierce.Anchored = true
					BloodPierce.CFrame = pinnedTarget.HumanoidRootPart.CFrame

					BloodPierce.Pierce.BloodMist:Emit(20)
					BloodPierce.Pierce.BloodDrops:Emit(20)
					BloodPierce.Pierce.BloodSpread:Emit(1)
				end)

				Spear.Anchored = true

				-- 1. Dust (clone — Debris on the ReplicatedStorage template would destroy it for future casts)
				local DustVFX = VFX.SuperdSpearCrashDust:Clone()
				DustVFX.Parent = workspace.FX
				DustVFX.CFrame = pinnedTarget.HumanoidRootPart.CFrame

				DustVFX.Dust:Emit(50)

				Debris:AddItem(DustVFX, 2)
				-- Pin the spear to the wall, target stays skewered
				-- User teleports to target, user gets spear, then does animation. both are anchored
				player.Character.HumanoidRootPart.Anchored = true
				player.Character.AliveData.Cutscene.Value = true

				-- Target's cutscene position is derived from the CASTER's own CFrame
				-- (CFrame.new(0, 0, -4) below — 4 studs in the caster's forward
				-- direction), which the paired UserPt2/TargetPt2 animations were
				-- almost certainly choreographed around. Simply moving the caster
				-- back by OFFSET_STUDS alone gets ~fully undone by that forward
				-- offset, landing the target right back near the wall. Pushing the
				-- caster's own teleport back further (CASTER_OFFSET_STUDS) — while
				-- leaving the -4 caster->target relative offset untouched — keeps
				-- both roughly OFFSET_STUDS clear of the wall without disturbing the
				-- animations' relative blocking.
				local OFFSET_STUDS = 4
				local CASTER_OFFSET_STUDS = 8
				local yAngle = math.rad(45) -- tilt angle in degrees
				local teleportPos = pinnedTarget.HumanoidRootPart.Position - travelDir * CASTER_OFFSET_STUDS

				-- Clean camera basis: level (no pitch) and facing the action, matching how the cutscene was authored
				local lookDir = pinnedTarget.HumanoidRootPart.Position - teleportPos
				lookDir = Vector3.new(lookDir.X, 0, lookDir.Z)
				if lookDir.Magnitude < 0.001 then lookDir = Vector3.new(travelDir.X, 0, travelDir.Z) end
				local cutsceneBasis = CFrame.lookAt(teleportPos, teleportPos + lookDir.Unit)

				-- Hide the caster right before the teleport pop; only the parts we actually
				-- hid get restored later, so anything already invisible for other reasons
				-- (e.g. a hitbox) is left untouched
				local hiddenParts = {}
				for _, part in ipairs(player.Character:GetDescendants()) do
					if (part:IsA("BasePart") or part:IsA("Decal")) and part.Transparency < 1 then
						hiddenParts[part] = part.Transparency
						part.Transparency = 1
					end
				end

				-- Pose yaw applies to the character only, on top of the clean basis
				player.Character.HumanoidRootPart.CFrame = cutsceneBasis * CFrame.Angles(0, yAngle, 0)

				local UseranimClone2 = animationInstance:Clone()
				UseranimClone2.AnimationId = Animations.SuperdWarriorModeUserPt2
				local TargetanimClone2 = animationInstance:Clone()
				TargetanimClone2.AnimationId = Animations.SuperdWarriorModeTargetPt2

				local UserAnimTrack2 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(UseranimClone2)
				local TargetAnimTrack2 : AnimationTrack = pinnedTarget.Humanoid.Animator:LoadAnimation(TargetanimClone2)

				if TargetAnimTrack1 ~= nil then
					TargetAnimTrack1:Stop()
				end

				target = pinnedTarget

				--cleanupPinnedTarget()
				Debris:AddItem(Spear, 0.5)

				target.HumanoidRootPart.Anchored = true
				target.HumanoidRootPart.CFrame = player.Character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -OFFSET_STUDS)

				task.wait(.5)
				--ToolManager.ForceTransparency(player.Character, HolsterTools[1], 1)
				--ToolManager.ForceTransparency(player.Character, Tools[1], 1)
				ToolManager.NewWeapon(player, "Superdia Spear", "RightHand")

				-- On the new equipped spear, not the thrown VFX Spear (which Debris
				-- destroys 0.5s after pinning, well before this point)
				local heldSpear = ToolManager.GetWeapon(player.Character, 1)
				if heldSpear then
					local tipAttachment = heldSpear:FindFirstChild("SwordTip", true)
					local BloodDrops = VFX.BloodDrops:Clone()
					BloodDrops.Parent = tipAttachment or heldSpear

					for _, emitter in ipairs(BloodDrops:GetDescendants()) do
						if emitter:IsA("ParticleEmitter") then
							emitter.Enabled = true
						end
					end

					-- Already-emitted particles keep living/fading on their own after this;
					-- Debris destroy is just cleanup, not what stops the visible drip
					task.delay(3.5, function()
						for _, emitter in ipairs(BloodDrops:GetDescendants()) do
							if emitter:IsA("ParticleEmitter") then
								emitter.Enabled = false
							end
						end
						Debris:AddItem(BloodDrops, 3)
					end)
				end

				hbTypes.replicateToTargets(player.Character, {
					ModuleName = "Characters", FunctionName = "SuperdWarriorMode", hitTargets = {target, player.Character},
					cutsceneName = "Superd Warrior Awakening", focusPoint = player.Character.HumanoidRootPart, focusCFrame = cutsceneBasis}, true)

				-- Reappear now that the cutscene's been sent — only restore the parts we hid
				for part, originalTransparency in pairs(hiddenParts) do
					if part.Parent then
						part.Transparency = originalTransparency
					end
				end

				UserAnimTrack2:Play()
				TargetAnimTrack2:Play()

				task.spawn(function()
					task.wait(.25)
					ToolManager.Equip(player, true, false, false)
				end)

				-- Guards against running twice: once from Ended firing normally, and once
				-- from the watchdog below if Ended never fires (looped/interrupted/replaced
				-- Animator) — without this, a hung cutscene left both players permanently
				-- anchored with no recovery except a manual Reset.
				local pt2Finished = false
				local function finishPt2Cutscene()
					if pt2Finished then return end
					pt2Finished = true

					if target and target.Parent and target:FindFirstChild("HumanoidRootPart") then
						target.HumanoidRootPart.Anchored = false
					end
					if player.Character and player.Character:FindFirstChild("HumanoidRootPart") then
						player.Character.HumanoidRootPart.Anchored = false
					end
					if player.Character then
						player.Character.AliveData.IFrame.Value = false
						player.Character.AliveData.Cutscene.Value = false
					end

					cleanupPinnedTarget()
				end

				UserAnimTrack2.Ended:Connect(finishPt2Cutscene)

				-- Watchdog: if Ended never fires (Animator/track gets replaced, character
				-- destroyed mid-cutscene, etc.), force the same cleanup so nobody is stuck
				-- anchored forever. Length()/Speed give the real expected duration; padded
				-- generously since this should only ever fire as a last resort.
				task.delay(math.max(UserAnimTrack2.Length, 1) + 5, finishPt2Cutscene)

				--[[
				task.delay(1.5, function()
					cleanupPinnedTarget()
					Debris:AddItem(Spear, 0.5)
				end)
				]]
			else
				Spear:Destroy()
			end
		end

		-- Anti-tunneling sweep: look ahead every frame and pin BEFORE the spear can pass into geometry.
		-- At speed 100 the spear moves ~1.7 studs/frame, so Touched alone fires too late on walls.
		task.spawn(function()
			local sweepParams = RaycastParams.new()
			sweepParams.FilterType = Enum.RaycastFilterType.Exclude
			sweepParams.FilterDescendantsInstances = {Spear, player.Character, workspace.Entities, workspace.FX}

			while Spear.Parent and not wallHitHandled do
				local dt = task.wait()
				if BodyVelocity.Parent then
					local speed = BodyVelocity.Velocity.Magnitude
					-- cover the tip plus everything the spear travels before the next check
					local sweepDistance = halfLength + speed * dt * 2 + 1
					local result = workspace:Raycast(Spear.Position, travelDir * sweepDistance, sweepParams)
					if result then
						local group = result.Instance.CollisionGroup
						if group == "Ground" or group == "Wall" or group == "Structure" then
							pinSpearToWall(result.Instance, result)
						end
					end
				end
			end
		end)

		connection = hitbox.Touched:Connect(function(part)
			-- Wall/structure hit — fallback in case the sweep missed (e.g. spear spawned already overlapping)
			if part.CollisionGroup == "Ground" or part.CollisionGroup == "Wall" or part.CollisionGroup == "Structure" then
				pinSpearToWall(part, nil)
				return
			end

			-- Character hit
			local targetPotential = part.Parent
			if not targetPotential:FindFirstChild("HumanoidRootPart") then return end
			if targetPotential == player.Character or hitTargets[targetPotential] then return end
			hitTargets[targetPotential] = true

			local spearProperties = {
				action = "Spear Throw",
				category = "MeleeDefaults",
				blockBreaker = true,
				parriable = true,
				nullParry = true,
				forceDaze = false,
				damage = 15
			}

			local hitState = CombatManager.handleMeleeTaggedTarget(player.Character, targetPotential, spearProperties)

			if hitState == "Damage" or hitState == "BlockBreaker" or hitState == "ForceDazed" then
				if not pinnedTarget then
					-- First target: attach to the spear
					pinnedTarget = targetPotential
					target = pinnedTarget
					target.AliveData.Cutscene.Value = true
					-- Preload Animations
					local AnimClone1 : AnimationTrack = animationInstance:Clone()
					AnimClone1.AnimationId = Animations.SuperdWarriorModeTargetHitOne
					TargetAnimTrack1 = target.Humanoid:LoadAnimation(AnimClone1)
					TargetAnimTrack1:Play()

					--GripCarryRagdollManager.setUpRagdollTrue(target)
					GripCarryRagdollManager.SetCharacterCollisions(target, false, "NonCollideEntity")

					-- Snap HRP to spear, weld
					-- I need to rotate the target's HRP to the face of the spear's direction
					-- Then once I made the weld, I can position how far the spear is through the target


					target.HumanoidRootPart.CFrame = Spear.CFrame * CFrame.Angles(math.rad(0), math.rad(0), math.rad(0))
					--[[		
					local charLook = player.Character.HumanoidRootPart.CFrame.LookVector
					local flatLookVector = Vector3.new(charLook.X, 0, charLook.Z).Unit
					local direction = -flatLookVector
					
					local targetPosition = target.HumanoidRootPart.Position
					local newTargetCFrame = CFrame.lookAt(targetPosition, targetPosition + direction)
					target:PivotTo(newTargetCFrame)
					]]

					pinnedWeld = Instance.new("Weld")
					pinnedWeld.Part0 = Spear
					pinnedWeld.Part1 = target.HumanoidRootPart
					-- Adjust C0 to change how the target is oriented relative to the spear
					--pinnedWeld.C0 = CFrame.Angles(math.rad(-90), math.rad(0), math.rad(0))
					pinnedWeld.C0 = CFrame.new(0, -1.5, -1.5) --* CFrame.Angles(math.rad(180), 0, 0)
					pinnedWeld.C1 = CFrame.new(0, math.rad(math.random(1, 360)), 0) * CFrame.Angles(math.rad(180), 0, 0)
					pinnedWeld.Parent = Spear --I wanna keep in in the spear rather than player incase this errors
					Spear.CFrame *= CFrame.Angles(math.rad(180), 0, 0)


					spearStabilizer = Instance.new("BodyAngularVelocity")
					spearStabilizer.AngularVelocity = Vector3.new(0, 0, 0)
					spearStabilizer.MaxTorque = Vector3.new(math.huge, math.huge, math.huge)
					spearStabilizer.Parent = Spear
				else
					-- Additional targets: fling normally
					local forwardDir = player.Character.HumanoidRootPart.CFrame.LookVector
					local outwardDir = (target.HumanoidRootPart.Position - Spear.Position).Unit
					outwardDir = Vector3.new(outwardDir.X, 0, outwardDir.Z).Unit

					CombatManager.CharacterFling(target, {
						KnockbackDirection = (forwardDir * 6 + outwardDir).Unit,
						StartSpeed = 200,
						Duration = 1,
						KnockdownTime = 3,
						YBoost = 5,
						KnockbackPath = "Quad",
						Ragdoll = true,
						Knockdown = true
					}, 2)
				end
			end
		end)

		-- Fires on every path: whiff, wall pin, character pin, or the 360s timeout.
		-- On a successful character pin, Debris destroys the Spear 0.5s after pinSpearToWall
		-- runs (line ~538) while the Pt2 cutscene animation is still playing — target/IFrame/
		-- Cutscene must NOT be cleared here in that case, since UserAnimTrack2.Ended owns that
		-- cleanup once the cutscene actually finishes. `target` is only set once pinned, so it
		-- doubles as the signal for "the pinned-cutscene path is handling its own teardown."
		Spear.Destroying:Connect(function()
			if BodyVelocity then BodyVelocity:Destroy() end
			player.Character.AliveData.SkillActive.Value = false
			if target then return end
			-- Never reached the wall-pin success branch (whiff, or still carrying a
			-- target when the Debris timeout hit) — that's the only other place that
			-- re-equips after the throw-time ClearWeapons, so do it here too.
			cleanupPinnedTarget()
			player.Character.AliveData.IFrame.Value = false
			player.Character.AliveData.Cutscene.Value = false
			ToolManager.NewWeapon(player, "Superdia Spear", "RightHand")
			ToolManager.Equip(player, true, false, false)
		end)

		Debris:AddItem(Spear, 4)
	end)
end

function CharacterManager.Quagmire(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Fireball"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Eye of Foresight"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "Earth Lance"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Hand Cast", "RightHand")
	--ToolManager.NewWeapon(player, "Aqua Heartia", "RightHand")
	local DeadEndHeadBand = Accessories["DeadEnd Headband"]:Clone()
	DeadEndHeadBand.Parent = player.Character.Head
	DeadEndHeadBand.Motor6D.Part0 = DeadEndHeadBand
	DeadEndHeadBand.Motor6D.Part1 = player.Character.Head
	DeadEndHeadBand.Motor6D.C1 = CFrame.new(0, -.4, 0) * CFrame.Angles(math.rad(0), math.rad(180), math.rad(0))
end

function CharacterManager.QuagmireMode(player : Player)
	ToolManager.Unequip(player, true)
	ToolManager.ClearWeapons(player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Purple Fireball"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "Frost Nova"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "Lightning"

	local AnimClone1 = animationInstance:Clone()
	AnimClone1.AnimationId = Animations.QuagmireModeStart
	local AnimTrack1 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(AnimClone1)
	AnimTrack1.TimePosition = .1
	AnimTrack1:AdjustSpeed(1.5)
	AnimTrack1:Play()

	player.Character.AliveData.IFrame.Value = true
	player.Character.AliveData.Cutscene.Value = true

	local AnimClone2 = animationInstance:Clone()
	AnimClone2.AnimationId = Animations.QuagmireModeEnd
	local AnimTrack2 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(AnimClone2)
	AnimTrack2.TimePosition = .15

	task.wait(.5)

	ReplicatorClient:FireClient(player, "Characters", "QuagmireMode", {character = player.Character, active = true, status = 1})

	local sound1 = SoundTemplate:Clone()
	sound1.SoundId = SFX.FireSizzle

	local fireball = VFX.Fireball:Clone()
	fireball.Anchored = true
	sound1.Parent = fireball

	local hrp = player.Character.HumanoidRootPart
	local fireball = VFX.Fireball:Clone()

	-- 1. DEFINE POINTS
	local targetPos = hrp.Position -- Where you are now
	local spawnOffset = Vector3.new(math.random(-20, 20), 30, math.random(-20, 20))
	local startPos = targetPos + spawnOffset

	fireball.Position = startPos
	fireball.Anchored = true
	fireball.CanCollide = false
	fireball.Parent = workspace.FX

	for i, v in ipairs(fireball.Ball:GetChildren()) do
		v.Enabled = true
	end

	-- 2. CALC STRAIGHT LINE VELOCITY
	local Speed = 120
	-- This vector points directly from start to target
	local direction = (targetPos - startPos).Unit 

	local Params = RaycastParams.new()
	Params.FilterType = Enum.RaycastFilterType.Exclude
	Params.FilterDescendantsInstances = {player.Character, workspace.FX}

	local sound2 = SoundTemplate:Clone()
	sound2.SoundId = SFX.FireballImpact

	local sound3 = SoundTemplate:Clone()
	sound3.SoundId = SFX.WallCrash

	local sound4 = SoundTemplate:Clone()
	sound4.SoundId = SFX.FireBurnDamage

	local sound5 = SoundTemplate:Clone()
	sound5.SoundId = SFX.StillWater
	sound5.Volume = 8

	local sound6 = SoundTemplate:Clone()
	sound6.SoundId = SFX.Wind
	sound6.PlaybackSpeed = 2
	sound6.Volume = 4

	local pinpointClone = pinpoint:Clone()

	-- 3. MOVEMENT LOOP
	local Connection
	Connection = game:GetService("RunService").Heartbeat:Connect(function(dt)
		if not fireball.Parent then Connection:Disconnect() return end

		-- Calculate how much to move this frame
		local moveStep = direction * (Speed * dt)
		fireball.Position += moveStep

		-- Point the fireball's front toward the target
		fireball.CFrame = CFrame.lookAt(fireball.Position, targetPos)

		-- CHECK IF REACHED
		-- Using Magnitude to see if we are close enough to the "Target"
		local distanceRemaining = (targetPos - fireball.Position).Magnitude

		-- Threshold check: if we are within 3 studs or if we've flown past it
		-- (Using Dot product check or simple distance)
		if distanceRemaining < 3 then
			Connection:Disconnect()

			-- IMPACT EFFECTS
			fireball.Position = targetPos

			pinpointClone.Parent = workspace.FX
			pinpointClone.Position = targetPos

			sound2.Parent = pinpointClone
			sound2:Play()

			sound3.Parent = pinpointClone
			sound3:Play()

			--StatusEffectManager.SplashArea(targetPos, {effectName = "Burn", splashEffectRadius = 20})
			task.spawn(function()
				StatusEffectManager.SplashArea(targetPos, {effectName = "Burn", splashEffectRadius = 30, effectLingerTime = 2, splashLife = 2})
			end)
			ReplicatorClient:FireClient(player, "Characters", "QuagmireMode", {character = player.Character, Position = targetPos, active = true, status = 0})
			--local pinpointClone = pinpoint:Clone()
			--pinpointClone.Parent = workspace.FX
			--pinpointClone.Position = targetPos

			--local fireImpact = VFX.FireballImpact:Clone()
			--fireImpact.Parent = pinpointClone
			local explosionClone = VFX.BlastExplosion1:Clone()
			explosionClone.Parent = workspace.FX
			explosionClone.Position = targetPos
			explosionClone.Anchored = true

			for i, v in ipairs(explosionClone.Main:GetChildren())do
				v:Emit(v:GetAttribute("EmitCount"))
			end

			--fireImpact.Position = pinpointClone.Position

			--fireImpact.Dust:Emit(60)
			--fireImpact.FireSpecs:Emit(60)

			task.spawn(function()
				local QuagmireAura = VFX.QuagmireAura:Clone()
				local weld = Instance.new("Weld")
				QuagmireAura.Parent = player.Character.HumanoidRootPart
				weld.Part0 = QuagmireAura
				weld.Part1 = player.Character.HumanoidRootPart
				weld.Parent = QuagmireAura

				QuagmireAura.Fire1.Ember.Enabled = true

				sound4.Parent = pinpointClone
				sound4:Play()

				QuagmireAura.Fire1.PointLight.Brightness = 0
				QuagmireAura.Fire1.PointLight.Range = 0
				QuagmireAura.Fire1.PointLight.Enabled = true
				local a : Tween = TS:create(QuagmireAura.Fire1.PointLight, TweenInfo.new(.5, Enum.EasingStyle.Exponential, Enum.EasingDirection.InOut), {Brightness = 24, Range = 18})

				a:Play()

				a.Completed:Connect(function()

					task.wait(1)					
					for i, v in ipairs(QuagmireAura.Water1:GetDescendants()) do
						if v:IsA("ParticleEmitter") then
							v.Enabled = true
						end
					end

					sound5:Play()
					sound5.Parent = pinpointClone

					--QuagmireAura.Fire1.Ember.Enabled = false
					task.wait(.125)

					QuagmireAura.Fire1.Ember.Enabled = false

					TS:create(QuagmireAura.Fire1.PointLight, TweenInfo.new(.5, Enum.EasingStyle.Exponential, Enum.EasingDirection.InOut), {Brightness = 0, Range = 0}):Play()
					ToolManager.NewWeapon(player, "Aqua Heartia", "RightHand")
					ToolManager.Equip(player, true)
					hbTypes.replicateToClient(player.Character, {ModuleName = "MagicDefaults", FunctionName = "Cast", WeaponModelName = ToolManager.GetWeapon(player.Character, 1).Name}, true, 1)
					AnimTrack2:Play()

					task.wait(.25)
					sound4:Stop()
					Debris:AddItem(sound4)

					sound6:Play()
					sound6.Parent = pinpointClone

					task.wait(.5)
					--AnimTrack2:Play()
					task.wait(.5)

					TS:create(sound5, TweenInfo.new(1, Enum.EasingStyle.Exponential, Enum.EasingDirection.InOut), {Volume = 0}):Play()

					--hbTypes.replicateToClient(player.Character, {ModuleName = "MagicDefaults", FunctionName = "Cast", WeaponModelName = ToolManager.GetWeapon(player.Character, 1).Name}, true, 1)

					QuagmireAura.Steam1.WaterBackgroundB.Enabled = true

					task.wait(.1)

					sound6:Stop()

					QuagmireAura.Steam1.WaterBackgroundB.Enabled = false

					QuagmireAura.FireSpecs1.Sparks:Emit(50)
					QuagmireAura.FireSpecs1.Specs:Emit(200)

					Debris:AddItem(pinpointClone, 2)

					TS:create(sound6, TweenInfo.new(2, Enum.EasingStyle.Exponential, Enum.EasingDirection.InOut), {Volume = 0}):Play()

					for i, v in ipairs(QuagmireAura.Water1:GetDescendants()) do
						if v:IsA("ParticleEmitter") then
							v.Enabled = false
						end
					end

					--TS:create(sound6, TweenInfo.new(2, Enum.EasingStyle.Exponential, Enum.EasingDirection.InOut), {Volume = 0}):Play()

					--sound5:Stop()

					task.wait(.2)

					--Debris:AddItem(pinpointClone, 2)

					task.wait(.65)

					AnimTrack2:Stop()

					player.Character.AliveData.IFrame.Value = false
					player.Character.AliveData.Cutscene.Value = false
				end)

			end)

			task.wait(0.1)
			fireball:Destroy()
		end
	end)

	task.wait(2)

	if player.Character:FindFirstChild("DeadEnd Headband", true) then
		player.Character:FindFirstChild("DeadEnd Headband", true):Destroy()
	end

	--ToolManager.NewWeapon(player, "Aqua Heartia", "RightHand")
end

function CharacterManager.FallenNobel(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Throwing Sword"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Initial Strike"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "Dazed Feint"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Nobels Short Sword", "RightHand")
end

function CharacterManager.FallenNobelMode(player : Player)
	
	local AnimClone1 = animationInstance:Clone()
	AnimClone1.AnimationId = Animations.FallenNobelMode
	local AnimTrack1 : AnimationTrack = player.Character.Humanoid.Animator:LoadAnimation(AnimClone1)
	
	AnimTrack1:Play()
	
	hbTypes.replicateToClient(player.Character, {ModuleName = "Characters", FunctionName = "FallenNobelMode", active = true, status = 1})

	-- Mode REPLACES base abilities rather than adding to them (3/5 rule), so
	-- Four Legged Form overwrites slot 2 ([E], Initial Strike) in place. It does
	-- NOT go into slots 4/5 — those are [T]/[G], reserved for Cleaving Dance and
	-- Fallen Noble's Resolve, and filling them with base abilities would give
	-- Paul a 5-ability kit built out of his own 3 base moves.
	--
	-- No restore logic is needed on Mode exit: deactivateMode re-runs
	-- CharacterManager[SelectedCharacter], which puts Initial Strike back.
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Four Legged Form"

	-- [R] likewise replaces Throwing Sword in place. Separate module rather than
	-- a Mode branch inside Throwing Sword because cooldowns are keyed by
	-- technique NAME in Techniques.luau and this needs two values (20s one
	-- sword, 30s both) — one name cannot carry both.
	player.PlayerData.Techniques.TechniqueSlot1.Value = "Dual Sword Toss"

	ToolManager.NewWeapon(player, "Nobels Magic Sword", "LeftHand")
end

---------- v Testing v ----------

function CharacterManager.PaulDualWield(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Throwing Sword"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Initial Strike"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "Dazed Feint"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Nobels Short Sword", "RightHand")
	ToolManager.NewWeapon(player, "Nobels Magic Sword", "LeftHand")
end

function CharacterManager.LoneArcher(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Backflip Shot"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Storm Volley"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "Knife Thrust"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Huntress Bow", "RightHand")
end

function CharacterManager.LoneArcherMode(player : Player)

	player.PlayerData.Techniques.TechniqueSlot4.Value = "Storm Volley"
	--player.PlayerData.Techniques.TechniqueSlot5.Value = "Trap Arrow"
end

function CharacterManager.WaterGoddess(player : Player)

	player.PlayerData.Techniques.TechniqueSlot1.Value = "Waterball"
	player.PlayerData.Techniques.TechniqueSlot2.Value = "Earth Fortress"
	player.PlayerData.Techniques.TechniqueSlot3.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	ToolManager.NewWeapon(player, "Mistral", "RightHand")
end

function CharacterManager.WaterGoddessMode(player : Player)
	
end

function CharacterManager.Respawn(player : Player)
	-- Always clear Mode state on respawn, not just when Mode.Value happens to
	-- still read true — an ability that got interrupted mid-cutscene (e.g. Reset
	-- during SuperdWarriorMode's pin cutscene) can leave the player stuck with
	-- Mode/ModeBar/technique slots frozen even though nothing is actively running.
	player.PlayerData.PlayerInfo.Mode.Value = false
	player.PlayerData.PlayerInfo.ModeBar.Value = 0

	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	if player.Character then
		-- Force-clear any lockout flags an interrupted ability (e.g. a hung
		-- SuperdWarriorMode cutscene) could have left set, and un-anchor the HRP
		-- in case Reset happened while it was anchored for a cutscene.
		local aliveData = player.Character:FindFirstChild("AliveData")
		if aliveData then
			aliveData.IFrame.Value = false
			aliveData.Cutscene.Value = false
			aliveData.SkillActive.Value = false
			aliveData.ForceAction.Value = false
		end

		local hrp = player.Character:FindFirstChild("HumanoidRootPart")
		if hrp then
			hrp.Anchored = false
		end

		if player.Character:FindFirstChild("Humanoid") then
			player.Character.Humanoid.MaxHealth = 200
			player.Character.Humanoid.Health = 200
		end
	end

	CharacterHandlerEvent:FireClient(player, "Respawn")
	ToolManager.Equip(player, true)
end

-- Ownership token for the Mode timer coroutine. startModeTimer's loop outlives
-- any single Mode activation (90 x task.wait(1)), so nothing stopped a timer
-- belonging to a character the player has since switched away from: on its next
-- tick it either ran deactivateMode against the NEW character (interleaving its
-- ClearWeapons/NewWeapon/Unequip/Equip with the switch handler's own, bypassing
-- the switchingCharacter guard entirely) or, if the player had already popped
-- Mode again, kept draining ModeBar alongside the new timer with the old
-- activation's step. Bumping the generation invalidates every older coroutine.
local modeGeneration = {}

local function bumpModeGeneration(player)
	local generation = (modeGeneration[player] or 0) + 1
	modeGeneration[player] = generation
	return generation
end

-- Clears Mode flags/slots WITHOUT the weapon rebuild deactivateMode does, for
-- callers that immediately rebuild the loadout themselves (the character switch
-- and respawn paths). Bumping the generation here is what retires the in-flight
-- timer so it can't fire deactivateMode later against the new character.
local function clearModeState(player)
	bumpModeGeneration(player)
	player.PlayerData.PlayerInfo.Mode.Value = false
	player.PlayerData.PlayerInfo.ModeBar.Value = 0
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"
end

local function deactivateMode(player)
	if not player or not player.Character then return end

	bumpModeGeneration(player)
	player.PlayerData.PlayerInfo.Mode.Value = false
	player.PlayerData.PlayerInfo.ModeBar.Value = 0

	-- Clear extra techniques
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"

	-- Mode just ended: don't force health back to 200, only cap it down if the
	-- mode's higher MaxHealth left them above the base 200
	if player.Character:FindFirstChild("Humanoid") then
		local humanoid = player.Character.Humanoid
		humanoid.MaxHealth = 200
		humanoid.Health = math.min(humanoid.Health, 200)
	end

	-- Clear weapons and restore base character
	ToolManager.ClearWeapons(player)
	local charName = player.PlayerData.PlayerInfo.SelectedCharacter.Value
	if CharacterManager[charName] then
		CharacterManager[charName](player)
	end

	CharacterHandlerEvent:FireClient(player, "Mode Ended")

	if characterAssets[player] then
		for i, v in ipairs(characterAssets[player]) do
			v:Destroy()
		end
	end

	-- Removed a redundant, unguarded second CharacterManager[SelectedCharacter
	-- .Value](player) call that used to sit here — it duplicated the guarded
	-- call above (lines ~1270-1272) with no different purpose, and being
	-- unguarded meant a bad saved SelectedCharacter value (see
	-- PlayerJoin/init.legacy.luau's FinishedLoadingEvent handler for the
	-- matching fix) crashed here with "attempt to call a nil value" even
	-- though the guarded call two lines earlier had already handled it fine.

	ToolManager.Unequip(player, true)
	task.wait(.25)
	ToolManager.Equip(player, true)
end

local function startModeTimer(player, duration)
	local bar = player.PlayerData.PlayerInfo.ModeBar
	local mode = player.PlayerData.PlayerInfo.Mode
	mode.Value = true

	-- Claim ownership: any timer still parked in task.wait(1) from a previous
	-- activation (or from the character we just switched away from) now holds a
	-- stale generation and bails on its next tick instead of draining this bar
	-- or deactivating this character's Mode.
	local generation = bumpModeGeneration(player)

	-- pcall guards against a mid-loop error (e.g. indexing a destroyed/replaced
	-- Character after Reset) silently killing this coroutine — without it, Mode.Value
	-- would stay stuck true forever with nothing left to ever set it false.
	local ok, err = pcall(function()
		local step = bar.Value / duration
		for i = duration, 1, -1 do
			if not player or not player.Character then return end
			-- Retired by a newer activation or by a character switch: leave the
			-- current owner's Mode state completely alone.
			if modeGeneration[player] ~= generation then return end
			if not mode.Value or bar.Value <= 0 then
				return deactivateMode(player)
			end
			bar.Value -= step
			task.wait(1)
		end
		if modeGeneration[player] ~= generation then return end
		deactivateMode(player)
	end)

	if not ok then
		warn("[CharacterManager] startModeTimer errored, force-clearing Mode state: " .. tostring(err))
		-- Only force-clear if we're still the owning timer — a switch/newer
		-- activation that already moved on must not have its state wiped by a
		-- stale coroutine's error path.
		if modeGeneration[player] == generation then
			mode.Value = false
			bar.Value = 0
		end
	end
end

function CharacterManager.ModeListener(player)
	-- Called from PlayerJoin/init.legacy.luau's onCharacterAdded, which fires
	-- on player.CharacterAdded — an independent async flow from
	-- onPlayerAdded's DataManager:LoadPlayerData (a ProfileStore network
	-- round-trip that clones PlayerData onto the player). Nothing guarantees
	-- the character finishes spawning after the profile load, so a fast
	-- character spawn could reach here before PlayerData exists yet, same
	-- race shape as the FinishedLoadingEvent crash this session. Bounded
	-- WaitForChild survives it without hanging forever if a profile load
	-- fails outright (the player gets kicked in that case regardless).
	local playerData = player:WaitForChild("PlayerData", 10)
	if not playerData then
		warn(("[CharacterManager] ModeListener: PlayerData never appeared for %s — skipping Mode listener setup."):format(player.Name))
		return
	end
	local mode : BoolValue = playerData.PlayerInfo.Mode
	mode.Changed:Connect(function(value)
		if not value then
			CharacterHandlerEvent:FireClient(player, "End Mode")
		end
	end)
end

-- Per-character kill requirements for the "Character" switch branch below.
-- Previously only "Quagmire" had an inline `Kills.Value < 3` check — every
-- other locked character (e.g. "SuperdWarrior"/Ruijerd) had NO server-side
-- gate at all, so tapping its select button while "locked" ran the full
-- switch anyway. A table here means adding a new gated character is a
-- one-line addition instead of another copy-pasted inline `if`.
local CharacterKillRequirements = {
	Quagmire = 3,
	SuperdWarrior = 3,
}

-- Reentrancy guard for the switch sequence below: from FireServer("Character",
-- data) to the end of the handler, the sequence spans two task.wait()s
-- (~0.75s total) with no lock covering that window — only SkillActive/inCombat
-- were checked, and only at entry. A second "Character" request landing
-- mid-switch (a fast double-tap, or the console D-pad cycle firing again
-- before the previous switch finished) reentered the whole handler while
-- ToolManager.ClearWeapons/NewWeapon/Unequip/Equip from the FIRST call were
-- still in flight, interleaving two switches — which could wipe out the first
-- call's freshly-added weapon before it ever equipped, leaving the client's
-- weaponSettings desynced from the server's actual state and abilities
-- silently broken, all without the character ever fully becoming the new one.
local switchingCharacter = {}

-- Both tables are keyed by Player instance. switchingCharacter self-clears at
-- the end of each switch, but modeGeneration is never reset by the normal flow,
-- so without this a leaving player's entry (and the Player reference itself)
-- would be held for the lifetime of the server.
Players.PlayerRemoving:Connect(function(player)
	modeGeneration[player] = nil
	switchingCharacter[player] = nil
end)

CharacterHandlerEvent.OnServerEvent:Connect(function(player, dataType, data, data2)
	if dataType == "Reset" then
		if CombatManager.inCombat[player.Character] then
			CharacterHandlerEvent:FireClient(player, "In Combat", CombatManager.inCombat[player.Character])
			return
		end
		GripCarryRagdollManager.Death(player.Character)
	elseif dataType == "RequestLoadout" then
		-- Respawn recovery for GeneralTool: a freshly-cloned character script can
		-- miss the respawn pipeline's "NewWeapon"/"ForceEquip" pushes if they were
		-- fired before it connected ToolHandler.OnClientEvent (dropped, not queued),
		-- leaving the player unable to attack. The client asks for the loadout once
		-- its listeners are actually up; only answer once a weapon really exists so
		-- an early ask is a harmless no-op (the client retries).
		local character = player.Character
		if not character then return end
		local heldWeapon = ToolManager.GetWeapon(character, 1)
		if heldWeapon then
			ToolHandlerClient:FireClient(player, "NewWeapon", heldWeapon.Name)
			ToolHandlerClient:FireClient(player, "ForceEquip", true)
		end
	elseif dataType == "Character" then
		if CombatManager.inCombat[player.Character] then
			print("CombatManager.InCombat: ", CombatManager.inCombat[player.Character])
			CharacterHandlerEvent:FireClient(player, "In Combat", CombatManager.inCombat[player.Character])
			return
		end
		if player.Character.AliveData.SkillActive.Value then
			print("Wait For Current Skill")
			CharacterHandlerEvent:FireClient(player, "Comment", "Please wait for skill to finish")
			return
		end

		-- Reentrancy guard: reject a second "Character" request while this
		-- player's previous one is still mid-sequence (below spans two
		-- task.wait()s, ~0.75s) instead of silently interleaving two switches.
		if switchingCharacter[player] then
			CharacterHandlerEvent:FireClient(player, "Comment", "Please wait, still switching characters")
			return
		end

		-- Unrecognized character name (a stray/forged client fire, or the
		-- historical "RedMonster" default-profile bug — see PlayerJoin/init.legacy.luau's
		-- FinishedLoadingEvent handler for the matching fix) is checked BEFORE
		-- any state mutation now, so a bad `data` is a true no-op instead of
		-- clearing the player's current weapons/techniques first and then
		-- bailing with them holding nothing.
		if typeof(CharacterManager[data]) ~= "function" then
			warn(("[CharacterManager] %s: requested character %q has no matching setup function — ignoring."):format(player.Name, tostring(data)))
			return
		end

		-- Kill-gated characters: was previously only checked for "Quagmire" —
		-- every other locked character (e.g. "SuperdWarrior"/Ruijerd) had no
		-- server-side gate at all, so selecting it while "locked" ran the full
		-- switch anyway instead of being rejected like Quagmire's own check.
		local killsRequired = CharacterKillRequirements[data]
		if killsRequired and player.PlayerData.PlayerInfo.Kills.Value < killsRequired then
			CharacterHandlerEvent:FireClient(player, "Comment", ("Obtain %d Kills to Unlock this character"):format(killsRequired))
			return
		end

		-- No-op if already this character — avoids a pointless
		-- clear-and-rebuild of the current weapon/technique loadout (and the
		-- 0.75s of Cutscene lockout that comes with it) on a redundant tap.
		if player.PlayerData.PlayerInfo.SelectedCharacter.Value == data then
			return
		end

		switchingCharacter[player] = true

		-- Everything from here on can leave the player stuck (Cutscene never
		-- cleared, weapons cleared but never replaced, lock never released) if
		-- CharacterManager[data] or a ToolManager call errors partway through —
		-- pcall so any failure still falls through to the cleanup below instead
		-- of leaking a broken, permanently-locked state.
		local switchOk, switchErr = pcall(function()
			if player.Character:FindFirstChild("DeadEnd Headband", true) then
				player.Character:FindFirstChild("DeadEnd Headband", true):Destroy()
			end

			player.Character.AliveData.Cutscene.Value = true
			--player.Character.AliveData.ForceAction.Value = true
			ToolManager.ClearWeapons(player)
			-- Retires the outgoing character's Mode timer as well as clearing the
			-- flags. Setting Mode.Value/ModeBar inline (as this did) left that
			-- coroutine alive: it would wake mid-switch and run deactivateMode
			-- against the character being switched TO, interleaving a second
			-- ClearWeapons/Unequip/Equip with this handler's own.
			clearModeState(player)
			player.PlayerData.PlayerInfo.SelectedCharacter.Value = data

			CharacterManager[data](player)
			player.Character.Humanoid.MaxHealth = 200
			player.Character.Humanoid.Health = 200
			player.Character.AliveData.BlockVolume.Value = player.Character.AliveData.MaxBlockVolume.Value

			CharacterHandlerEvent:FireClient(player, "New Character")
			GripCarryRagdollManager.spawn(player.Character)
			--GripCarryRagdollManager.spawn(player.Character)
			ToolManager.Unequip(player, true)
			task.wait(.5)
			ToolManager.Equip(player, true)
			task.wait(.25)
		end)

		-- Fallback: if the weapon/technique rebuild above failed or somehow
		-- left the player with no equipped weapon at all, re-run the SAME
		-- setup function once as a self-heal instead of leaving them stuck
		-- mid-switch with broken abilities and no weapon in hand. Guarded by
		-- pcall too — if even the retry fails there's nothing more to safely
		-- automate, so it just warns for a dev to investigate.
		if not switchOk then
			warn(("[CharacterManager] %s: character switch to %q errored (%s) — attempting self-heal retry."):format(player.Name, tostring(data), tostring(switchErr)))
			local healOk = pcall(function()
				ToolManager.ClearWeapons(player)
				CharacterManager[data](player)
				ToolManager.Equip(player, true)
			end)
			if not healOk then
				warn(("[CharacterManager] %s: self-heal retry for %q also failed — player may be left without a usable weapon."):format(player.Name, tostring(data)))
			end
		end

		-- Always released, success or failure — Cutscene must never stay true
		-- and the lock must never stay held past this handler, or the player
		-- is permanently stuck unable to switch/attack again.
		if player.Character and player.Character:FindFirstChild("AliveData") then
			player.Character.AliveData.Cutscene.Value = false
			player.Character.Humanoid.Health = 199
		end
		switchingCharacter[player] = nil
		--player.Character.AliveData.ForceAction.Value = false
		--ToolManager.Equip(player)
		--if data2 == "Respawned" then
		--	--PlayerRespawnEvent:FireClient(player, "Respawn")
		--	--FinishedLoadingEvent:FireClient(playerObject, "Respawned")
		--end
	else
		-- Mode Activation
		local AliveData = player.Character:FindFirstChild("AliveData")
		if player.PlayerData.PlayerInfo.ModeBar.Value <= 350 or AliveData.SkillActive.Value == true or AliveData.Dying.Value == true or AliveData.Dazed.Value == true or AliveData.Ragdoll.Value or AliveData.Stun.Value or AliveData.Cutscene.Value or AliveData.ForceAction.Value then return false end

		local modeFnName = player.PlayerData.PlayerInfo.SelectedCharacter.Value .. "Mode"
		if typeof(CharacterManager[modeFnName]) ~= "function" then
			warn(("[CharacterManager] %s: no Mode function %q for the current character — ignoring Mode activation."):format(player.Name, modeFnName))
			return false
		end

		CharacterHandlerEvent:FireClient(player, "Activate Mode")
		CharacterManager[modeFnName](player)

		player.PlayerData.PlayerInfo.Mode.Value = true
		player.PlayerData.PlayerInfo.ModeBar.Value = 350
		player.Character.Humanoid.MaxHealth = 250
		player.Character.Humanoid.Health = math.clamp(player.Character.Humanoid.Health + 75, 0, 250)
		player.Character.AliveData.BlockVolume.Value = player.Character.AliveData.MaxBlockVolume.Value

		task.spawn(function()
			startModeTimer(player, 90) -- 2 minutes
		end)
	end
end)

-- 🔹 Bindable Event: CharacterHandlerEventBindable
CharacterHandlerEventBindable.Event:Connect(function(player, dataType, data, data2)
	print(player, ", ", dataType, ", ", data)

	if dataType == "Character" then
		if CombatManager.inCombat[player.Character] then
			print("Player Timer, ", CombatManager.inCombat[player.Character])
			CharacterHandlerEvent:FireClient(player, "In Combat", CombatManager.inCombat[player.Character])
			return
		end

		player.Character.AliveData.ForceAction.Value = true

		-- Switching characters
		if player.Character:FindFirstChild("DeadEnd Headband", true) then
			player.Character:FindFirstChild("DeadEnd Headband", true):Destroy()
		end

		ToolManager.ClearWeapons(player)

		-- This bindable's "Character" branch only ever runs from Ragdoll.Respawn
		-- (the death->respawn pipeline) — never from a voluntary character switch,
		-- which goes through the separate CharacterHandlerEvent RemoteEvent handler
		-- instead. So it's safe to only reset Mode/ModeBar here if they were
		-- actually in Mode; otherwise this unconditionally wiped ModeBar's charge
		-- progress on every single respawn, even for a death that had nothing to
		-- do with Mode.
		if player.PlayerData.PlayerInfo.Mode.Value then
			clearModeState(player)
		end
		-- Guard against an unrecognized character name reaching here from
		-- whichever caller fired this bindable (PlayerJoin's
		-- FinishedLoadingEvent handler already validates its own value
		-- before firing, but Ragdoll.Respawn may not) — same "attempt to
		-- call a nil value" crash class as the other CharacterManager[name]
		-- call sites in this file.
		if typeof(CharacterManager[data]) ~= "function" then
			warn(("[CharacterManager] %s: respawn requested unrecognized character %q — falling back to MadDog."):format(player.Name, tostring(data)))
			data = "MadDog"
		end

		player.PlayerData.PlayerInfo.SelectedCharacter.Value = data

		CharacterManager[data](player)
		player.Character.Humanoid.MaxHealth = 200
		player.Character.Humanoid.Health = 200

		player.Character.AliveData.BlockVolume.Value = player.Character.AliveData.MaxBlockVolume.Value

		CharacterHandlerEvent:FireClient(player, "New Character")
		GripCarryRagdollManager.spawn(player.Character)
		--GripCarryRagdollManager.spawn(player.Character)
		ToolManager.Unequip(player, true)
		task.wait(.5)
		ToolManager.Equip(player, true)
		--ToolManager.Equip(player)

		if data2 == "Respawned" then
			print("Respawned reached charactermanager")
			PlayerRespawnEvent:FireClient(player, "Respawn")
			--FinishedLoadingEvent:FireClient(player, "Respawned")
		end
		player.Character.AliveData.ForceAction.Value = false
	elseif dataType == "Respawn" then
		CharacterManager.Respawn(player)
	elseif dataType == "Dummy" then
		ToolManager.NewWeaponDummy(player, "Nobels Short Sword", "RightHand")
		ToolManager.EquipDummy(player)
		--CharacterManager[data](player)
		player.Humanoid.MaxHealth = 2000
		player.Humanoid.Health = 2000
	else
		-- Mode Activation
		local AliveData = player.Character:FindFirstChild("AliveData")
		if player.PlayerData.PlayerInfo.ModeBar.Value <= 350 or AliveData.SkillActive.Value == true or AliveData.Dying.Value == true or AliveData.Dazed.Value == true or AliveData.Ragdoll.Value or AliveData.Stun.Value or AliveData.Cutscene.Value or AliveData.ForceAction.Value then return false end
		CharacterHandlerEvent:FireClient(player, "Activate Mode")
		--CharacterManager[player.PlayerData.PlayerInfo.SelectedCharacter.Value .. "Mode"](player)

		player.PlayerData.PlayerInfo.Mode.Value = true
		player.PlayerData.PlayerInfo.ModeBar.Value = 350
		player.Character.Humanoid.MaxHealth = 250
		player.Character.Humanoid.Health = math.clamp(player.Character.Humanoid.Health + 75, 0, 250)
		player.Character.AliveData.BlockVolume.Value = player.Character.AliveData.MaxBlockVolume.Value

		task.spawn(function()
			startModeTimer(player, 90) -- 2 minutes
		end)
	end
end)

--[[
function CharacterManager.Respawn(player : Player)
	player.PlayerData.PlayerInfo.ModeBar.Value = 0
	
	player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
	player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"
	player.Character.Humanoid.MaxHealth = 200
	player.Character.Humanoid.Health = 200
	
	CharacterHandlerEvent:FireClient(player, "Respawn")
end
]]

--[[
CharacterHandlerEvent.OnServerEvent:Connect(function(player, dataType, data)
	print(player, ", ", dataType, ", ", data)
	if dataType == "Character" then --Selecting new character
		ToolManager.ClearWeapons(player)
		player.PlayerData.PlayerInfo.ModeBar.Value = 0
		player.PlayerData.PlayerInfo.SelectedCharacter.Value = data
		player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
		player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"
		--if data == "FallenNobel" or data == "LoneArcher" then end
		CharacterManager[data] (player)
		player.Character.Humanoid.MaxHealth = 200
		player.Character.Humanoid.Health = 200
		player.PlayerData.PlayerInfo.Mode.Value = false
		CharacterHandlerEvent:FireClient(player, "New Character")
	else -- Mode
		if player.PlayerData.PlayerInfo.ModeBar.Value <= 450 then return false end
		
		CharacterHandlerEvent:FireClient(player, "Activate Mode")
		CharacterManager[player.PlayerData.PlayerInfo.SelectedCharacter.Value .. "Mode"] (player)
		player.PlayerData.PlayerInfo.Mode.Value = true
		player.PlayerData.PlayerInfo.ModeBar.Value = 450
		player.Character.Humanoid.MaxHealth = 350
		player.Character.Humanoid.Health = 350
		--CharacterManager[data] (player)
	end
end)

CharacterHandlerEventBindable.Event:Connect(function(player, dataType, data)
	print(player, ", ", dataType, ", ", data)
	if dataType == "Character" then --Selecting new character
		ToolManager.ClearWeapons(player)
		player.PlayerData.PlayerInfo.ModeBar.Value = 0
		player.PlayerData.PlayerInfo.SelectedCharacter.Value = data
		player.PlayerData.Techniques.TechniqueSlot4.Value = "nil"
		player.PlayerData.Techniques.TechniqueSlot5.Value = "nil"
		--if data == "FallenNobel" or data == "LoneArcher" then end
		CharacterManager[data] (player)
		player.Character.Humanoid.MaxHealth = 200
		player.Character.Humanoid.Health = 200
		player.PlayerData.PlayerInfo.Mode.Value = false
		CharacterHandlerEvent:FireClient(player, "New Character")
	else -- Mode
		if player.PlayerData.PlayerInfo.ModeBar.Value <= 450 then return false end
		
		CharacterHandlerEvent:FireClient(player, "Activate Mode")
		CharacterManager[player.PlayerData.PlayerInfo.SelectedCharacter.Value .. "Mode"] (player)
		player.PlayerData.PlayerInfo.Mode.Value = true
		player.PlayerData.PlayerInfo.ModeBar.Value = 450
		player.Character.Humanoid.MaxHealth = 350
		player.Character.Humanoid.Health = 350
		
		task.spawn(function()
			task.wait(1)
			
			player.PlayerData.PlayerInfo.ModeBar.Value = 0
		end)
		
		--CharacterManager[data] (player)
	end
end)
]]

return CharacterManager
