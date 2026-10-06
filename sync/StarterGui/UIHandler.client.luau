task.wait(1)
local TS = game:GetService("TweenService")
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")
local GUIService = game:GetService("GuiService")
local SoundService = game:GetService("SoundService")
local Lighting = game:GetService("Lighting")
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")
local MarketplaceService = game:GetService("MarketplaceService")

local ShimeModule = require(RS:WaitForChild("Modules"):WaitForChild("Shime"))

local player : Player = game.Players.LocalPlayer
local Mouse = game.Players.LocalPlayer:GetMouse()
local camera = game.Workspace.Camera

local CharacterHandlerEvent : RemoteEvent = RS.Events.CharacterHandler
local ReplicatorClient : RemoteEvent = RS.Events.ReplicatorClient
local ShopHandler : RemoteFunction = RS.Events.ShopHandler
local CharacterHandlerBindable : BindableEvent = RS.Events.CharacterHandlerBindable
local FinishedLoading : RemoteEvent = RS.Events.FinishedLoading
local PlayerRespawnEvent : RemoteEvent = RS.Events.PlayerRespawn
-- ShopHandler.lua creates this one at runtime instead of it living in Studio
-- already, so WaitForChild instead of indexing directly
local RobuxPurchaseClient : RemoteEvent = RS.Events:WaitForChild("RobuxPurchaseClient")

-- Must match ShopHandler.lua's ROBUX_EMOTE_PRODUCT_ID exactly
local ROBUX_EMOTE_PRODUCT_ID = 3610279343

local AbilitiesUI = player.PlayerGui.AbilitiesUI
local TechniquesUI = AbilitiesUI.Techniques
local ModeInner = AbilitiesUI.ModeBackground.ModeInner
local AwakenLabel = AbilitiesUI.ModeBackground.AwakenLabel
local BlockBarOuter = AbilitiesUI.BlockBar.BlockBarOuter
local BlockBar = AbilitiesUI.BlockBar
local PlayerUI = player.PlayerGui:WaitForChild("PlayerUI")
local WarningFrame = PlayerUI.Warning
local ParryIndicatorFrame = AbilitiesUI.ParryIndicator
local ShopKeeperUI = player.PlayerGui.ShopKeepUI
local SettingsUI = player.PlayerGui.SettingsUI

local Assets = RS.Assets
local Emotes = RS.Animations.Emotes
local StoneDummy = RS.Assets.General.StoneDummy

local TechniqueIndex = require(RS.Modules.Index.Techniques)
local MagicSpellIndex = require(RS.Modules.Index.MagicSpells)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

-- Bounded WaitForChild instead of the default (infinite, no-timeout) form —
-- PlayerData is cloned onto the player synchronously in PlayerJoin's
-- onPlayerAdded (well before the slow ProfileStore load), so this should
-- resolve almost immediately in the normal case, but the unbounded wait was
-- tripping Studio's 5-second "Infinite yield possible" heuristic at the
-- start of every session even though it does eventually resolve. A timeout
-- here just replaces that noisy engine warning with an explicit one only if
-- something is genuinely wrong.
local PlayerData = player:WaitForChild("PlayerData", 30)
if not PlayerData then
	warn("[UIHandler] PlayerData never appeared on " .. player.Name .. " after 30s — something is wrong with player join setup.")
end
local AliveData = player.Character:WaitForChild("AliveData")

GUIService.MenuOpened:Connect(function()
	print("Menu Opened")
	local a = math.random(1,10)
	if a > 5 then
		ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
			FunctionName = "QueueAudioBark",
			category = "Escape_Menu"})
	end
end)

local function SlotChanged(StringValue, value, abilityType)
	local AbilitySlotStringIndex = string.sub(StringValue.Name, -1)

	if abilityType == "Techniques" then
		TechniquesUI["TechniqueSlot" .. AbilitySlotStringIndex].AbilityName.Text = value
	end
end

for i, v : StringValue in ipairs(PlayerData.Techniques:GetChildren()) do
	v.Changed:Connect(function(value)
		SlotChanged(v, value, "Techniques")
	end)
end

PlayerData.PlayerInfo.Dabloons.Changed:Connect(function(value)
	AbilitiesUI.Money.ImageLabel.TextLabel.Text = tostring(value) .. "G"
end)

AliveData:WaitForChild("ParryIndicator").Changed:Connect(function(value)
	print("PARRY VALUE: ", value)
	if value == true then
		ParryIndicatorFrame.On.Visible = false
	else --Can Parry
		ParryIndicatorFrame.On.Visible = true
	end
end)


local BlockVolumeColors = {
	colorSteel = Color3.fromRGB(200, 212, 239),
	colorYellow = Color3.fromRGB(239, 230, 127),
	colorRed = Color3.fromRGB(239, 50, 50)
}

local originalBlockPos = BlockBar.Position
local lastBlockValue = AliveData.BlockVolume.Value

local function shakeBlockUI()
	-- A quick, jagged shake back and forth
	local shakeIntensity = 5
	local shakeInfo = TweenInfo.new(0.04, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, 0, true)

	for i = 1, 3 do
		local offset = UDim2.new(
			originalBlockPos.X.Scale,
			originalBlockPos.X.Offset + math.random(-shakeIntensity, shakeIntensity),
			originalBlockPos.Y.Scale,
			originalBlockPos.Y.Offset + math.random(-shakeIntensity, shakeIntensity)
		)
		local tween = TS:Create(BlockBar, shakeInfo, {Position = offset})
		tween:Play()
		tween.Completed:Wait()
	end
	-- Reset to original position
	BlockBar.Position = originalBlockPos
end

