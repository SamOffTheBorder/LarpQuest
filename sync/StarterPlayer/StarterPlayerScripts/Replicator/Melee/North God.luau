local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local player = game.Players.LocalPlayer

local Assets = RS.Assets
local StatusEffectsAssets = RS.Assets.StatusEffects
local ItemsFolder = RS.Items
local ItemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local AnimationsFolder = RS.Animations

local SFX = {
	ThrustBarrage = "rbxassetid://99402606570008",
	Dash = "rbxassetid://83935395355069",
	SpearThrustStab = "rbxassetid://137923763188117",
	Swing1 = "rbxassetid://17593055176",
	Swing2 = "rbxassetid://17593055698",
	Vanish = "rbxassetid://116195231630797",
	WallCrash = "rbxassetid://96522648016298",
	FallThud1 = "rbxassetid://95738319408450",
	FallThud2 = "rbxassetid://110181006645489",
	SoulPiercer = "rbxassetid://95510042782850",
}

local VFX = {
	Dummy = Assets.General.Dummy,
	Tool = Assets.General.Tool,
	SuperdsCurseGui = StatusEffectsAssets.SuperdsCurseGui,
	MirrageDanceImpale = Assets.Melee.Techniques.MirrageDanceImpale,
	BlastAway = Assets.General.BlastAway,

}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .8
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 125

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local function deepClone(original)
	local clone = original:Clone()

	-- Clone all children recursively
	for _, child in ipairs(original:GetChildren()) do
		--if child:IsA("Texture") then
		local textureClone = child:Clone()
		textureClone.Parent = clone:FindFirstChild(child.Parent.Name) or clone
		--end
	end

	return clone
end

local NorthGodModule = {}

function NorthGodModule.ThrowingSword(Properties)

end

-- Paul's Mode [R]. VFX/SFX only — all authority (throws, returns, damage,
-- cooldown) is server-side in CombatHandler/Paul/Dual Sword Toss.luau.
-- status 1 = first throw (off-hand Magic Sword)
-- status 2 = second throw (main-hand Short Sword, QTE-gated)
-- status 3 = a blade returning to hand
function NorthGodModule.DualSwordToss(Properties)
	if Properties.status == 1 then

	elseif Properties.status == 2 then

	elseif Properties.status == 3 then

	end
end

-- Warning cue for the counter-bait charge window: the same Vanish SFX fired
-- 3x back-to-back (0.05s apart) instead of once, so it reads as a distinct
-- "don't hit me" alarm rather than a normal one-shot sound.
function NorthGodModule.DazedFeintWarning(Properties)
	for i = 1, 3 do
		local Sound = SoundTemplate:Clone()
		Sound.SoundId = SFX.Vanish
		Sound.Parent = Properties.character.HumanoidRootPart
		Sound.Volume = .75
		playSFX(Sound)

		Debris:AddItem(Sound, 2)

		if i < 3 then
			task.wait(.1)
		end
	end
end

function NorthGodModule.DazedFeint(Properties)
	--Properties.character.HumanoidRootPart.Head.Sleep.Enabled = true
	Properties.character.Head.Head.Sleep.Enabled = true
	task.wait(2)
	Properties.character.Head.Head.Sleep.Enabled = false
end

