local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local StarterGui = game:GetService("StarterGui")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local ToolHandlerServer = RS.Events.ToolHandlerServer

local player = game.Players.LocalPlayer
local camera = workspace.Camera

local Assets = RS.Assets
local UI = RS.UI

local SFX = {
	Disarm = "rbxassetid://101388229042537",
	Leap = "rbxassetid://83935395355069",
	LOSTechnique = "rbxassetid://102905125335823",
	BSStab = "rbxassetid://137923763188117",
	DashV1 = "rbxassetid://109241190013746",
	
	SwowrdKingsTempest = "rbxassetid://118267008393510",
	GroundStomp = "rbxassetid://111039269897675",
	TeleportWhoosh = "rbxassetid://114001514277369",
	SwordPulloutEcho = "rbxassetid://79335618878392",
	HeavySlash = "rbxassetid://140405546261079",
	
	LSOLSpectrum = "rbxassetid://82252261207107",
	LSOLTeleport = "rbxassetid://82668611103030",
	LSOLDebrie = "rbxassetid://114412092367725",
	
	--Initial Strike
	InitialStrikeDash = "rbxassetid://114584844461588",
	InitialStrikeSwing = "rbxassetid://17593056630",
}

local VFX = {
	BlackRedOutline = Assets.General.BlackRedOutline,
	BlackBlueOutline = Assets.General.BlackBlueOutline,
	WarnOutline = Assets.General.WarnOutline,
	VFXParts = Assets.Melee.Techniques.VFXParts,
	TechniqueVFX = Assets.Melee.Techniques,
	BlackFrame = UI.General.BlackFrame,
	LoLFlashStep = Assets.Melee.Techniques.LoLFlashStep,
	SlashHitEffect = Assets.Melee.Techniques.SlashHitEffect,
	SwordKingsTempest = Assets.Melee.Techniques.SwordKingsTempest,
	BlastAway = Assets.General.BlastAway,
	LSOS = Assets.Melee.Techniques.LSOS,
	BloodSlashUpper = Assets.Melee.Techniques.BloodSlashMainUpper,
	BloodSlashLower = Assets.Melee.Techniques.BloodSlashMainLower,
	MirrageDanceImpale = Assets.Melee.Techniques.MirrageDanceImpale,
	LightReversal = Assets.Melee.Techniques.LightReversal,
	LightReversalAura = Assets.Mode.RedMonsterAura,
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

local pinpoint = Instance.new("Part")
pinpoint.CanCollide = false
pinpoint.CanTouch = false
pinpoint.Anchored = true
pinpoint.Transparency = 1

local SwordGodModule = {}

-- Store partTabs per character to avoid conflicts between multiple simultaneous activations
local characterPartTabs = {}

-- Tracks the exact LightReversal aura instance per character. Looking it up by
-- name (FindFirstChild) breaks if the ability re-triggers before the previous
-- End arrives: two identically-named clones can exist at once, and End can only
-- ever destroy one of them via FindFirstChild, leaving the other stuck showing
-- until its own Debris timer eventually catches it.
local activeLightReversalAuras = {}

function SwordGodModule.smoothCameraTransition(character, transitionTime)
	if character ~= player.Character then return end

	local transitionTime = transitionTime or 0.8

	-- Store original camera state
	local originalCameraType = camera.CameraType
	local originalCameraSubject = camera.CameraSubject

	-- Ensure camera is in scriptable mode for smooth control
	camera.CameraType = Enum.CameraType.Scriptable

	-- Calculate target camera position based on character's current direction
	local characterCFrame = character.HumanoidRootPart.CFrame
	local characterLookVector = characterCFrame.LookVector
	local characterPosition = characterCFrame.Position

	-- Standard third-person camera offset
	local cameraOffset = Vector3.new(0, 5, 12) -- Height and distance
	local targetPosition = characterPosition - characterLookVector * cameraOffset.Z + Vector3.new(0, cameraOffset.Y, 0)

	-- Create target CFrame looking at character
	local targetCFrame = CFrame.new(targetPosition, characterPosition)

	-- Smooth tween to target position
	local tweenInfo = TweenInfo.new(
		transitionTime,
		Enum.EasingStyle.Exponential,
		Enum.EasingDirection.Out,
		0, false, 0
	)

	local tween = TS:Create(camera, tweenInfo, {CFrame = targetCFrame})
	tween:Play()

	-- Restore normal camera after transition
	tween.Completed:Connect(function()
		camera.CameraType = Enum.CameraType.Custom
		camera.CameraSubject = originalCameraSubject
	end)

	return tween
end

function SwordGodModule.LongswordOfSilence(Properties)
	if not Properties.active then
		if Properties.status == -1 then
			task.wait(.1)
			local Sound = SoundTemplate:Clone()
			Sound.Volume = .6
			Sound.Parent = Properties.character.LowerTorso

			Sound.SoundId = SFX.GroundStomp
			playSFX(Sound)

			Properties.character.UpperTorso.Bottom:FindFirstChild("Dust"):Emit(40)

			Debris:AddItem(Sound, 3)
		elseif Properties.status == 0 then
			local Sound = SoundTemplate:Clone()
			Sound.Volume = 1
			Sound.Parent = Properties.character.LowerTorso

			Sound.SoundId = SFX.Leap
			playSFX(Sound)

			local BlastAway = VFX.BlastAway:Clone()
			BlastAway.Anchored = true
			BlastAway.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -2)
			BlastAway.Parent = workspace.FX

			BlastAway.Main.Circles:Emit(BlastAway.Main.Circles:GetAttribute("EmitCount"))
			BlastAway.A.Gas:Emit(BlastAway.A.Gas:GetAttribute("EmitCount"))
			BlastAway.Lines:Emit(BlastAway.Lines:GetAttribute("EmitCount"))
			Debris:AddItem(BlastAway, 3)

			Debris:AddItem(Sound, 3)
			if Properties.character == player.Character then
				GeneralFunctions.FOVChanger(200, 1)
			end

			for i, v in ipairs(Properties.character:FindFirstChild("Single Edge Falchion"):GetChildren()) do
				if v:IsA("Trail") then
					v.Enabled = true
				end
			end
		end
	else
		if Properties.status == 1 then
			if Properties.character == player.Character then
				GeneralFunctions.FOVChanger(70, .5)
			end
			for i, v in ipairs(Properties.character:FindFirstChild("Single Edge Falchion"):GetChildren()) do
				if v:IsA("Trail") then
					v.Enabled = false
				end
			end
		elseif Properties.status == 2 then --Start Blood Work
			--Start playing sound; Camera work too, but only between the target and the user
			if Properties.character == player.Character or Properties.target == player.Character then
				GeneralFunctions.moduleSettings.fovCancel = true
				camera.FieldOfView = 70
				GeneralFunctions.simpleCutscene({
					cutsceneName = "Longsword of Silence",
					focusPoint = Properties.character.HumanoidRootPart,
					--inversed = true,
				})
			end

			-- V Handles the inner bloody Torso V

			print("SwordGod LSOS Props: ", Properties)
			if Properties.killed then
				local BloodSlashUpperClone, BloodSlashLowerClone = VFX.BloodSlashUpper:Clone(), VFX.BloodSlashLower:Clone()

				for i, v in ipairs(BloodSlashUpperClone:GetDescendants()) do
					if v:IsA("ParticleEmitter") then
						v.Enabled = true
					end
				end

				for i, v in ipairs(BloodSlashLowerClone:GetDescendants()) do
					if v:IsA("ParticleEmitter") then
						v.Enabled = true
					end
				end

				BloodSlashUpperClone.Parent, BloodSlashLowerClone.Parent = Properties.target.UpperTorso, Properties.target.LowerTorso

				local LSOSClone = VFX.LSOS:Clone()
				local weld = Instance.new("Weld")
				weld.Name = "LSOS Blood Weld"
				weld.Part0 = LSOSClone
				weld.Part1 = Properties.target.HumanoidRootPart
				weld.C0 = CFrame.new(-0.75, 0.6, 0.5)

				local targetVector = Vector3.new(.75, .6, .5)

				local tweenInfo = TweenInfo.new(
					1, -- duration
					Enum.EasingStyle.Quad,
					Enum.EasingDirection.Out
				)

				local weldTween = TS:Create(
					weld,
					tweenInfo,
					{ C0 = CFrame.new(targetVector) }
				)

				LSOSClone.Parent = Properties.target
				weld.Parent = LSOSClone

				weldTween:Play()

				weldTween.Completed:Connect(function()
					LSOSClone:Destroy()
				end)
			end
			task.wait(.2)
			local Sound = SoundTemplate:Clone()
			Sound.Parent = Properties.character.HumanoidRootPart

			Sound.SoundId = SFX.LOSTechnique
			playSFX(Sound)

			Debris:AddItem(Sound, 3)
		elseif Properties.status == 0 then
			-- V Handles the inner bloody Torso V

			print("SwordGod LSOS Props: ", Properties)

			local BloodSlashUpperClone, BloodSlashLowerClone = VFX.BloodSlashUpper:Clone(), VFX.BloodSlashLower:Clone()

			for i, v in ipairs(BloodSlashUpperClone:GetDescendants()) do
				if v:IsA("ParticleEmitter") then
					v.Enabled = true
				end
			end

			for i, v in ipairs(BloodSlashLowerClone:GetDescendants()) do
				if v:IsA("ParticleEmitter") then
					v.Enabled = true
				end
			end

			BloodSlashUpperClone.Parent, BloodSlashLowerClone.Parent = Properties.target.UpperTorso, Properties.target.LowerTorso

			local LSOSClone = VFX.LSOS:Clone()
			local weld = Instance.new("Weld")
			weld.Name = "LSOS Blood Weld"
			weld.Part0 = LSOSClone
			weld.Part1 = Properties.target.HumanoidRootPart
			weld.C0 = CFrame.new(-0.75, 0.6, 0.5)

			local targetVector = Vector3.new(.75, .6, .5)

			local tweenInfo = TweenInfo.new(
				10, -- duration
				Enum.EasingStyle.Quad,
				Enum.EasingDirection.Out
			)

			local weldTween = TS:Create(
				weld,
				tweenInfo,
				{ C0 = CFrame.new(targetVector) }
			)

			LSOSClone.Parent = Properties.target
			weld.Parent = LSOSClone

			weldTween:Play()

			weldTween.Completed:Connect(function()
				LSOSClone:Destroy()
			end)
		elseif Properties.status == 3 then --End Blood Work

			if Properties.killed then
				local BloodSlashUpperClone, BloodSlashLowerClone = Properties.target.UpperTorso:FindFirstChild("BloodSlashMainUper"), Properties.target.LowerTorso:FindFirstChild("BloodSlashMainLower")
				Debris:AddItem(BloodSlashUpperClone, 10)
				Debris:AddItem(BloodSlashLowerClone, 10)
			end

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