local function guardBreakEffect()
	-- Create a temporary white overlay for the "Burst"
	local flash = Instance.new("Frame")
	flash.Name = "BreakFlash"
	flash.Size = UDim2.new(1, 0, 1, 0)
	flash.BackgroundColor3 = Color3.new(1, 1, 1) -- Pure White
	flash.BorderSizePixel = 0
	flash.ZIndex = BlockBarOuter.ZIndex + 1
	flash.Parent = BlockBarOuter

	-- Animate the flash and a huge shake
	local flashInfo = TweenInfo.new(0.5, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)
	TS:Create(flash, flashInfo, {BackgroundTransparency = 1}):Play()

	-- Heavy "Shatter" Shake
	task.spawn(function()
		for i = 1, 6 do
			BlockBar.Position = originalBlockPos + UDim2.new(0, math.random(-12, 12), 0, math.random(-12, 12))
			task.wait(0.02)
		end
		BlockBar.Position = originalBlockPos
	end)

	-- Cleanup the flash object
	task.delay(0.6, function() flash:Destroy() end)
end

AliveData:WaitForChild("BlockVolume").Changed:Connect(function(value)
	BlockBarOuter.Size = UDim2.new(1, 0, (value / 100), 0)

	local targetColor
	if value < 20 then --Change to Red
		targetColor = BlockVolumeColors.colorRed
	elseif value < 50 then --Change to Yellow
		targetColor = BlockVolumeColors.colorYellow
	else --Change to a light blue/steel
		targetColor = BlockVolumeColors.colorSteel
	end

	TS:Create(BlockBarOuter, TweenInfo.new(0.2), {BackgroundColor3 = targetColor}):Play()

	if value < lastBlockValue then
		task.spawn(shakeBlockUI)
	end

	lastBlockValue = value

	if value <= 0 and lastBlockValue > 0 then
		task.spawn(guardBreakEffect)
	elseif value < lastBlockValue then
		task.spawn(shakeBlockUI)
	end

	lastBlockValue = value
end)

local LowHealthFrame = player.PlayerGui.PlayerUI.LowHealth.ImageLabel
local pulseInfo = TweenInfo.new(0.65, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true)
local pulseTween = TS:Create(LowHealthFrame, pulseInfo, {ImageTransparency = 0.2})

local isPulsing = false

--[[
PlayerRespawnEvent.OnClientEvent:Connect(function(category)
	print("PlayerRespawnEvent UIHandler Client, Category: ", category)
	if category == "Respawn" then

		print("Respawned, UIHandler")

		-- Hide the UI entirely
		if isPulsing then
			pulseTween:Cancel()
			isPulsing = false
		end
		LowHealthFrame.ImageTransparency = 1
	end
end)
]]

player.Character:WaitForChild("Humanoid").HealthChanged:Connect(function(health)
	local maxHealth = player.Character.Humanoid.MaxHealth
	local healthRatio = health / maxHealth

	if healthRatio < 0.2 then
		-- Start pulsing the LowHealthFrame
		if not isPulsing then
			isPulsing = true
			LowHealthFrame.ImageTransparency = 0.7 -- Set a starting point for the fade
			LowHealthFrame.Visible = true
			pulseTween:Play()
		end
	elseif healthRatio < 0.5 then
		-- Stop the pulse, leave the screen slightly red
		if isPulsing then
			pulseTween:Cancel()
			LowHealthFrame.Visible = false
			isPulsing = false
		end
		LowHealthFrame.ImageTransparency = 1
	else
		-- Hide the UI entirely
		if isPulsing then
			pulseTween:Cancel()
			isPulsing = false
		end
		LowHealthFrame.Visible = false
		LowHealthFrame.ImageTransparency = 1
	end
end)

local ModeBar : NumberValue = player.PlayerData.PlayerInfo.ModeBar
local ModeActive : BoolValue = player.PlayerData.PlayerInfo.Mode

local Shimmer = ShimeModule.new(ModeInner, 2)

local AwakenReadySFXFlag : boolean = false

-- ModeBar.Value is left at 350 (not reset to 0) by CharacterManager while Mode
-- is active, purely so the bar itself stays visually full — but this handler
-- previously treated "value >= 350" as the one and only "ready to Awaken"
-- signal, with no awareness of whether Mode was already active. Activating
-- Mode fires CharacterHandlerEvent's "Activate Mode" (hides AwakenLabel)
-- immediately before also setting ModeBar.Value = 350, which — since the bar
-- was already just above 350 to pass the activation gate — is itself a
-- .Changed-firing decrease, re-running this handler and re-showing the label
-- right after "Activate Mode" had just hidden it. That's what read as
-- "the Awaken [G] text was still there after I popped it." Gating on
-- ModeActive.Value here means a full bar only shows the prompt when Mode
-- isn't already running.
local function updateModeBar(value)
	ModeInner.Size = UDim2.new(value / 350, 0, 1, 0)
	if value > 2.5 then
		ModeInner.UIStroke.Enabled = true
	else
		ModeInner.UIStroke.Enabled = false
	end
	if value >= 350 and not ModeActive.Value then
		ModeInner.Size = UDim2.new(350 / 350, 0, 1, 0)
		AwakenLabel.Visible = true
		Shimmer:Play()

		if not AwakenReadySFXFlag then
			AwakenReadySFXFlag = true
			ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Awakening_Ready"})
			--SoundDispatcher.QueueAudioBark("Awakening_Ready")
		end
	end
end

ModeBar.Changed:Connect(updateModeBar)

-- Mode can also flip to true (Activate Mode) or false (End Mode / mode timer
-- expiring) without ModeBar.Value itself changing on that exact frame — e.g.
-- ModeBar was already sitting at exactly 350 from the ready state, so setting
-- it to 350 again doesn't fire .Changed at all, and nothing would otherwise
-- re-run this check to hide the label. Re-evaluating on Mode.Changed too
-- closes that gap independently of whatever CharacterHandlerEvent race
-- happens to occur.
ModeActive.Changed:Connect(function()
	updateModeBar(ModeBar.Value)
end)

local CharacterColors = {
	Quagmire = Color3.new(0.203922, 0.376471, 1),
	MadDog = Color3.new(1, 0.341176, 0.352941),
	SuperdWarrior = Color3.new(0.262745, 1, 0.372549),
	FallenNobel = Color3.new(0.576471, 0.490196, 1),
	LoneArcher = Color3.new(0.968627, 1, 0.807843),
	WaterGoddess = Color3.new(0.509804, 0.572549, 0.839216)
}