function NorthGodModule.MirageDance(Properties)
	print("Mirage Dance Start")
	print("Props: ", Properties)
	if Properties.status == 1 then
		local weaponType : string = ItemsFolder[Properties.weapon].Stats.WeaponType.Value
		local SpearM1s = AnimationsFolder.Melee[weaponType]:GetChildren()

		-- Configuration
		local numberOfClones = #SpearM1s -- One clone per animation
		local clones = {}
		local animationTracks = {}
		local transparencyTweens = {}

		-- Create clones and set up animations
		for i = 1, numberOfClones do
			-- Clone the character
			local clone = VFX.Dummy:Clone()
			clone.Name = Properties.character.Name .. "_MirageDanceClone_" .. i
			clone.Parent = workspace.FX

			local humanoid = clone:FindFirstChild("Humanoid")
			if humanoid then
				local targetPlayer = Players:GetPlayerFromCharacter(Properties.character)
				if targetPlayer then
					local success, description = pcall(function()
						return Players:GetHumanoidDescriptionFromUserId(targetPlayer.UserId)
					end)
					if success and description then
						-- Disable scaling changes to keep dummy proportions
						description.HeightScale = 1
						description.WidthScale = 1
						description.DepthScale = 1
						description.HeadScale = 1
						description.ProportionScale = 0  -- R15 style: 0 = blocky
						description.BodyTypeScale = 0    -- R15 style: 0 = classic body
						-- Apply everything else (clothes, accessories, etc.)
						humanoid:ApplyDescription(description)
						humanoid.RigType = Enum.HumanoidRigType.R15
					else
						warn("Failed to get HumanoidDescription for", targetPlayer.Name)
					end
				end
			end

			local weaponClone = ItemsFolder:FindFirstChild(Properties.weapon):Clone()
			weaponClone.Name = Properties.character.Name .. "_MirageDanceClone_VFX"
			weaponClone.Parent = clone.RightHand
			weaponClone.CFrame = clone.RightHand.CFrame

			--
			-- Create Motor6D instead of using attachments and weld
			local m6d = Instance.new("Motor6D")
			m6d.Name = "MirageDanceWeaponMotor"
			m6d.Part0 = clone.RightHand  -- The hand part that should hold the weapon
			m6d.Part1 = weaponClone

			-- Try to get grip data from your item system, or use defaults
			local gripData = ItemIndex.Index[Properties.weapon].gripData

			-- Set the C1 property for the weapon offset relative to the hand
			m6d.C1 = CFrame.new(gripData.PosX or 0, gripData.PosY or 0, gripData.PosZ or 0) * 
				CFrame.Angles(
					math.rad(gripData.RotX or 0), 
					math.rad(gripData.RotY or 0), 
					math.rad(gripData.RotZ or 0)
				)

			m6d.Parent = weaponClone
			weaponClone.Parent = clone

			--[[
			
			local handAttachment = clone.RightHand:FindFirstChild("RightGripAttachment")
			if not handAttachment then
				handAttachment = Instance.new("Attachment")
				handAttachment.Name = "RightGripAttachment"
				handAttachment.Parent = clone.RightHand
			end
			
			local gripAttachment = weaponClone:FindFirstChild("GripPoint")
			if not gripAttachment then
				gripAttachment = Instance.new("Attachment")
				gripAttachment.Name = "GripPoint"
				gripAttachment.Parent = weaponClone
			end
			
			-- Align with a Weld using attachments
			local weld = Instance.new("Weld")
			weld.Name = "MirageDanceClone_Weld"
			weld.Part0 = handAttachment.Parent
			weld.Part1 = gripAttachment.Parent
			weld.C0 = handAttachment.CFrame
			weld.C1 = gripAttachment.CFrame
			weld.Parent = clone.RightHand
			
			]]

			-- Position clones in a circle around the target
			local angle = (i - 1) * (360 / numberOfClones)
			local radians = math.rad(angle)
			local radius = 6 -- Distance from target
			local offset = Vector3.new(
				math.cos(radians) * radius,
				0,
				math.sin(radians) * radius
			)

			-- Position clone around target and make it face the target
			local targetPosition = Properties.target.HumanoidRootPart.Position
			local clonePosition = targetPosition + offset
			clone.HumanoidRootPart.CFrame = CFrame.lookAt(clonePosition, targetPosition)

			-- Make clone non-collidable
			for _, part in pairs(clone:GetDescendants()) do
				if part:IsA("BasePart") then
					part.CanCollide = false
					part.CanTouch = false
				end
			end

			-- Set up animation
			local animator = clone.Humanoid:FindFirstChild("Animator")
			if animator and SpearM1s[i] then
				local animationTrack = animator:LoadAnimation(SpearM1s[i])
				animationTrack.Looped = true
				animationTrack:Play()

				local soundClone = SoundTemplate:Clone()
				soundClone.Parent = clone.HumanoidRootPart
				soundClone.Name = "VanishSFX"
				soundClone.Volume = 1
				soundClone.SoundId = SFX.Vanish

				animationTrack.DidLoop:Connect(function()
					if soundClone and soundClone.Parent then
						if math.random(1,5) > 2 then
							playSFX(soundClone)
						end
					end
				end)

				-- Store references
				animationTracks[i] = animationTrack
			end

			-- Set up transparency tween with random duration and delay
			local randomDuration = math.random(40, 70) / 100 -- Random duration between 0.8 and 1.5 seconds
			local randomDelay = math.random(50, 75) / 100 -- Random delay between 0 and 1 second

			local transparencyInfo = TweenInfo.new(
				randomDuration,
				Enum.EasingStyle.Sine,
				Enum.EasingDirection.InOut,
				-1, -- Repeat count (-1 for infinite)
				true -- Reverses
			)

			-- Set initial transparency
			for _, part in pairs(clone:GetDescendants()) do
				if (part:IsA("BasePart") and part.Name ~= "HumanoidRootPart" and part.Name ~= "HB" and part.Name ~= "GripPoint") or part:IsA("Decal") then
					part.Transparency = 0
				end
			end

			local function updateClonePosition()
				if not clone or not clone.Parent or not Properties.target or not Properties.target.Parent then
					return
				end

				local targetHRP = Properties.target:FindFirstChild("HumanoidRootPart")
				if not targetHRP then return end

				-- Maintain relative position while facing target
				local targetPos = targetHRP.Position
				clone.HumanoidRootPart.CFrame = CFrame.lookAt(
					targetPos + offset,
					targetPos
				)
			end

			task.spawn(function()
				while clone and clone.Parent and Properties.target and Properties.target.Parent do
					updateClonePosition()
					task.wait(0.25) -- Update every 0.1 seconds
				end
			end)

			-- Create transparency tween for all parts with random delay
			task.spawn(function()
				task.wait(randomDelay) -- Wait random amount before starting tween
				for _, part in pairs(clone:GetDescendants()) do
					if (part:IsA("BasePart") and part.Name ~= "HumanoidRootPart" and part.Name ~= "HB" and part.Name ~= "GripPoint") or part:IsA("Decal") then
						local tween = TS:Create(part, transparencyInfo, {Transparency = 1})

						tween:Play()
						table.insert(transparencyTweens, tween)
					end
				end
			end)

			clones[i] = clone
		end

		-- Clean up after some time (adjust as needed)
		task.spawn(function()
			task.wait(3.5) -- Duration of the effect
			-- Stop all animations and tweens
			for _, track in pairs(animationTracks) do
				if track then
					track:Stop()
				end
			end

			for _, tween in pairs(transparencyTweens) do
				if tween then
					tween:Cancel()
				end
			end

			-- Remove clones
			for _, clone in pairs(clones) do
				if clone and clone.Parent then
					clone:Destroy()
				end
			end
		end)
		---------------------------------------------------------------------------------------
		--if Properties.character ~= player.Character then

		if Properties.character == player.Character then
			local cloneGUI = deepClone(VFX.SuperdsCurseGui)
			cloneGUI.Parent = player.Character.HumanoidRootPart
			task.spawn(function()
				task.wait(4.5)
				cloneGUI:Destroy()
			end)
		end

		local charParts = {}

		-- Collect all BaseParts in the character
		for _, part in ipairs(Properties.character:GetDescendants()) do
			if part:IsA("BasePart") or part:IsA("Decal") then
				table.insert(charParts, part)
			end
		end

		-- Store original transparency values for restoration
		local originalTransparency = {}
		for _, part in ipairs(charParts) do
			originalTransparency[part] = part.Transparency
		end

		-- Create individual tweens for each part (more efficient than one tween per part)
		local fadeOutTweens = {}
		for _, part in ipairs(charParts) do
			local tween = TS:Create(part, TweenInfo.new(0.125), {Transparency = 1})
			table.insert(fadeOutTweens, tween)
			tween:Play()
		end

		-- Restore visibility after effect duration
		task.spawn(function()

			task.wait(3) -- Match your clone duration

			local sound = SoundTemplate:Clone()
			sound.Parent = Properties.character.HumanoidRootPart
			sound.SoundId = SFX.Dash
			sound.Volume = .5
			playSFX(sound)
			-- Fade back in

			local fadeInTweens = {}
			for _, part in ipairs(charParts) do
				if part and part.Parent and part.Name ~= "GripPoint" then  -- Check if part still exists
					local tween = TS:Create(part, TweenInfo.new(.75), 
						{Transparency = originalTransparency[part]})
					table.insert(fadeInTweens, tween)
					tween:Play()
				end
			end

			Debris:AddItem(sound, 2)
		end)
		--end
	elseif Properties.status == 2 then
		local Sound = SoundTemplate:Clone()
		Sound.Parent = Properties.target.HumanoidRootPart
		Sound.SoundId = SFX.SpearThrustStab
		Sound.Volume = 1
		playSFX(Sound)

		Debris:AddItem(Sound, 4)

		local MirrageDanceImpaleVFX = VFX.MirrageDanceImpale:Clone()
		MirrageDanceImpaleVFX.Parent = workspace.FX

		local weld = Instance.new("Weld")
		weld.Parent = MirrageDanceImpaleVFX
		weld.Part1 = MirrageDanceImpaleVFX
		weld.Part0 = Properties.target.HumanoidRootPart

		print(MirrageDanceImpaleVFX, " VFX!!!!!!!!!!!")

		MirrageDanceImpaleVFX.Pierce.BloodMist:Emit(20)
		MirrageDanceImpaleVFX.Pierce.BloodDrops:Emit(20)
		MirrageDanceImpaleVFX.Pierce.BloodSpread:Emit(1)

		Debris:AddItem(MirrageDanceImpaleVFX, 10)
	end
