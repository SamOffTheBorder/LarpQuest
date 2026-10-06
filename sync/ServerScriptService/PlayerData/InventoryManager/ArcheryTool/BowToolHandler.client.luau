local RS = game:GetService("ReplicatedStorage")
local PhysicsService = game:GetService("PhysicsService")
local UIS = game:GetService("UserInputService")
local TS = game:GetService("TweenService")

local player = game.Players.LocalPlayer
local character = player.Character
local Mouse = player:GetMouse()

local ArcheryCameraPart = character:WaitForChild("ArcherCameraPart")

local itemIndex = require(RS.Modules.Index.Items)
local TechniqueIndex = require(RS.Modules.Index.Techniques)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local itemFolder = RS:WaitForChild("Items")
local archeryAnimationsFolder = RS:WaitForChild("Animations").Archery

local Events = RS:WaitForChild("Events")
local InventoryHandler = Events.InventoryHandler
local CombatServer = Events.CombatServer
local Combat = Events.CombatClient
local ArcheryCombat = Events.ArcheryHandler

local tool = script.Parent
local animateScript = player.Character.Animate
local AliveData = player.Character:WaitForChild("AliveData")
local Animator = player.Character.Humanoid.Animator

local AbilitiesUI = player.PlayerGui.AbilitiesUI
local TechniquesUIFrame = AbilitiesUI.Techniques

local originalCameraType = workspace.CurrentCamera.CameraType
local originalCameraSubject = workspace.CurrentCamera.CameraSubject
local originalCFrame = workspace.CurrentCamera.CFrame

local archerySettings = {
	weaponModel = nil,
	stats = nil,
	lastHit = 0,
	soundIndex = 0,
	
	SFXBowM1 = {script.Drawback1, script.Drawback2},
}

local hbPart = Instance.new("Part")
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.Massless = true
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)

local castingSettings = {
	HB = hbPart,
	Visualize = true,
	Duration = .5,
	Active = false,
	Live = false,
}

local States = {
	equipped = false,
	equip = AliveData.Equip,
	faint = false,
	block = false,
	isAiming = false,
	canShoot = false,
}

local CD = {
	equip = false,
	block = AliveData.Block,
	m1 = AliveData.M1,
	swing = false,
	stun = AliveData.Stun,
	parried = AliveData.Parried,
	dazed = AliveData.Dazed,
	debounce = false,
	debounceTimeSet = 0,
	debounceFlag = false,
	faint = false,
	faintWindow = false,
	skillActive = AliveData.SkillActive,
	cutscene = AliveData.Cutscene,
	skill = false,
	decisiveShot = false
}

local Timing = {
	faint = 2,
}

local originalAnimations = {}
local archeryAnimations = {}

local function initialize()
	print("Child Added: ", tool.Handle)
	for index, v in pairs(archeryAnimationsFolder:GetChildren()) do --Loads animations
		--table.insert(meleeAnimations, v)
		local track = Animator:LoadAnimation(archeryAnimationsFolder[index])
		archeryAnimations[index] = track
	end
	
	castingSettings.HB.Size = itemIndex.Index[tool.Name].HBCasting.Size
	archerySettings.weaponModel = tool.Handle
	archerySettings.stats = tool.Handle.Stats
end

initialize()

tool.Equipped:Connect(function()
	InventoryHandler:FireServer("equip", tool.Name)
	States.equipped = true
	CD.equip = true
	for animName, animId in pairs(itemIndex.Index[tool.Name].Animations) do
		originalAnimations[animName] = animateScript[animName].AnimationId
		animateScript[animName].AnimationId = itemIndex.Index[tool.Name].Animations[animName]
	end
	
	States.equip.Value = true
	AbilitiesUI.Enabled = true
	TechniquesUIFrame.Visible = true
	task.wait(.25)
	CD.equip = false
	setHitboxActive(true)
end)

tool.Unequipped:Connect(function()
	InventoryHandler:FireServer("unequip", tool.Name)
	CD.equip = true

	-- First restore all animations
	for animName, animId in pairs(originalAnimations) do
		if animateScript:FindFirstChild(animName) then
			animateScript[animName].AnimationId = animId
		end
	end

	States.equip.Value = false
	setHitboxActive(false)
	AbilitiesUI.Enabled = false
	TechniquesUIFrame.Visible = false
	task.wait(.25)
	CD.equip = false
	States.equipped = false

	originalAnimations = {}
end)

--==========Initialization Process==========--