local isMobile = UIS.TouchEnabled and not UIS.MouseEnabled

local TechniqueSlotPositionsNonAwaken = {
	TechniqueSlot1 = UDim2.new(0.214, 0, 0.181, 0),
	TechniqueSlot2 = UDim2.new(0.414, 0, 0.181, 0),
	TechniqueSlot3 = UDim2.new(0.614, 0,0.181, 0),
	TechniqueSlot4 = UDim2.new(),
	TechniqueSlot5 = UDim2.new()
}

local TechniqueSlotPositionsAwaken = {
	TechniqueSlot1 = UDim2.new(0, 0, 0.181, 0),
	TechniqueSlot2 = UDim2.new(.2, 0, 0.181, 0),
	TechniqueSlot3 = UDim2.new(.4, 0, 0.181, 0),
	TechniqueSlot4 = UDim2.new(.6, 0, 0.181, 0),
	TechniqueSlot5 = UDim2.new(.8, 0, 0.181, 0),
}

--[[
local TechniqueSlotPositionsAwaken = {
	TechniqueSlot1 = UDim2.new(0.425, 0, 0.7, 0),
	TechniqueSlot2 = UDim2.new(0.175, 0, 0.7, 0),
	TechniqueSlot3 = UDim2.new(0.125, 0, 0.425, 0),
	TechniqueSlot4 = UDim2.new(0.3, 0, 0.2, 0),
	TechniqueSlot5 = UDim2.new(0.475, 0, 0.425, 0)
}
]]

-- Track concurrent In Combat calls
local combatCounter = 0
local latestCombatId = 0

--local slotTweenInfo = TweenInfo.new(0.35, Enum.EasingStyle.Bounce, Enum.EasingDirection.Out)

-- Ability cooldown state lives in the required Techniques/MagicSpells module
-- tables (require() returns the same cached table everywhere on this client),
-- which GeneralTool mutates. GeneralTool's own ResetCooldowns() can't cover
-- death: the tool script is destroyed with the weapons and the server fires
-- "New Character" BEFORE re-equipping the tool, so no tool script is listening
-- when that event arrives — flags stayed stuck on cooldown across deaths.
-- This script survives respawn, so the reset lives here instead.
local function ResetAbilityCooldowns()
	for _, skillData in pairs(TechniqueIndex.Melee) do
		skillData.CoolDown = false
	end
	for _, skillData in pairs(TechniqueIndex.Archery) do
		skillData.CoolDown = false
	end
	for _, spellData in pairs(MagicSpellIndex.Magic) do
		spellData.CoolDown = false
	end

	for _, slot in pairs(TechniquesUI:GetChildren()) do
		if slot:IsA("Frame") and string.find(slot.Name, "TechniqueSlot") then
			local coolDownFrame = slot:FindFirstChild("CoolDownFrame")
			if coolDownFrame then
				coolDownFrame.Visible = false
				-- Destroying the gradient also orphans any cooldown tween the dead
				-- tool script left running on it; GeneralTool's report() recreates
				-- the gradient the next time it puts this slot on cooldown
				local cdGradient = coolDownFrame:FindFirstChildOfClass("UIGradient")
				if cdGradient then
					cdGradient:Destroy()
				end
			end

			local qteFrame = slot:FindFirstChild("QTEFrame")
			if qteFrame then
				qteFrame:Destroy()
			end
		end
	end
end