function SwordGodModule.LongswordOfSilenceFirstHit(Properties)
	if Properties.status == 1 then
		local Sound = SoundTemplate:Clone()
		Sound.Parent = Properties.character.LowerTorso

		Sound.SoundId = SFX.Leap
		playSFX(Sound)

		Debris:AddItem(Sound, 3)
		--if Properties.character == player.Character then
		--	GeneralFunctions.FOVChanger(200, 1)
		--end
		for i, v in ipairs(Properties.character:FindFirstChild("Single Edge Falchion"):GetChildren()) do
			if v:IsA("Trail") then
				v.Enabled = true
			end
		end
	else
		--Start playing sound; Camera work too, but only between the target and the user
		if Properties.character == player.Character or Properties.target == player.Character then
			GeneralFunctions.moduleSettings.fovCancel = true
			camera.FieldOfView = 70
			GeneralFunctions.simpleCutscene({
				cutsceneName = "Longsword of Silence",
				focusPoint = Properties.character.HumanoidRootPart,
				--inversed = true,
			})
		end
		task.wait(.2)
		local Sound = SoundTemplate:Clone()
		Sound.Parent = Properties.character.HumanoidRootPart

		Sound.SoundId = SFX.LOSTechnique
		playSFX(Sound)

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
		Debris:AddItem(BlastAway, 30)
		Debris:AddItem(Sound, 3)
	end
end

function SwordGodModule.LongswordOfSilenceReg(Properties)
	if Properties.character == player.Character then
		GeneralFunctions.FOVChanger(30, .5)
	end
	for i, v in ipairs(Properties.character:FindFirstChild("Single Edge Falchion"):GetChildren()) do
		if v:IsA("Trail") then
			v.Enabled = false
		end
	end
end

local validR15Parts = {
	["Head"] = true,
	["LeftFoot"] = true,
	["LeftHand"] = true,
	["LeftLowerArm"] = true,
	["LeftLowerLeg"] = true,
	["LeftUpperArm"] = true,
	["LeftUpperLeg"] = true,
	["LowerTorso"] = true,
	["RightFoot"] = true,
	["RightHand"] = true,
	["RightLowerArm"] = true,
	["RightLowerLeg"] = true,
	["RightUpperArm"] = true,
	["RightUpperLeg"] = true,
	["UpperTorso"] = true
}