function debounce(timeSet)
	CD.debounceTimeSet = timeSet
	if not CD.debounceFlag then
		CD.debounceFlag = true
		CD.debounce = true
		--[[
		for i = CD.debounceTimeSet , 0, -.05 do
			task.wait(.05)
			print(i)
		end
		
		while CD.debounceTimeSet > 0 do
			CD.debounceTimeSet -= .05
			task.wait(.05)
		end
		]]
		repeat
			CD.debounceTimeSet -= .05
			task.wait(.05)
		until CD.debounceTimeSet > 0 or CD.faint
		
		CD.debounce = false
		CD.debounceFlag = false
	end
end

local overlapParams = OverlapParams.new()
overlapParams.FilterType = Enum.RaycastFilterType.Exclude
overlapParams.FilterDescendantsInstances = {player.Character}
overlapParams.CollisionGroup = "Entity"  -- Only detect parts in this group
overlapParams.RespectCanCollide = false  -- optional, recommended false

function setHitboxActive(live)
	castingSettings.Live = live
	if live then
		castingSettings.HB.Parent = workspace.FX
		-- Position hitbox at weapon with proper orientation
		castingSettings.HB.CFrame = player.Character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -castingSettings.HB.Size.Z/2)
		
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = castingSettings.HB
		weld.Part1 = player.Character.HumanoidRootPart
		weld.Name = "ArcheryHBWeld"
		weld.Parent = player.Character.HumanoidRootPart
	else
		castingSettings.HB.Parent = nil
		player.Character.HumanoidRootPart:FindFirstChild("ArcheryHBWeld"):Destroy()
	end
end

local function checkInitialHits()
	if castingSettings.Active then return end
	castingSettings.Active = true
	local hits = workspace:GetPartsInPart(castingSettings.HB, overlapParams)
	local hitTargets = {}

	for _, part in ipairs(hits) do
		local character = part:FindFirstAncestorOfClass("Model")
		if character and string.find(part.Name, "HB")  then
			if not table.find(hitTargets, character) then
				table.insert(hitTargets, character)

				-- Visual feedback
				--spawnHitEffect(part.Position)
				
			end
		end
	end
	if #hitTargets > 0 then Combat:FireServer("Archery M1", hitTargets, 1) end
	castingSettings.Active = false
end

--local function validating()
--	return States.equipped and not CD.equip and not CD.debounce and not CD.parried.Value and not CD.stun.Value and not CD.dazed.Value
--end

local function validating()
	return States.equipped and not CD.equip and not CD.parried.Value and not CD.stun.Value and not CD.dazed.Value
end

tool.Activated:Connect(function()
	if CD.cutscene.Value or CD.m1.Value or CD.decisiveShot or States.block or CD.dazed.Value or CD.swing or CD.skillActive.Value or CD.block.Value or CD.stun.Value or not archerySettings.stats or CD.parried.Value or CD.debounce or not validating() then return end

	CD.faintWindow = true
	CD.swing = true
	CD.m1.Value = true --Do on server
	
	task.spawn(function()
		debounce(archerySettings.stats.SwingSpeed.Value*.75)
	end)
	
	archerySettings.soundIndex = math.random(1,2)
	archerySettings.SFXBowM1[archerySettings.soundIndex]:Play()
	
	local animIndex = math.random(1, 2)
	archeryAnimations[animIndex]:Play()
	
	task.wait(archerySettings.stats.SwingSpeed.Value * .9)
	if States.faint or States.block or CD.stun.Value then States.faint = false; archerySettings.SFXBowM1[archerySettings.soundIndex]:Stop(); archeryAnimations[animIndex]:Stop(); CD.m1.Value = false; CD.swing = false return end
	CD.faintWindow = false
	checkInitialHits()
	--Fire to server
	task.wait(archerySettings.stats.SwingSpeed.Value*.1)
	
	CD.m1.Value = false
	CD.swing = false
end)

local function faint()
	
end

local function skills()
	
end

local function block()
	
end