CharacterHandlerEvent.OnClientEvent:Connect(function(data, data2)
	if data == "New Character" then -- Change Color
		ResetAbilityCooldowns()
		Shimmer:Pause()
		ModeInner.BackgroundColor3 = CharacterColors[player.PlayerData.PlayerInfo.SelectedCharacter.Value]
		ModeInner.UIStroke.Color = CharacterColors[player.PlayerData.PlayerInfo.SelectedCharacter.Value]
		AwakenLabel.Visible = false
		local nonAwakenPositions = TechniqueSlotPositionsNonAwaken
		TechniquesUI.TechniqueSlot1.Position = nonAwakenPositions.TechniqueSlot1
		TechniquesUI.TechniqueSlot2.Position = nonAwakenPositions.TechniqueSlot2
		TechniquesUI.TechniqueSlot3.Position = nonAwakenPositions.TechniqueSlot3
		TechniquesUI.TechniqueSlot4.Visible = false
		TechniquesUI.TechniqueSlot5.Visible = false

		print("Error1 [Client - 0=1]: CharacterHandler Connection")

		Shimmer:UpdateColor()

		print("Respawn Check 1")

		-- Hide the UI entirely
		if isPulsing then
			pulseTween:Cancel()
			isPulsing = false
		end
		LowHealthFrame.ImageTransparency = 1

		--hideParryIndicator()
	elseif data == "Activate Mode" then
		AwakenLabel.Visible = false
		TechniquesUI.TechniqueSlot4.Visible = true
		TechniquesUI.TechniqueSlot5.Visible = true

		--[[
		local awakenPositions = TechniqueSlotPositionsAwaken
		for i = 1, 5 do
			local slotName = "TechniqueSlot" .. i
			local slot = TechniquesUI:FindFirstChild(slotName)
			if slot and awakenPositions[slotName] then
				TS:Create(slot, slotTweenInfo, {Position = awakenPositions[slotName]}):Play()
			end
		end
		]]

		Shimmer:Play()
	elseif data == "End Mode" then
		AwakenLabel.Visible = false
		AwakenReadySFXFlag = false
		--[[
		local nonAwakenPositions = TechniqueSlotPositionsNonAwaken
		for i = 1, 3 do
			local slotName = "TechniqueSlot" .. i
			local slot = TechniquesUI:FindFirstChild(slotName)
			if slot and nonAwakenPositions[slotName] then
				TS:Create(slot, slotTweenInfo, {Position = nonAwakenPositions[slotName]}):Play()
			end
		end
		]]

		TechniquesUI.TechniqueSlot4.Visible = false
		TechniquesUI.TechniqueSlot5.Visible = false
		Shimmer:Pause()
	elseif data == "Comment" then
		latestCombatId += 1
		local currentId = latestCombatId

		combatCounter += 1
		WarningFrame.Visible = true
		WarningFrame.TextLabel.Text = data2

		task.delay(3, function()
			-- Only hide if this was the latest call AND no newer ones came after
			if currentId == latestCombatId then
				combatCounter -= 1
				if combatCounter <= 0 then
					combatCounter = 0
					WarningFrame.Visible = false
				end
			end
			task.wait(5)
			WarningFrame.Visible = false
		end)
	elseif data == "In Combat" then
		latestCombatId += 1
		local currentId = latestCombatId

		combatCounter += 1
		WarningFrame.Visible = true
		WarningFrame.TextLabel.Text = "In Combat, please wait: " .. data2 .. " Seconds"

		task.delay(3, function()
			-- Only hide if this was the latest call AND no newer ones came after
			if currentId == latestCombatId then
				combatCounter -= 1
				if combatCounter <= 0 then
					combatCounter = 0
					WarningFrame.Visible = false
				end
			end
			task.wait(5)
			WarningFrame.Visible = false
		end)
	elseif data == "Respawn" then
		Shimmer:Pause()

		-- The server hands physics back after respawn while the local humanoid is
		-- still stuck in the Physics state, and nothing else client-side ever
		-- leaves it — kick it upright or the character stays limp/uncontrollable
		task.spawn(function()
			local char = player.Character
			local hum = char and char:FindFirstChild("Humanoid")
			if hum then
				hum:ChangeState(Enum.HumanoidStateType.GettingUp)
			end
		end)

		--Reset CoolDowns
		--hideParryIndicator()

		-- Reset Magic Spell cooldowns
		task.spawn(function()
			for spellName, spellData in pairs(MagicSpellIndex.Magic) do
				if spellData.CoolDown == true then
					spellData.CoolDown = false
				end
			end
		end)

		task.spawn(function()
			-- Reset Technique cooldowns (Melee)
			if TechniqueIndex.Melee then
				for techniqueName, techniqueData in pairs(TechniqueIndex.Melee) do
					if techniqueData.CoolDown == true then
						techniqueData.CoolDown = false
					end
				end
			end
		end)

		task.spawn(function()
			-- Reset Technique cooldowns (Archery)
			if TechniqueIndex.Archery then
				for techniqueName, techniqueData in pairs(TechniqueIndex.Archery) do
					if techniqueData.CoolDown == true then
						techniqueData.CoolDown = false
					end
				end
			end
		end)
	elseif data == "ShopKeep" then
		if data2 then --true
			ShopKeeperUI.Enabled = true
		else
			ShopKeeperUI.Enabled = false
		end
	elseif data == "ShopKeep Finished" then
		leftShop()
	elseif data == "Settings" then
		SettingsUI.Enabled = data2
	end
end)

CharacterHandlerBindable.Event:Connect(function(data, data2)
	if data == "Settings" then
		SettingsUI.Enabled = data2
	end
end)

-- Shop Keep UI --

local ShopKeepUIFrame = ShopKeeperUI.Frame
local BuyButton : ImageButton = ShopKeeperUI.Frame.Buy
local RobuxButton : ImageButton = ShopKeeperUI.Frame.RobuxBuy
local LeaveButton : ImageButton = ShopKeeperUI.Frame.Leave
local Stalls = workspace:WaitForChild("Stalls")
local cameraPart = Stalls:FindFirstChild("EmoteShop"):FindFirstChild("Stall"):FindFirstChild("CameraPart")

local Mystic_Shop_Keep_Sound = nil
local OGDensity = .385
local OGBirghtness = 6
local OGClockTime = 14.5
local OGEnviromentDiffuseScale = .746
local OGTintColor = Lighting.ColorCorrection.TintColor
local NightTintColor = Color3.fromRGB(166, 193, 255)

local NightSkyBox = RS.Lighting.NightSky

local lightingTweenInfo = TweenInfo.new(
	2.5, -- Duration
	Enum.EasingStyle.Quad, -- Easing style
	Enum.EasingDirection.Out -- Easing direction
)

ShopKeeperUI:GetPropertyChangedSignal("Enabled"):Connect(function()
	if ShopKeeperUI.Enabled then
		print("ShopKeep Enabled")

		-- Safety Check: If a sound already exists, destroy it before making a new one
		-- This prevents multiple sounds from piling up no matter what happens
		if Mystic_Shop_Keep_Sound then
			Mystic_Shop_Keep_Sound:Destroy()
		end

		Mystic_Shop_Keep_Sound = Instance.new("Sound")
		Mystic_Shop_Keep_Sound.SoundId = "rbxassetid://113655566224159"
		Mystic_Shop_Keep_Sound.Volume = 0.2
		Mystic_Shop_Keep_Sound.Looped = true
		Mystic_Shop_Keep_Sound.Parent = SoundService
		Mystic_Shop_Keep_Sound:Play()

		camera.CameraType = Enum.CameraType.Scriptable
		camera.FieldOfView = 40
		local tweenInfo = TweenInfo.new(1, Enum.EasingStyle.Cubic, Enum.EasingDirection.InOut, 0, false, 0)

		local tween = TS:Create(camera, tweenInfo, {CFrame = cameraPart.CFrame})
		tween:Play()

		local densityTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Density = .9})
		local BrightnessTween = TS:Create(Lighting, lightingTweenInfo, {Brightness = 2})
		local ClockTimeTween = TS:Create(Lighting, lightingTweenInfo, {ClockTime = 23.7})
		local EnviromentDiffuseScaleTween = TS:Create(Lighting, lightingTweenInfo, {EnvironmentDiffuseScale = .5})
		local ExposureCompensationTween = TS:Create(Lighting, lightingTweenInfo, {ExposureCompensation = 1.5})
		local TintColorTween = TS:Create(Lighting.ColorCorrection, lightingTweenInfo, {TintColor = NightTintColor})

		densityTween:Play()
		BrightnessTween:Play()
		ClockTimeTween:Play()
		ExposureCompensationTween:Play()
		EnviromentDiffuseScaleTween:Play()
		TintColorTween:Play()

		AliveData:FindFirstChild("Cutscene").Value = true

		ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
			FunctionName = "QueueAudioBark",
			category = "Shop_Open"})

		ShopKeepUIFrame.DabloonCount.Text = "You have " .. PlayerData:FindFirstChild("PlayerInfo"):FindFirstChild("Dabloons").Value .. " Dabloons"

		local NightSky = NightSkyBox:Clone()
		NightSky.Parent = Lighting
	end