--[[
function SwordGodModule.SpawnVFXParts(properties)
	if not properties.Position or not properties.LookVector then
		warn("Missing required Position or LookVector property for SpawnVFXParts")
		return {}
	end

	if not properties.Character then
		warn("Missing Character property for SpawnVFXParts")
		return {}
	end

	-- Initialize or clear parts for this specific character
	local characterKey = tostring(properties.Character)
	characterPartTabs[characterKey] = {}

	-- Extract properties with defaults
	local centerPosition = properties.Position
	local lookVector = properties.LookVector
	local rightVector = Vector3.new(0, 1, 0):Cross(lookVector).Unit
	local upVector = lookVector:Cross(rightVector).Unit

	local XSize = properties.XSize or 30
	local ZSize = properties.ZSize or 30
	local flashCount = properties.FlashCount or 12
	local minHeight = properties.MinHeight or 0
	local maxHeight = properties.MaxHeight or 15
	local spawnDelay = properties.SpawnDelay or 0.025

	-- Clone LoLFlashStep
	local LoLFlashStep = VFX.LoLFlashStep:Clone()
	LoLFlashStep.Parent = workspace.FX
	LoLFlashStep.Position = centerPosition

	-- Table to store spawned VFX parts
	local flashParts = {}

	-- Spawn VFX parts in a fan shape facing the look direction
	for i = 1, flashCount do
		local forwardDist = math.random() * XSize
		local horizontalOffset = (math.random() - 0.5) * ZSize
		local verticalOffset = math.random() * (maxHeight - minHeight) + minHeight

		local spawnPosition = centerPosition
			+ lookVector * forwardDist
			+ rightVector * horizontalOffset
			+ upVector * verticalOffset

		local vfxPart = VFX.VFXParts:Clone()
		vfxPart.Parent = workspace.FX or workspace
		vfxPart.Position = spawnPosition
		table.insert(characterPartTabs[characterKey], vfxPart)
		table.insert(flashParts, vfxPart) -- add to flashParts list

		vfxPart.CFrame = CFrame.lookAt(spawnPosition, spawnPosition + lookVector)

		-- Auto-cleanup
		if properties.CleanupTime then
			task.spawn(function()
				task.wait(properties.CleanupTime)
				if vfxPart and vfxPart.Parent then
					vfxPart:Destroy()
				end
			end)
		end

		-- Emit lightning effects
		if vfxPart:FindFirstChild("Lightning1") then vfxPart.Lightning1:Emit(10) end
		if vfxPart:FindFirstChild("Lightning2") then vfxPart.Lightning2:Emit(10) end
		if vfxPart:FindFirstChild("Lightning3") then vfxPart.Lightning3:Emit(30) end

		if spawnDelay > 0 then
			task.wait(spawnDelay)
		end
	end

	-- Sort flash parts by distance from center (closest → farthest)
	table.sort(flashParts, function(a, b)
		return (a.Position - centerPosition).Magnitude < (b.Position - centerPosition).Magnitude
	end)

	-- Tween LoLFlashStep through them in zigzag order
	task.spawn(function()
		local flip = 1
		local offsetMagnitude = 4
		for _, flashPart in ipairs(flashParts) do
			local direction = (flashPart.Position - centerPosition).Unit
			local perp = Vector3.new(direction.Z, 0, -direction.X).Unit
			local targetPos = flashPart.Position + perp * offsetMagnitude * flip
			flip = -flip

			local tween = TS:Create(
				LoLFlashStep,
				TweenInfo.new(0.1, Enum.EasingStyle.Linear),
				{ Position = targetPos }
			)
			tween:Play()
			tween.Completed:Wait()
		end
		LoLFlashStep:Destroy()
	end)

	return characterPartTabs[characterKey]
end
]]

function SwordGodModule.SpawnVFXParts(properties)
	if not properties.Position or not properties.LookVector then
		warn("Missing required Position or LookVector property for SpawnVFXParts")
		return {}
	end

	if not properties.Character then
		warn("Missing Character property for SpawnVFXParts")
		return {}
	end

	-- Initialize or clear parts for this specific character
	local characterKey = tostring(properties.Character)
	characterPartTabs[characterKey] = {}

	-- Extract properties with defaults
	local centerPosition = properties.Position
	local lookVector = properties.LookVector
	local rightVector = Vector3.new(0, 1, 0):Cross(lookVector).Unit
	local upVector = lookVector:Cross(rightVector).Unit

	local XSize = properties.XSize or 30
	local ZSize = properties.ZSize or 30
	local flashCount = properties.FlashCount or 12
	local minHeight = properties.MinHeight or 0
	local maxHeight = properties.MaxHeight or 15
	local spawnDelay = properties.SpawnDelay or 0.025

	-- ⚡ LoLFlashStep Zigzag movement (runs once, not per flash)
	local LoLFlashStep = VFX.LoLFlashStep:Clone()
	LoLFlashStep.Parent = workspace.FX
	LoLFlashStep.Position = centerPosition

	local endPos = centerPosition + lookVector * (XSize * 0.9) -- where dash should end
	local distance = (endPos - centerPosition).Magnitude
	local steps = math.max(4, math.floor(distance / 8))
	local direction = (endPos - centerPosition).Unit
	local perp = Vector3.new(direction.Z, 0, -direction.X).Unit
	local offsetMagnitude = 6
	local flip = 1
	local stepTime = (.825) / steps

	--task.spawn(function()
	for j = 1, steps do
		local alpha = j / steps
		local pointOnLine = centerPosition + direction * (distance * alpha)
		local zigzagOffset = perp * offsetMagnitude * flip
		flip = -flip

		local targetPos = pointOnLine + zigzagOffset

		local tween = TS:Create(
			LoLFlashStep,
			TweenInfo.new(stepTime, Enum.EasingStyle.Linear),
			{ Position = targetPos }
		)
		tween:Play()
		tween.Completed:Connect(function()
			task.wait(.6)
			--print("AAAAAAAAAA")
			LoLFlashStep:Destroy()
		end)
		tween.Completed:Wait()
	end
	--end)

	-- Spawn VFX parts in a fan shape facing the look direction

	for i = 1, flashCount do
		local forwardDist = math.random() * XSize
		local horizontalOffset = (math.random() - 0.5) * ZSize
		local verticalOffset = math.random() * (maxHeight - minHeight) + minHeight

		local spawnPosition = centerPosition 
			+ lookVector * forwardDist 
			+ rightVector * horizontalOffset
			+ upVector * verticalOffset

		local vfxPart = VFX.VFXParts:Clone()
		vfxPart.Parent = workspace.FX or workspace
		vfxPart.Position = spawnPosition
		table.insert(characterPartTabs[characterKey], vfxPart)

		vfxPart.CFrame = CFrame.lookAt(spawnPosition, spawnPosition + lookVector)

		-- Auto-cleanup
		if properties.CleanupTime then
			task.spawn(function()
				task.wait(properties.CleanupTime)
				if vfxPart and vfxPart.Parent then
					vfxPart:Destroy()
				end
				if characterPartTabs[characterKey] then
					for j, part in ipairs(characterPartTabs[characterKey]) do
						if part == vfxPart then
							table.remove(characterPartTabs[characterKey], j)
							break
						end
					end
				end
			end)
		end

		-- Emit lightning effects
		if vfxPart:FindFirstChild("Lightning1") then vfxPart.Lightning1:Emit(10) end
		if vfxPart:FindFirstChild("Lightning2") then vfxPart.Lightning2:Emit(10) end
		if vfxPart:FindFirstChild("Lightning3") then vfxPart.Lightning3:Emit(30) end

		if spawnDelay > 0 then
			task.wait(spawnDelay)
		end
	end

	return characterPartTabs[characterKey]