local function funcDecisiveShot()
	-- Only allow aiming if not already doing something else
	if CD.debounce or CD.m1.Value or States.block or CD.skillActive.Value or not States.equipped then return end

	if not CD.decisiveShot then
		-- Start aiming
		CD.decisiveShot = true
		States.isAiming = true

		-- Set to archery camera
		--workspace.CurrentCamera.CameraType = Enum.CameraType.Scriptable
		workspace.CurrentCamera.CFrame = ArcheryCameraPart.CFrame
		workspace.CurrentCamera.CameraSubject = ArcheryCameraPart
		player.CameraMaxZoomDistance = 10
		player.CameraMinZoomDistance = 10

		-- Play draw animation
		--archeryAnimations[3]:Play()

		-- Wait for either mouse1 click or mouse2 release
		local connection
		connection = UIS.InputBegan:Connect(function(input, GPE)
			if GPE then return end

			if input.UserInputType == Enum.UserInputType.MouseButton1 and States.isAiming then
				States.canShoot = true
				connection:Disconnect()
			end
		end)

		-- Check every frame if we should stop aiming
		while States.isAiming and CD.decisiveShot do
			if States.canShoot then
				-- Fire the shot
				ArcheryCombat:FireServer({mouseCFrame = player:GetMouse().Hit})
				break
			end
			task.wait()
		end

		-- Clean up
		connection:Disconnect()
		--archeryAnimations[3]:Stop()

		---- Restore camera
		--workspace.CurrentCamera.CameraType = originalCameraType
		--workspace.CurrentCamera.CameraSubject = originalCameraSubject
		--workspace.CurrentCamera.CFrame = originalCFrame

		CD.decisiveShot = false
		States.isAiming = false
		States.canShoot = false
	else
		-- Cancel aiming
		CD.decisiveShot = false
		States.isAiming = false
		States.canShoot = false

		-- Restore camera
		--workspace.CurrentCamera.CameraType = originalCameraType
		workspace.CurrentCamera.CameraSubject = character.Humanoid
		player.CameraMaxZoomDistance = 30
		player.CameraMinZoomDistance = .5
	end
end

local function report(techniqueId, message)
	if message == "Success" then
		--GUI Where techniques get put on cool down
		local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..techniqueId]
		local coolDownFrame = techniqueFrameSlot:FindFirstChild("CoolDownFrame")
		local techniqueName = techniqueFrameSlot.AbilityName.Text
		local techniqueCD = TechniqueIndex.Archery[techniqueName].CoolDownTime
		
		TechniqueIndex.Archery[techniqueName].CoolDown = true
		
		coolDownFrame.Size = UDim2.new(1, 0, 1, 0)
		coolDownFrame.Position = UDim2.new()
		coolDownFrame.Visible = true
		
		-- Create the tween
		local tweenInfo = TweenInfo.new(
			techniqueCD, -- Duration matches cooldown
			Enum.EasingStyle.Linear,
			Enum.EasingDirection.Out,
			0, -- Repeat count
			false -- No reverse
		)

		local tween = TS:Create(coolDownFrame, tweenInfo, {
			Size = UDim2.new(1, 0, 0, 0), -- Shrink to bottom
			Position = UDim2.new(0, 0, 1, 0) -- Shrink to bottom
		})

		tween:Play()

		-- Hide when complete
		tween.Completed:Connect(function()
			coolDownFrame.Visible = false
			TechniqueIndex.Archery[techniqueName].CoolDown = false
		end)
				
	elseif message == "More Stamina Needed" then
		--Pulse the stamina bar
	elseif message == "More Mana Needed" then
		--Pulse the mana bar
	elseif message == "Technique not binded to the slot" then
		--Put error message on screen
	end
end

UIS.InputBegan:Connect(function(input, GPE)
	if GPE or CD.cutscene.Value or CD.stun.Value or not validating() or CD.skillActive.Value or CD.decisiveShot or CD.dazed.Value then return end
	local keyCode = input.KeyCode
	local techniqueId = PlayerSettings.TechniqueLookup[keyCode]
	if keyCode == PlayerSettings.InputSettings.Block then
		States.block = true
		--debounce(.2)
		print("Block")
		if not States.block then return end
		Combat:FireServer("Block", true)
		return
	elseif techniqueId and not CD.skill then
		CD.skill = true
		local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..techniqueId]
		local techniqueName = techniqueFrameSlot.AbilityName.Text
		debounce(.1)
		print(techniqueName)
		print(TechniqueIndex)
		if TechniqueIndex.Archery[techniqueName].CoolDown then CD.skill = false return end
		task.spawn(function()
			report(techniqueId, CombatServer:InvokeServer(techniqueId, "Archery", {mouseCFrame = player:GetMouse().Hit}))
		end)
		task.wait(1)
		CD.skill = false
		return
	--[[
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 and CD.m1.Value and not CD.faint and CD.faintWindow then
		CD.faint = true
		States.faint = true
		task.wait(archerySettings.stats.SwingSpeed.Value * 1.5)
		CD.swing = false
		--faint()
		task.wait(Timing.faint)
		CD.faint = false
		return
	]]
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 then
		--funcDecisiveShot()
	end
end)

UIS.InputEnded:Connect(function(input, GPE)
	if GPE then return end

	local keyCode = input.KeyCode
	if keyCode == PlayerSettings.InputSettings.Block then
		Combat:FireServer("Block", false)
		debounce(.2)
		States.block = false
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 then
		--funcDecisiveShot()
	end
end)