end)

function leftShop()
	ShopKeeperUI.Enabled = false
	local fadeOutInfo = TweenInfo.new(1.5, Enum.EasingStyle.Linear)
	local fadeOutTween = TS:Create(Mystic_Shop_Keep_Sound, fadeOutInfo, {Volume = 0})

	fadeOutTween:Play()

	-- Use task.spawn so we don't yield the main thread while waiting
	--task.spawn(function()
	local densityTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Density = OGDensity})
	local BrightnessTween = TS:Create(Lighting, lightingTweenInfo, {Brightness = OGBirghtness})
	local ClockTimeTween = TS:Create(Lighting, lightingTweenInfo, {ClockTime = OGClockTime})
	local EnviromentDiffuseScaleTween = TS:Create(Lighting, lightingTweenInfo, {EnvironmentDiffuseScale = OGEnviromentDiffuseScale})
	local ExposureCompensationTween = TS:Create(Lighting, lightingTweenInfo, {ExposureCompensation = .2})
	local TintColorTween = TS:Create(Lighting.ColorCorrection, lightingTweenInfo, {TintColor = OGTintColor})

	densityTween:Play()
	BrightnessTween:Play()
	ClockTimeTween:Play()
	EnviromentDiffuseScaleTween:Play()
	ExposureCompensationTween:Play()
	TintColorTween:Play()

	camera.CameraType = Enum.CameraType.Custom

	AliveData:FindFirstChild("Cutscene").Value = false

	task.spawn(function()
		Lighting:FindFirstChild("NightSky"):Destroy()
	end)

	fadeOutTween.Completed:Wait()

	-- Safety check: ensure they didn't quickly re-open the UI during the fade
	--if not ShopKeeperUI.Enabled then
	Mystic_Shop_Keep_Sound:Stop()
	print("destroying music")
	Mystic_Shop_Keep_Sound:Destroy()
	--end

	--ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
	--	FunctionName = "QueueAudioBark",
	--	category = "Sigh"})

	task.wait(2)

	CharacterHandlerEvent:FireServer("Proximity_Button")
end

local buyingDebounce = false

BuyButton.Activated:Connect(function()
	if buyingDebounce then return end
	buyingDebounce = true

	-- Server owns the transaction, the shopkeep/chest/doll animations, and the emote roll.
	-- InvokeServer (not FireServer) so the result table actually comes back.
	local data = ShopHandler:InvokeServer("Buying Emote")

	if not data or not data.Success then
		if data.Reason == "AllOwned" then
			ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "No_More_Emotes"})

			WarningFrame.Visible = true
			WarningFrame.TextLabel.Text = "No More Emotes Left"

			task.delay(3, function()
				task.wait(2)
				WarningFrame.Visible = false
			end)
		else
			ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Too_Broke"})

			WarningFrame.Visible = true
			WarningFrame.TextLabel.Text = "More Dabloons Needed"

			task.delay(3, function()
				task.wait(2)
				WarningFrame.Visible = false
			end)
		end

	else --Buy Active — server already took the money and is playing the performance
		ShopKeeperUI.Enabled = false

		task.wait(7)

		WarningFrame.Visible = true
		WarningFrame.TextLabel.Text = "You got: " .. data.EmoteName .. "!"
		task.delay(3, function()
			WarningFrame.Visible = false
		end)

		--task.wait(4) -- let the buyer watch the shopkeep performance before the camera returns

		--leftShop()
	end

	buyingDebounce = false
end)

LeaveButton.Activated:Connect(function()
	leftShop()
end)

local robuxBuyingDebounce = false

RobuxButton.Activated:Connect(function()
	if robuxBuyingDebounce then return end
	robuxBuyingDebounce = true

	-- Ask first so the purchase prompt never opens once every emote is
	-- already owned — no point letting someone spend Robux for nothing.
	local hasUnowned = ShopHandler:InvokeServer("Has Unowned Emotes")
	if not hasUnowned then
		WarningFrame.Visible = true
		WarningFrame.TextLabel.Text = "You already own every emote!"
		task.delay(3, function()
			WarningFrame.Visible = false
		end)
		robuxBuyingDebounce = false
		return
	end

	-- The purchase itself is resolved server-side in ShopHandler.lua's
	-- MarketplaceService.ProcessReceipt, which fires RobuxPurchaseClient once
	-- it's actually granted — that can happen well after this prompt closes.
	MarketplaceService:PromptProductPurchase(player, ROBUX_EMOTE_PRODUCT_ID)

	task.wait(1)
	robuxBuyingDebounce = false
end)

RobuxPurchaseClient.OnClientEvent:Connect(function(data)
	if not data or not data.Success then return end

	WarningFrame.Visible = true
	if data.AllOwned then
		WarningFrame.TextLabel.Text = "You already own every emote! +100 Dabloons"
	else
		WarningFrame.TextLabel.Text = "You got: " .. data.EmoteName .. "!"
	end

	task.delay(3, function()
		WarningFrame.Visible = false
	end)
end)

AliveData:FindFirstChild("Stun").Changed:Connect(function()
	if AliveData:FindFirstChild("Stun").Value == true then
		if ShopKeeperUI.Enabled then
			leftShop()
		end
	end
end)

-- ==========================================
--  EMOTE INVENTORY UI
-- ==========================================
-- Own ScreenGui (NOT inside EmoteWheel — that GUI's Enabled toggles with the
-- hold-to-open key, which would hide the inventory the moment you release it)