end


--[[
function SwordGodModule.SpawnVFXParts(properties)
	if not properties.Position or not properties.LookVector then
		warn("Missing required Position or LookVector property for SpawnVFXParts")
		return {}
	end

	if not properties.Character then
		warn("Missing Character property for SpawnVFXParts")
		return {}
	end

	-- Initialize or clear parts for this specific character
	local characterKey = tostring(properties.Character)
	characterPartTabs[characterKey] = {}

	-- Extract properties with defaults
	local centerPosition = properties.Position
	local lookVector = properties.LookVector
	local rightVector = Vector3.new(0, 1, 0):Cross(lookVector).Unit
	local upVector = lookVector:Cross(rightVector).Unit

	local XSize = properties.XSize or 30
	local ZSize = properties.ZSize or 30
	local flashCount = properties.FlashCount or 12
	local minHeight = properties.MinHeight or 0
	local maxHeight = properties.MaxHeight or 15
	local spawnDelay = properties.SpawnDelay or 0.025

	-- Spawn VFX parts in a fan shape facing the look direction
	for i = 1, flashCount do
		-- Generate positions relative to look direction
		local forwardDist = math.random() * XSize
		local horizontalOffset = (math.random() - 0.5) * ZSize
		local verticalOffset = math.random() * (maxHeight - minHeight) + minHeight

		-- Calculate position in world space
		local spawnPosition = centerPosition 
			+ lookVector * forwardDist 
			+ rightVector * horizontalOffset
			+ upVector * verticalOffset

		-- Clone and position the VFX part
		local vfxPart = VFX.VFXParts:Clone()
		vfxPart.Parent = workspace.FX or workspace
		vfxPart.Position = spawnPosition
		table.insert(characterPartTabs[characterKey], vfxPart)

		-- Orient the VFX to face the look direction
		vfxPart.CFrame = CFrame.lookAt(spawnPosition, spawnPosition + lookVector)

		-- Auto-cleanup
		if properties.CleanupTime then
			task.spawn(function()
				task.wait(properties.CleanupTime)
				if vfxPart and vfxPart.Parent then
					vfxPart:Destroy()
				end
				-- Clean up from storage when destroyed
				if characterPartTabs[characterKey] then
					for j, part in ipairs(characterPartTabs[characterKey]) do
						if part == vfxPart then
							table.remove(characterPartTabs[characterKey], j)
							break
						end
					end
				end
			end)
		end

		-- Emit lightning effects
		if vfxPart:FindFirstChild("Lightning1") then vfxPart.Lightning1:Emit(10) end
		if vfxPart:FindFirstChild("Lightning2") then vfxPart.Lightning2:Emit(10) end
		if vfxPart:FindFirstChild("Lightning3") then vfxPart.Lightning3:Emit(30) end
		
		--LoLFlashStep

		-- Delay between spawns
		if spawnDelay > 0 then
			task.wait(spawnDelay)
		end
	end

	return characterPartTabs[characterKey]
end
]]

local cameraPart = Instance.new("Part")
cameraPart.Size = Vector3.new(1, 1, 1)
cameraPart.Anchored = true
cameraPart.Transparency = 1
cameraPart.CanCollide = false
cameraPart.CanQuery = false
cameraPart.CanTouch = false
cameraPart.Name = "ArcherCameraPart"