end

function NorthGodModule.SoulPiercer(Properties)
	if not Properties.active then
		if Properties.status == 1 then --User of SoulPiercer
			local Sound = SoundTemplate:Clone()
			Sound.SoundId = SFX.SoulPiercer
			Sound.Parent = Properties.character.HumanoidRootPart
			playSFX(Sound)

			Debris:AddItem(Sound, 5)
		elseif Properties.status == 2 then
			--task.wait(.2)
			local Sound = SoundTemplate:Clone()
			Sound.Volume = 1.5
			Sound.SoundId = SFX["FallThud"..tostring(math.random(1,2))]
			Sound.Parent = Properties.character.HumanoidRootPart
			playSFX(Sound)

			Debris:AddItem(Sound, 3)
		end
	else
		if Properties.status == 3 then
			local Sound = SoundTemplate:Clone()
			Sound.SoundId = SFX.WallCrash
			Sound.Parent = Properties.character.HumanoidRootPart
			playSFX(Sound)

			Debris:AddItem(Sound, 5)
		elseif Properties.status == 4 then
			local targetPos = Properties.target.HumanoidRootPart.Position
			local originPos = Properties.character.HumanoidRootPart.Position -- Where the blast came from

			local BlastAway = VFX.BlastAway:Clone()
			BlastAway.Anchored = true
			BlastAway.CFrame = CFrame.lookAt(targetPos, originPos) * CFrame.Angles(0, math.rad(180), 0)
			BlastAway.Parent = workspace.FX

			BlastAway.Main.Circles:Emit(BlastAway.Main.Circles:GetAttribute("EmitCount"))
			BlastAway.A.Gas:Emit(BlastAway.A.Gas:GetAttribute("EmitCount"))
			BlastAway.Lines:Emit(BlastAway.Lines:GetAttribute("EmitCount"))
			print("BLAST AWAY PART: ", BlastAway)
			Debris:AddItem(BlastAway, 3)
		end
	end
end

return NorthGodModule