local EmoteInventoryGui : ScreenGui = player.PlayerGui:WaitForChild("EmoteInventory")
local InventoryFrame = EmoteInventoryGui:WaitForChild("Main")
local EmoteGrid : ScrollingFrame = InventoryFrame:WaitForChild("EmoteGrid")
local TileTemplate = EmoteGrid:WaitForChild("TileTemplate")
local SlotBar = InventoryFrame:WaitForChild("SlotBar")

local EmoteWheelGUI = player.PlayerGui:WaitForChild("EmoteWheel")
local CustomizeButton = EmoteWheelGUI:WaitForChild("ImageLabel"):WaitForChild("Customize")

--the function for hiding the emotewheel when clicking out of it
local EmoteWheelBackgroundButton = EmoteWheelGUI:WaitForChild("BackgroundButton")
EmoteWheelBackgroundButton.Activated:Connect(function()
	CharacterHandlerBindable:Fire("EmoteWheelGUIHandler", false)
end)

local selectedEmote = nil
local currentLoadout = {}

local function getViewportAnimator(dummy)
	local host = dummy:FindFirstChildOfClass("Humanoid") or dummy:FindFirstChildOfClass("AnimationController")
	if not host then return nil end
	local animator = host:FindFirstChildOfClass("Animator")
	if not animator then
		animator = Instance.new("Animator")
		animator.Parent = host
	end
	return animator
end

local function updateSlotBar()
	for i = 1, 5 do
		local slotButton = SlotBar:FindFirstChild(tostring(i))
		if slotButton then
			local assigned = currentLoadout[i]
			slotButton.SlotEmote.Text = (assigned ~= nil and assigned ~= "") and assigned or "Empty"
			-- Slots light up while an emote is selected, prompting "now pick a slot"
			slotButton.UIStroke.Enabled = selectedEmote ~= nil
		end
	end
end

local function setSelectedEmote(emoteName, selectedTile)
	selectedEmote = emoteName
	for _, child in ipairs(EmoteGrid:GetChildren()) do
		if child:IsA("GuiButton") and child ~= TileTemplate then
			child.UIStroke.Enabled = (child == selectedTile)
		end
	end
	updateSlotBar()
end

local function clearInventoryTiles()
	for _, child in ipairs(EmoteGrid:GetChildren()) do
		if child:IsA("GuiButton") and child ~= TileTemplate then
			child:Destroy()
		end
	end
end

local function buildEmoteTile(emoteName)
	local emoteAnimation = Emotes:FindFirstChild(emoteName)
	if not emoteAnimation then return end -- owned but removed from the catalog

	local tile = TileTemplate:Clone()
	tile.Name = emoteName
	tile.EmoteName.Text = emoteName
	tile.Visible = true
	tile.Parent = EmoteGrid

	-- Hover-animate: track is loaded lazily on FIRST hover, then played/stopped
	-- on enter/leave. Idle viewports with a static dummy cost almost nothing.
	local hoverTrack = nil
	tile.MouseEnter:Connect(function()
		if not hoverTrack then
			local dummy = tile.ViewportFrame.WorldModel:FindFirstChildOfClass("Model")
			local animator = dummy and getViewportAnimator(dummy)
			if animator then
				local animClone = Instance.new("Animation")
				animClone.AnimationId = emoteAnimation.AnimationId
				hoverTrack = animator:LoadAnimation(animClone)
				hoverTrack.Looped = true
			end
		end
		if hoverTrack then hoverTrack:Play() end
	end)
	tile.MouseLeave:Connect(function()
		if hoverTrack then hoverTrack:Stop() end
	end)

	tile.Activated:Connect(function()
		setSelectedEmote(emoteName, tile)
	end)
end

local function openEmoteInventory()
	-- Server owns the truth: owned list + current loadout come back together
	local data = ShopHandler:InvokeServer("Get Emotes")
	if not data then return end

	currentLoadout = data.Loadout or {}
	selectedEmote = nil

	clearInventoryTiles()
	for _, emoteName in ipairs(data.Emotes or {}) do
		buildEmoteTile(emoteName)
	end

	updateSlotBar()
	EmoteInventoryGui.Enabled = true
end

-- Customize doubles as the close button: it toggles the inventory and
-- relabels itself so the player knows the same button gets them out
CustomizeButton.Activated:Connect(function()
	if EmoteInventoryGui.Enabled then
		EmoteInventoryGui.Enabled = false
		CustomizeButton.TextLabel.Text = "Customize"
	else
		--CharacterHandlerBindable:Fire(false)
		openEmoteInventory()
		CustomizeButton.TextLabel.Text = "Exit"
	end
end)

for i = 1, 5 do
	task.spawn(function()
		local slotButton = SlotBar:WaitForChild(tostring(i))
		slotButton.Activated:Connect(function()
			if not selectedEmote then return end
			-- Server validates ownership, saves the loadout, and sets the Animate
			-- script's StringValue — the wheel updates itself from the replication
			local result = ShopHandler:InvokeServer("Equip Emote", {Slot = i, Emote = selectedEmote})
			if result and result.Success then
				currentLoadout = result.Loadout or currentLoadout
			end
			setSelectedEmote(nil, nil)
		end)
	end)
end

-- ========================================== --
--  Settings UI
-- ========================================== --

local SettingsGrid = SettingsUI.Main.SettingsGrid

local BackgroundButton = SettingsUI.BackgroundButton
BackgroundButton.Activated:Connect(function() SettingsUI.Enabled = false end)

local SETTING_ON_COLOR = Color3.fromRGB(86, 255, 83)
local SETTING_OFF_COLOR = Color3.fromRGB(255, 75, 78)
local SETTING_TWEENINFO = TweenInfo.new(0.18, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)

-- Current values, readable from anywhere in this script
local UserSettings = {
	CameraShake = true,
	AutoRun = false,
	GlobalSFX = 1,
	VoiceSFX = 1,
}