function SwordGodModule.LongswordOfLight(Properties)
	if Properties.status == 0 then --Reset Stuff

	end

	if Properties.active then --After Teleport
		if Properties.status == 1 then --Teleport/Camera
			print("Longsword of Light [Client - Status 1] 3")
			local character = Properties.character
			local lookVector = character.HumanoidRootPart.CFrame.LookVector

			-- Remove all highlights with fade effect
			for _, part in pairs(character:GetDescendants()) do
				if part:IsA("Highlight") then
					task.spawn(function()
						repeat
							task.wait(.025)
							part.FillTransparency = math.min(part.FillTransparency + .1, 1)
							part.OutlineTransparency = math.min(part.OutlineTransparency + .1, 1)
						until part.FillTransparency >= 1
						part:Destroy()
					end)
				end
			end
			task.wait(.3)

			print("Longsword of Light [Client - Status 1] 4")

			-- Reset lighting to normal
			Lighting.TimeOfDay = 14.5
			Lighting.EnvironmentDiffuseScale = .746
			Lighting.EnvironmentSpecularScale = .5
			Lighting.Brightness = 6
			Lighting.ExposureCompensation = 0.2

			-- Clear current lighting effects
			for _, v in ipairs(Lighting:GetChildren()) do
				if v:IsA("Folder") then continue end
				v:Destroy()
			end

			print("Longsword of Light [Client - Status 1] 5")

			-- Restore original lighting
			for _, v in ipairs(Lighting.Original:GetChildren()) do
				local clone = v:Clone()
				clone.Parent = Lighting
			end

			print("Longsword of Light [Client - Status 1] 6")

			-- Remove target highlights
			if Properties.hitTargets then
				for _, v in ipairs(Properties.hitTargets) do
					local highlight = v:FindFirstChild("BlackBlueOutline")
					if highlight then
						highlight:Destroy()
					end

					local SlashHitEffect = VFX.SlashHitEffect:Clone()
					SlashHitEffect.Parent = v:FindFirstChild("HumanoidRootPart")
					SlashHitEffect.Slash:Emit(4)
					Debris:AddItem(SlashHitEffect, 2)
				end
			end

			print("Longsword of Light [Client - Status 1] 7")

			--Emit MultiSlash effects from stored VFX parts for this specific character
			--local characterKey = tostring(character)
			--if characterPartTabs[characterKey] then
			--	for i, v in pairs(characterPartTabs[characterKey]) do
			--			v.MultiSlash1:Emit(20)
			--			v.MultiSlash2:Emit(20)
			--	end
			--	-- Clean up the character's part storage after use
			--	characterPartTabs[characterKey] = nil
			--end
			--[[
			local VFXPartsClone = VFX.VFXParts:Clone()
			VFXPartsClone.Parent = workspace.FX
			VFXPartsClone.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, -2, 0)
			VFXPartsClone.MultiSlash1:Emit(10)
			VFXPartsClone.MultiSlash2:Emit(10)
			Debris:AddItem(VFXPartsClone)
			]]

			local MultiSlashLong = VFX.TechniqueVFX.MultiSlashLong:Clone()
			MultiSlashLong.Parent = workspace.FX
			MultiSlashLong.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, 0, 0)
			MultiSlashLong.Emitter1:Emit(15)
			MultiSlashLong.Emitter2:Emit(15)
			MultiSlashLong.Dust:Emit(5)
			Debris:AddItem(MultiSlashLong)

			-- Spawn erupting rocks

			task.spawn(function()
				GeneralFunctions.UniversalCrater({
					Position = character.HumanoidRootPart.Position - (lookVector * Properties.maxDistance),
					Round = false,
					LookVector = lookVector,
					Radius = 10,
					Width = 30,
					Length = Properties.maxDistance + 10,
					Tilt = 5,
					EruptionForce = 8,
					ForwardForce = 0,
					RockCount = 20,
					craterPieces = 150,
					MaxHeight = 5,
					MinHeight = 3,
				})
			end)

			GeneralFunctions.eruptingRocks({
				Position = character.HumanoidRootPart.Position - lookVector * (Properties.maxDistance - 10),
				XSize = 100,
				ZSize = 40,
				RockCount = 60,
				MaxHeight = 10,
				MinHeight = 5,
				EruptionForce = 10,
				ForwardForce = 10,
				Character = character
			})

			if character == player.Character then
				--task.wait(0.5) -- Small delay for AutoRotate to take effect
				SwordGodModule.smoothCameraTransition(character, .5)
				print("Longsword of Light [Client - Status 1] 9")
			end

			print("Longsword of Light [Client - Status 1] 8")
		elseif Properties.status == 2 then --Smooth Camera Transition/Ending

			-------------Camera Stuff-------------
			print("Longsword of Light [Client - Status 2] 3")
			local sound = SoundTemplate:Clone()
			sound.RollOffMaxDistance = 200
			sound.Volume = 1
			sound.SoundId = SFX.LSOLTeleport
			sound.Parent = Properties.character.HumanoidRootPart

			playSFX(sound)

			local character = Properties.character

			local cameraPartClone = cameraPart:Clone()
			cameraPartClone.Parent = workspace.FX

			local lookVector = character.HumanoidRootPart.CFrame.LookVector
			local rightVector = character.HumanoidRootPart.CFrame.RightVector
			local upVector = character.HumanoidRootPart.CFrame.UpVector

			-- Define how far away the camera should be
			local forwardDistance = 3.5  -- in front of the character
			local sideDistance = -.75    -- to the side
			local upDistance = 2     -- above

			-- Compute final offset in world space
			local offset = (lookVector * forwardDistance)
				+ (rightVector * sideDistance)
				+ (upVector * upDistance)

			cameraPartClone.CFrame = CFrame.new(character.HumanoidRootPart.Position + offset,  character.HumanoidRootPart.Position)
			cameraPartClone.CFrame = cameraPartClone.CFrame * CFrame.new(1.75, .75, 0)

			local originalCameraSubject = camera.CameraSubject
			local originalCameraType = camera.CameraType

			camera.CameraType = Enum.CameraType.Scriptable
			camera.CFrame = cameraPartClone.CFrame

			-- Tween smoothly towards the cameraPartClone
			local tween = TS:Create(camera, TweenInfo.new(1, Enum.EasingStyle.Sine, Enum.EasingDirection.Out), {
				CFrame = cameraPartClone.CFrame
			})
			tween:Play()

			-- Return to normal after 2 seconds (adjust duration)
			task.delay(3, function()
				camera.CameraType = originalCameraType
				camera.CameraSubject = originalCameraSubject
			end)

			print("Longsword of Light [Client - Status 2] 4")
			-------------Camera Stuff-------------
			-- Apply dark highlights to character parts
			for _, part in pairs(character:GetDescendants()) do
				if (part:IsA("MeshPart") and validR15Parts[part.Name])  then --or (part.Name == "Handle")
					-- Remove any existing highlights first
					for _, child in pairs(part:GetChildren()) do
						if child:IsA("Highlight") then
							child:Destroy()
						end
					end

					local highlightClone = VFX.BlackRedOutline:Clone()
					highlightClone.Parent = part
				end
			end

			-- Apply dark lighting effects
			Lighting.TimeOfDay = 0
			Lighting.EnvironmentDiffuseScale = .5
			Lighting.EnvironmentSpecularScale = 0
			Lighting.Brightness = 75

			-- Clear current lighting
			for _, v in ipairs(Lighting:GetChildren()) do
				if v:IsA("Folder") then continue end
				v:Destroy()
			end

			-- Apply Longsword of Light lighting
			for _, v in ipairs(RS.Lighting["Longsword of Light"]:GetChildren()) do
				local clone = v:Clone()
				clone.Parent = Lighting
			end

			-- Add highlights to hit targets
			if Properties.hitTargets then
				for _, v in ipairs(Properties.hitTargets) do
					local highlightClone = VFX.BlackBlueOutline:Clone()
					highlightClone.Parent = v
				end
			end

			print("Longsword of Light [Client - Status 2] 5")

			-- Spawn VFX parts and store them for this specific character
			SwordGodModule.SpawnVFXParts({
				Position = character.HumanoidRootPart.Position - lookVector * (Properties.maxDistance - 10),
				LookVector = lookVector,
				Character = character, -- Pass the character for keying
				XSize = Properties.maxDistance + 20,
				ZSize = 20,
				FlashCount = 10,
				MinHeight = 0,
				MaxHeight = 0,
				CleanupTime = 15,
			})

			task.wait(.5)

			local pinpointClone = pinpoint:Clone()
			pinpointClone.Parent = workspace.FX
			pinpointClone.Position = character.HumanoidRootPart.Position - lookVector * (Properties.maxDistance / 2)

			local sound1 = SoundTemplate:Clone()
			sound1.RollOffMaxDistance = 200
			sound1.RollOffMode = Enum.RollOffMode.InverseTapered
			sound1.SoundId = SFX.LSOLDebrie
			sound1.Volume = 2
			sound1.Parent = pinpointClone

			playSFX(sound1)

			Debris:AddItem(pinpointClone, 4)

			print("Longsword of Light [Client - Status 2] 6")

			if Properties.character == player.Character then --Smooth Transition

			end
		end
	else --Pre Teleport
		if Properties.status == 1 then --Windup/Wrapper for UI
			print("Longsword of Light [Client] 1")
			local sound = SoundTemplate:Clone()
			sound.RollOffMaxDistance = 150
			sound.Volume = 1
			sound.SoundId = SFX.LSOLSpectrum
			sound.Parent = Properties.character.HumanoidRootPart

			playSFX(sound)

			if Properties.character == player.Character then --Color Spectrum UI
				task.spawn(function()
					task.wait(.6)
					local BlackFrame = VFX.BlackFrame:Clone()
					BlackFrame.Parent = player.PlayerGui.WrapperGUI
					BlackFrame.ZIndex = 10
					BlackFrame.Transparency = 1
					repeat
						task.wait(.0125)
						BlackFrame.Transparency -= .075
					until BlackFrame.Transparency <= 0
					task.wait(.75)
					BlackFrame:Destroy()
				end)
				local frame = GeneralFunctions.GIF()

				--frame.AnchorPoint = Vector2.new(0.5, 0.5)
				--frame.Position = UDim2.new(0.5, 0, 0.5, 0)

				--local uiScale = Instance.new("UIScale")
				--uiScale.Parent = frame

				--local shrinkTween = TS:Create(
				--	uiScale, 
				--	TweenInfo.new(0.2, Enum.EasingStyle.Quart, Enum.EasingDirection.In), 
				--	{Scale = 0} 
				--)
				--shrinkTween:Play()

				task.wait(1.4)
				frame:Destroy()
				print("Longsword of Light [Client] 2")
				return
			end
		end
	end
end

function SwordGodModule.LongswordOfLightOLD(Properties)
	print("LONGSWORD OF LIGHT - Status:", Properties.status, "Active:", Properties.active)

	-- Store original properties to avoid mutations
	local status = Properties.status
	local active = Properties.active
	local character = Properties.character

	if active then
		--GeneralFunctions.simpleCutscene({
		--	cutsceneName = "Longsword of Light pt2",
		--	focusPoint = Properties.character.HumanoidRootPart,
		--})
		print("CLEANUP PHASE")
		local lookVector = character.HumanoidRootPart.CFrame.LookVector

		-- Remove all highlights with fade effect
		for _, part in pairs(character:GetDescendants()) do
			if part:IsA("Highlight") then
				task.spawn(function()
					repeat
						task.wait(.025)
						part.FillTransparency = math.min(part.FillTransparency + .1, 1)
						part.OutlineTransparency = math.min(part.OutlineTransparency + .1, 1)
					until part.FillTransparency >= 1
					part:Destroy()
				end)
			end
		end
		task.wait(.3)

		-- Reset lighting to normal
		Lighting.TimeOfDay = 14.5
		Lighting.EnvironmentDiffuseScale = .746
		Lighting.EnvironmentSpecularScale = .5
		Lighting.Brightness = 6

		-- Clear current lighting effects
		for _, v in ipairs(Lighting:GetChildren()) do
			if v:IsA("Folder") then continue end
			v:Destroy()
		end

		-- Restore original lighting
		for _, v in ipairs(Lighting.Original:GetChildren()) do
			local clone = v:Clone()
			clone.Parent = Lighting
		end

		-- Remove target highlights
		if Properties.hitTargets then
			for _, v in ipairs(Properties.hitTargets) do
				local highlight = v:FindFirstChild("BlackBlueOutline")
				if highlight then
					highlight:Destroy()
				end
			end
		end

		--Emit MultiSlash effects from stored VFX parts for this specific character
		--local characterKey = tostring(character)
		--if characterPartTabs[characterKey] then
		--	for i, v in pairs(characterPartTabs[characterKey]) do
		--			v.MultiSlash1:Emit(20)
		--			v.MultiSlash2:Emit(20)
		--	end
		--	-- Clean up the character's part storage after use
		--	characterPartTabs[characterKey] = nil
		--end
		--[[
		local VFXPartsClone = VFX.VFXParts:Clone()
		VFXPartsClone.Parent = workspace.FX
		VFXPartsClone.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, -2, 0)
		VFXPartsClone.MultiSlash1:Emit(10)
		VFXPartsClone.MultiSlash2:Emit(10)
		Debris:AddItem(VFXPartsClone)
		]]
		local MultiSlashLong = VFX.TechniqueVFX.MultiSlashLong:Clone()
		MultiSlashLong.Parent = workspace.FX
		MultiSlashLong.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, 0, 0)
		MultiSlashLong.Emitter1:Emit(15)
		MultiSlashLong.Emitter2:Emit(15)
		Debris:AddItem(MultiSlashLong)

		-- Spawn erupting rocks
		GeneralFunctions.eruptingRocks({
			Position = character.HumanoidRootPart.Position - lookVector * (Properties.maxDistance - 10),
			XSize = 100,
			ZSize = 20,
			RockCount = 60,
			MaxHeight = 10,
			MinHeight = 5,
			EruptionForce = 10,
			ForwardForce = 10,
			Character = character
		})

		if character == player.Character then
			task.wait(0.1) -- Small delay for AutoRotate to take effect
			SwordGodModule.smoothCameraTransition(character, 0.8)
		end
	else
		print("ACTIVATION PHASE - Status:", status)
		-- Handle status 1 (initial activation) for local player only
		local frame
		if character == player.Character and status == 1 then
			task.spawn(function()
				task.wait(.6)
				local BlackFrame = VFX.BlackFrame:Clone()
				BlackFrame.Parent = player.PlayerGui.WrapperGUI
				BlackFrame.ZIndex = 10
				BlackFrame.Transparency = 1
				repeat
					task.wait(.0125)
					BlackFrame.Transparency -= .075
				until BlackFrame.Transparency <= 0
				task.wait(.75)
				BlackFrame:Destroy()
			end)
			frame = GeneralFunctions.GIF()
			task.wait(1.4)
			frame:Destroy()
			return
				--elseif character == player.Character and status == 0 then
				--	frame:Destroy()
		end

		-------------Camera Stuff-------------
		local cameraPartClone = cameraPart:Clone()
		cameraPartClone.Parent = workspace.FX

		local lookVector = character.HumanoidRootPart.CFrame.LookVector
		local rightVector = character.HumanoidRootPart.CFrame.RightVector
		local upVector = character.HumanoidRootPart.CFrame.UpVector

		-- Define how far away the camera should be
		local forwardDistance = 3.5  -- in front of the character
		local sideDistance = -.75    -- to the side
		local upDistance = 2     -- above

		-- Compute final offset in world space
		local offset = (lookVector * forwardDistance)
			+ (rightVector * sideDistance)
			+ (upVector * upDistance)

		cameraPartClone.CFrame = CFrame.new(character.HumanoidRootPart.Position + offset,  character.HumanoidRootPart.Position)
		cameraPartClone.CFrame = cameraPartClone.CFrame * CFrame.new(1.75, .75, 0)

		local originalCameraSubject = camera.CameraSubject
		local originalCameraType = camera.CameraType

		camera.CameraType = Enum.CameraType.Scriptable
		camera.CFrame = cameraPartClone.CFrame

		-- Tween smoothly towards the cameraPartClone
		local tween = TS:Create(camera, TweenInfo.new(1, Enum.EasingStyle.Sine, Enum.EasingDirection.Out), {
			CFrame = cameraPartClone.CFrame
		})
		tween:Play()

		-- Return to normal after 2 seconds (adjust duration)
		task.delay(3, function()
			camera.CameraType = originalCameraType
			camera.CameraSubject = originalCameraSubject
		end)
		-------------Camera Stuff-------------
		-- Apply dark highlights to character parts
		for _, part in pairs(character:GetDescendants()) do
			if (part:IsA("MeshPart") and validR15Parts[part.Name])  then --or (part.Name == "Handle")
				-- Remove any existing highlights first
				for _, child in pairs(part:GetChildren()) do
					if child:IsA("Highlight") then
						child:Destroy()
					end
				end

				local highlightClone = VFX.BlackRedOutline:Clone()
				highlightClone.Parent = part
			end
		end

		-- Apply dark lighting effects
		Lighting.TimeOfDay = 0
		Lighting.EnvironmentDiffuseScale = .5
		Lighting.EnvironmentSpecularScale = 0
		Lighting.Brightness = 75

		-- Clear current lighting
		for _, v in ipairs(Lighting:GetChildren()) do
			if v:IsA("Folder") then continue end
			v:Destroy()
		end

		-- Apply Longsword of Light lighting
		for _, v in ipairs(RS.Lighting["Longsword of Light"]:GetChildren()) do
			local clone = v:Clone()
			clone.Parent = Lighting
		end

		-- Add highlights to hit targets
		if Properties.hitTargets then
			for _, v in ipairs(Properties.hitTargets) do
				local highlightClone = VFX.BlackBlueOutline:Clone()
				highlightClone.Parent = v
			end
		end

		-- Spawn VFX parts and store them for this specific character
		SwordGodModule.SpawnVFXParts({
			Position = character.HumanoidRootPart.Position - lookVector * (Properties.maxDistance - 10),
			LookVector = lookVector,
			Character = character, -- Pass the character for keying
			XSize = Properties.maxDistance + 20,
			ZSize = 20,
			FlashCount = 10,
			MinHeight = 0,
			MaxHeight = 0,
			CleanupTime = 15,
		})
	end