-- Base: turns a row (ScrollerBG > ScrollerUpper > TextButton) into an on/off
-- switch. ScrollerUpper tweens green when on, red when off.
local function createToggle(row : Frame, settingName : string, startValue : boolean, onChanged)
	local scrollerUpper = row.ScrollerBG.ScrollerUpper
	local button = scrollerUpper.TextButton

	-- The button's position/anchor as built in Studio = its look for startValue;
	-- the other state mirrors it to the opposite side of the X axis
	local startPosition = button.Position
	local startAnchor = button.AnchorPoint
	local mirroredPosition = UDim2.new(1 - startPosition.X.Scale, -startPosition.X.Offset, startPosition.Y.Scale, startPosition.Y.Offset)
	local mirroredAnchor = Vector2.new(1 - startAnchor.X, startAnchor.Y)

	-- Debounce so spam-clicking mid-tween can't desync the visual state from
	-- UserSettings[settingName] (each click flips the value and re-tweens
	-- from wherever the previous tween currently is).
	local flag = false

	local function applyVisual(state, instant)
		local targetColor = state and SETTING_ON_COLOR or SETTING_OFF_COLOR
		local targetPosition = (state == startValue) and startPosition or mirroredPosition
		local targetAnchor = (state == startValue) and startAnchor or mirroredAnchor
		if instant then
			scrollerUpper.BackgroundColor3 = targetColor
			button.Position = targetPosition
			button.AnchorPoint = targetAnchor
		else
			TS:Create(scrollerUpper, SETTING_TWEENINFO, {BackgroundColor3 = targetColor}):Play()
			TS:Create(button, SETTING_TWEENINFO, {Position = targetPosition, AnchorPoint = targetAnchor}):Play()
		end
	end
	
	button.Activated:Connect(function()
		if flag then return end
		flag = true

		UserSettings[settingName] = not UserSettings[settingName]
		applyVisual(UserSettings[settingName], false)
		-- Persisted rows fire UserSettingsBindable themselves via onChanged ->
		-- PlayerSettings.SetPreference; firing it here too would double-fire
		if onChanged then onChanged(UserSettings[settingName]) end

		task.delay(SETTING_TWEENINFO.Time, function()
			flag = false
		end)
	end)

	UserSettings[settingName] = startValue
	applyVisual(startValue, true)
end

-- Base: turns a row into a 0-1 drag slider (mouse + touch). Rows with
-- VolumeOn/VolumeOff icons get the icon swap automatically.
local function createSlider(row : Frame, settingName : string, startValue : number, onChanged)
	local scrollerBG = row.ScrollerBG
	local scrollerUpper = scrollerBG.ScrollerUpper
	local button = scrollerUpper.TextButton
	local volumeOn = row:FindFirstChild("VolumeOn")
	local volumeOff = row:FindFirstChild("VolumeOff")

	local sliding = false
	local minVisualLimit = 0 -- bump to e.g. 0.05 to keep a sliver of bar visible at 0

	local function applyValue(actualValue, visualPercent)
		UserSettings[settingName] = actualValue
		scrollerUpper.Size = UDim2.new(visualPercent, 0, 1, 0)

		if volumeOn and volumeOff then
			volumeOn.Visible = actualValue > 0
			volumeOff.Visible = actualValue <= 0
		end

		-- Persisted rows fire UserSettingsBindable themselves via onChanged ->
		-- PlayerSettings.SetPreference; firing it here too would double-fire
		if onChanged then onChanged(actualValue) end
	end

	local function updateFromInput(inputPosition)
		local rawPercent = (inputPosition.X - scrollerBG.AbsolutePosition.X) / scrollerBG.AbsoluteSize.X
		local visualPercent = math.clamp(rawPercent, minVisualLimit, 1)
		-- Remap so the actual value hits exactly 0 at the visual minimum
		local actualValue = (visualPercent - minVisualLimit) / (1 - minVisualLimit)
		applyValue(actualValue, visualPercent)
	end

	button.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1
			or input.UserInputType == Enum.UserInputType.Touch then
			sliding = true
			updateFromInput(input.Position)
		end
	end)

	-- Global listeners so the drag keeps tracking when the pointer leaves the bar
	UIS.InputChanged:Connect(function(input)
		if not sliding then return end
		if input.UserInputType == Enum.UserInputType.MouseMovement
			or input.UserInputType == Enum.UserInputType.Touch then
			updateFromInput(input.Position)
		end
	end)

	UIS.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1
			or input.UserInputType == Enum.UserInputType.Touch then
			sliding = false
		end
	end)

	applyValue(startValue, math.clamp(startValue * (1 - minVisualLimit) + minVisualLimit, 0, 1))
end

-- ===== The four rows: connect the real behavior inside the callbacks =====

-- Start values come FROM the module so the UI always matches the real setting
-- (UIHandler re-runs on respawn; the module keeps the values for the session)
-- SetPreference writes InputSettings, fires UserSettingsBindable, AND saves to
-- the profile (ShopHandler "Save Settings") in one call — see PlayerSettings.lua
createToggle(SettingsGrid["4CameraShakeToggle"], "4CameraShake", PlayerSettings.InputSettings.CameraShake ~= false, function(state)
	PlayerSettings.SetPreference("CameraShake", state)
end)

createToggle(SettingsGrid["3AutoRunToggle"], "3AutoRun", PlayerSettings.InputSettings.AutoRun == true, function(state)
	PlayerSettings.SetPreference("AutoRun", state)
end)