end

function SwordGodModule.LightReversal(Properties)
	if Properties.active then -- Has Target
		if Properties.status == 1 then --Start
			local sound1 = SoundTemplate:Clone()
			sound1.RollOffMaxDistance = 100
			sound1.SoundId = SFX.TeleportWhoosh
			sound1.Parent = Properties.character.HumanoidRootPart

			local sound2 = SoundTemplate:Clone()
			sound2.RollOffMaxDistance = 100
			sound2.SoundId = SFX.SwordPulloutEcho
			sound2.Volume = 1.2
			sound2.Parent = Properties.character.HumanoidRootPart

			local sound3 = SoundTemplate:Clone()
			sound3.RollOffMaxDistance = 100
			sound3.Volume = 1.2
			sound3.SoundId = SFX.HeavySlash
			sound3.Parent = Properties.character.HumanoidRootPart

			playSFX(sound1)
			task.wait(.25)
			playSFX(sound2)
			task.wait(.6)
			playSFX(sound3)

			Debris:AddItem(sound1, 3)
			Debris:AddItem(sound2, 3)
			Debris:AddItem(sound3, 3)

			local lightReversalVFX = VFX.LightReversal:Clone()
			lightReversalVFX.Parent = workspace.FX

			local hrp = Properties.character.HumanoidRootPart

			-- 2. Tween Value (Start at 60 degrees left)
			local rotationValue = Instance.new("NumberValue")
			rotationValue.Value = 60

			-- 3. Phase 1: Fast Swipe Arc (0.5s) - Sweep 120 degrees right (to -60)
			local swipeTween = TS:Create(rotationValue, TweenInfo.new(0.5, Enum.EasingStyle.Quart, Enum.EasingDirection.Out), {Value = -10})

			local connection
			connection = game:GetService("RunService").RenderStepped:Connect(function()
				if not lightReversalVFX or not lightReversalVFX.PrimaryPart then 
					connection:Disconnect() 
					return 
				end

				-- Calculate the orbit angle around the player
				local sweepAngle = CFrame.Angles(0, math.rad(rotationValue.Value), 0)
				-- Push it 4 studs outward from the center
				local radiusDist = CFrame.new(-2, 0, -5) 
				-- Apply the 90-degree Z-axis tilt to the mesh itself
				--local zTilt = CFrame.Angles(0, 0, 0)

				-- Combine them: Orbit * Distance * Tilt
				lightReversalVFX:PivotTo(hrp.CFrame * sweepAngle * radiusDist)
			end)

			swipeTween:Play()
			task.wait(0.35)

			-- 4. Phase 2: Slow Follow-through & Fade (0.25s) (Drifts another 20 degrees right)
			local followTween = TS:Create(rotationValue, TweenInfo.new(0.25, Enum.EasingStyle.Linear), {Value = -30})
			local fadeInfo = TweenInfo.new(0.25, Enum.EasingStyle.Linear)

			followTween:Play()

			for _, part in ipairs(lightReversalVFX:GetDescendants()) do
				if part:IsA("BasePart") then
					TS:Create(part, fadeInfo, {Transparency = 1}):Play()
				elseif part:IsA("Decal") or part:IsA("Texture") then
					TS:Create(part, fadeInfo, {Transparency = 1}):Play()
				elseif part:IsA("ParticleEmitter") then
					part.Enabled = false
				end
			end

			-- 5. Cleanup
			task.delay(0.3, function()
				if connection then connection:Disconnect() end
				lightReversalVFX:Destroy()
				rotationValue:Destroy()
			end)
		end
	else
		if Properties.status == 0 then --Start
			-- Kill any leftover aura from a previous activation whose End never
			-- arrived (interrupted technique, dropped replication, etc.) before
			-- making a new one, so duplicates can't stack up
			local previousAura = activeLightReversalAuras[Properties.character]
			if previousAura and previousAura.Parent then
				previousAura:Destroy()
			end

			local Aura = VFX.LightReversalAura:Clone()
			Aura.Name = "LightReversalAura_" .. Properties.character.Name
			Aura.Parent = Properties.character.HumanoidRootPart

			local weld = Instance.new("Weld")
			weld.Part0 = Aura
			weld.Part1 = Properties.character.HumanoidRootPart
			weld.Parent = Aura
			weld.C0 = CFrame.new(0, 0, 0) -- Adjust if needed

			Aura.A1.Aura1.Enabled = true
			Aura.A1.Aura2.Enabled = true
			Debris:AddItem(Aura, 6)

			activeLightReversalAuras[Properties.character] = Aura
		elseif Properties.status == 1 then --End
			local Aura = activeLightReversalAuras[Properties.character]
			if Aura and Aura.Parent then
				Aura.A1.Aura1.Enabled = false
				Aura.A1.Aura2.Enabled = false
				Aura:Destroy()
			end
			activeLightReversalAuras[Properties.character] = nil
		end
	end