createToggle(SettingsGrid["5Day/NightToggle"], "Day/Night", true, function(state)
	if state then
		local densityTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Density = OGDensity})
		local BrightnessTween = TS:Create(Lighting, lightingTweenInfo, {Brightness = OGBirghtness})
		local ClockTimeTween = TS:Create(Lighting, lightingTweenInfo, {ClockTime = OGClockTime})
		local EnviromentDiffuseScaleTween = TS:Create(Lighting, lightingTweenInfo, {EnvironmentDiffuseScale = OGEnviromentDiffuseScale})
		local ExposureCompensationTween = TS:Create(Lighting, lightingTweenInfo, {ExposureCompensation = .2})
		local TintColorTween = TS:Create(Lighting.ColorCorrection, lightingTweenInfo, {TintColor = OGTintColor})

		densityTween:Play()
		BrightnessTween:Play()
		ClockTimeTween:Play()
		ExposureCompensationTween:Play()
		EnviromentDiffuseScaleTween:Play()
		TintColorTween:Play()

		Lighting:FindFirstChild("NightSky"):Destroy()
	else --Night
		local densityTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Density = .6})
		local BrightnessTween = TS:Create(Lighting, lightingTweenInfo, {Brightness = 2})
		local ClockTimeTween = TS:Create(Lighting, lightingTweenInfo, {ClockTime = 23.7})
		local EnviromentDiffuseScaleTween = TS:Create(Lighting, lightingTweenInfo, {EnvironmentDiffuseScale = .5})
		local ExposureCompensationTween = TS:Create(Lighting, lightingTweenInfo, {ExposureCompensation = 1.5})
		local TintColorTween = TS:Create(Lighting.ColorCorrection, lightingTweenInfo, {TintColor = NightTintColor})

		densityTween:Play()
		BrightnessTween:Play()
		ClockTimeTween:Play()
		EnviromentDiffuseScaleTween:Play()
		ExposureCompensationTween:Play()
		TintColorTween:Play()

		local NightSky = NightSkyBox:Clone()
		NightSky.Parent = Lighting
	end
end)


createSlider(SettingsGrid["0VoiceSlider"], "0VoiceSlider", PlayerSettings.InputSettings.VoiceSFX or 1, function(value)
	print("VoiceSFX Slider Value: ", value)
	PlayerSettings.SetPreference("VoiceSFX", value)
	-- TODO connect: e.g. SoundService.VoiceSFXGroup.Volume = value
end)

createSlider(SettingsGrid["1MovesetSlider"], "1MovesetSlider", PlayerSettings.InputSettings.MovesetSFX or 1, function(value)
	PlayerSettings.SetPreference("MovesetSFX", value)
end)

-- Was reading MovesetSFX instead of MovementSFX for the starting value
createSlider(SettingsGrid["2MovementSlider"], "2MovementSlider", PlayerSettings.InputSettings.MovementSFX or 1, function(value)
	PlayerSettings.SetPreference("MovementSFX", value)
end)




AbilitiesUI.Money.ImageLabel.TextLabel.Text = tostring(PlayerData.PlayerInfo.Dabloons.Value) .. "G"

-- ==========================================
--  MOBILE UI
-- ==========================================
-- isMobile is declared earlier (near the Technique position tables) so the
-- Activate/End Mode handlers above can already pick the mobile-spread layout

if isMobile then
	AbilitiesUI.ModeBackground:FindFirstChild("AwakenLabel").Text = "Press to Awaken"

	-- Moved up from Y=.3 and widened the group's footprint so bigger slots
	-- (below) have room to breathe instead of crowding/overlapping each other
	--[[
	AbilitiesUI.Techniques.Position = UDim2.new(-0.025, 0, .2, 0)

	for i = 1, 5 do
		local slot = AbilitiesUI.Techniques:FindFirstChild("TechniqueSlot" .. i)
		if slot then
			-- Bumped from 0.3 to 0.35 per your target
			slot.Size = UDim2.new(0.35, 0, 0.35, 0)
		end
	end
	]]

	-- ==========================================
	--  MOBILE SHIFT LOCK
	-- ==========================================
	-- No physical Shift key on touch, so this drives AutoRotate + CameraOffset
	-- manually (same knobs ScriptA.lua's cutscene override already uses) instead
	-- of depending on the default PlayerModule's internal mouse-lock controller.
	local SHIFTLOCK_ACTIVE_COLOR = Color3.fromRGB(84, 189, 255) -- #54bdff
	local SHIFTLOCK_INACTIVE_COLOR = Color3.fromRGB(255, 255, 255)

	local MobileControlsUI = player.PlayerGui:WaitForChild("MobileControlsUI")
	local ShiftLockBtn = MobileControlsUI.ShiftLockFrame.FrameBtn
	local ShiftLockIcon = MobileControlsUI.ShiftLockFrame.ImageLabel

	local shiftLockActive = false
	local shiftLockRenderConn = nil

	local function setShiftLockVisual(active)
		ShiftLockIcon.ImageColor3 = active and SHIFTLOCK_ACTIVE_COLOR or SHIFTLOCK_INACTIVE_COLOR
	end

	local function disableShiftLock()
		shiftLockActive = false
		setShiftLockVisual(false)

		if shiftLockRenderConn then
			shiftLockRenderConn:Disconnect()
			shiftLockRenderConn = nil
		end

		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.AutoRotate = true
			hum.CameraOffset = Vector3.new(0, 0, 0)
		end
	end

	local function enableShiftLock()
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		local rootPart = char and char:FindFirstChild("HumanoidRootPart")
		if not (hum and rootPart) then return end

		shiftLockActive = true
		setShiftLockVisual(true)

		hum.AutoRotate = false
		hum.CameraOffset = Vector3.new(1.75, 0, 0) -- classic over-the-shoulder offset

		shiftLockRenderConn = RunService.RenderStepped:Connect(function()
			local lookVector = camera.CFrame.LookVector
			rootPart.CFrame = CFrame.new(rootPart.Position, rootPart.Position + Vector3.new(lookVector.X, 0, lookVector.Z))
		end)
	end

	ShiftLockBtn.MouseButton1Down:Connect(function()
		if shiftLockActive then
			disableShiftLock()
		else
			enableShiftLock()
		end
	end)

	-- Character gets swapped out on respawn (new Humanoid/HumanoidRootPart) —
	-- rather than try to carry the RenderStepped connection across that, just
	-- drop shift lock back to off and let the player re-tap it if they want it
	CharacterHandlerEvent.OnClientEvent:Connect(function(data)
		if data == "Respawn" or data == "New Character" then
			if shiftLockActive then
				disableShiftLock()
			end
		end
	end)
end