end

function SwordGodModule.SwordKingsTempest(Properties)
	if Properties.active then
		print("AAAAAAAAAAAAAA")
		local weld = Instance.new("Weld")

		local vfxMainClone = VFX.SwordKingsTempest:Clone()
		vfxMainClone.Name = "SwordKingsTempest_" .. Properties.character.Name
		vfxMainClone.Parent = Properties.character.HumanoidRootPart
		--vfxMainClone.Position = Properties.character.Position

		-- Weld the VFX to the character's HumanoidRootPart
		weld.Part0 = vfxMainClone
		weld.Part1 = Properties.character.UpperTorso
		weld.C0 = CFrame.new(0, -.25, 0) -- Adjust if needed
		weld.Parent = vfxMainClone

		local Sound = SoundTemplate:Clone()
		Sound.SoundId = SFX.SwowrdKingsTempest
		Sound.RollOffMaxDistance = 200
		Sound.Parent = vfxMainClone
		playSFX(Sound)
	else
		Properties.character:FindFirstChild("SwordKingsTempest_" .. Properties.character.Name, true):Destroy()
	end
end

function SwordGodModule.BackstepStab(Properties)
	if Properties.active then --Stabbing/After Stabbing
		if Properties.status == 0 then
			local tweenInfo = TweenInfo.new(
				0.65, -- Duration in seconds (adjust as needed)
				Enum.EasingStyle.Linear, -- Easing style
				Enum.EasingDirection.Out -- Easing direction
			)

			local goal = {
				FillTransparency = 1,
				OutlineTransparency = 1
			}

			local Copy = VFX.WarnOutline:Clone()
			Copy.Parent = Properties.character

			TS:Create(Copy, tweenInfo, goal):Play()
			--task.wait(.25)
			Debris:AddItem(Copy, .25)
		elseif Properties.status == 1 then
			local sound = SoundTemplate:Clone()
			sound.SoundId = SFX.BSStab
			--sound.TimePosition = .05
			sound.Parent = Properties.character.HumanoidRootPart

			playSFX(sound)

			local MirrageDanceImpaleVFX = VFX.MirrageDanceImpale:Clone()
			MirrageDanceImpaleVFX.Parent = workspace.FX

			local weld = Instance.new("Weld")
			weld.Parent = MirrageDanceImpaleVFX
			weld.Part1 = MirrageDanceImpaleVFX
			weld.Part0 = Properties.target.HumanoidRootPart

			MirrageDanceImpaleVFX.Pierce.BloodMist:Emit(20)
			MirrageDanceImpaleVFX.Pierce.BloodDrops:Emit(20)
			MirrageDanceImpaleVFX.Pierce.BloodSpread:Emit(1)

			Debris:AddItem(sound, 3)
			Debris:AddItem(MirrageDanceImpaleVFX, 3)
		elseif Properties.status == 2 then
			local Sound = SoundTemplate:Clone()
			Sound.Parent = Properties.character.LowerTorso

			Sound.SoundId = SFX.Leap
			playSFX(Sound)

			Debris:AddItem(Sound, 3)
		end
	else
		if Properties.status == 1 then --Start Trail
			local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)
			for i, v in ipairs(weapon:GetChildren()) do
				if v:IsA("Trail") then
					v.Enabled = true
				end
			end

			local sound = SoundTemplate:Clone()
			sound.SoundId = SFX.DashV1
			sound.RollOffMode = Enum.RollOffMode.InverseTapered
			--sound.TimePosition = .05
			sound.Parent = Properties.character

			playSFX(sound)
		elseif Properties.status == 2 then --End Trail
			local weapon : Model = Properties.character:FindFirstChild(Properties.WeaponModelName)
			for i, v in ipairs(weapon:GetChildren()) do
				if v:IsA("Trail") then
					v.Enabled = false
				end
			end
		end
	end
end

function SwordGodModule.InitialStrike(Properties)
	if Properties.active then
		--print("Initial Strike Client reached")
		local Sound = SoundTemplate:Clone()
		Sound.Parent = Properties.target.HumanoidRootPart

		Sound.SoundId = SFX.Disarm
		Sound.TimePosition = .15
		playSFX(Sound)

		Debris:AddItem(Sound, 1)
	else
		local Sound1 = SoundTemplate:Clone()
		Sound1.Parent = Properties.character.HumanoidRootPart

		Sound1.SoundId = SFX.InitialStrikeDash
		Sound1.TimePosition = .1
		Sound1.Volume = 1
		playSFX(Sound1)

		Debris:AddItem(Sound1, 2)

		task.wait(.075)
		local Sound2 = SoundTemplate:Clone()
		Sound2.Parent = Properties.character.HumanoidRootPart

		Sound2.SoundId = SFX.InitialStrikeSwing
		Sound2.TimePosition = .1
		Sound2.Volume = .6
		playSFX(Sound2)

		Debris:AddItem(Sound2, 2)
	end
end

-- Paul's Mode [E]. Status branches follow this file's existing convention
-- (one function per ability, branching on Properties.status) rather than one
-- function per stage:
--   1 = rush start   2 = leap   3 = spin-cut beat   4 = whiff recovery
-- Bodies are intentionally empty for now — VFX/SFX are deferred alongside
-- animation. The server already dispatches here, so wiring an effect later is a
-- body change only, with no server edit.
function SwordGodModule.FourLeggedForm(Properties)
	if Properties.status == 1 then --Rush start: dust trail, all-fours SFX
	elseif Properties.status == 2 then --Leap
	elseif Properties.status == 3 then --Spin-cut beat: dual-sword trails, impact
	elseif Properties.status == 4 then --Whiff recovery slash
	end
end

return SwordGodModule