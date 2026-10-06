local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")
local Debris = game:GetService("Debris")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local SurfaceSplash = require(RS.Modules.SurfaceSplash)

-- Footprint of the impact scorch, in studs. Deliberately tighter than the Burn
-- field's own radius (server splashEffectRadius 12 -> a 6-stud field): the
-- scorch marks where the projectile actually struck, and on an open-ground hit
-- it lands alongside both that field and UniversalCrater's debris. Purple
-- Fireball's is larger to match its bigger blast (crater radius 14 vs 8).
local FIREBALL_SCORCH_RADIUS = 5
local PURPLE_FIREBALL_SCORCH_RADIUS = 8

local player = Players.LocalPlayer
local Assets = RS.Assets
local FireAssets = Assets.Magic.Fire

local SFX = {
	FireSizzle = "rbxassetid://96090319047289",
	FireballCast = "rbxassetid://127089866185536",
	FireballBlast = "rbxassetid://104434382378634",
	FireballImpact = "rbxassetid://124595173863652",

	PurpleFireSizzle = "rbxassetid://117476656660262",
	PurpleFireballCast = "rbxassetid://95741071657306",
	PurpleFireballBlast = "rbxassetid://102390985951178",

	WallCrash = "rbxassetid://96522648016298",
}

local VFX = {
	Fireball = FireAssets.Fireball,
	PurpleFireball = FireAssets.PurpleFireball,
	PurpleFireballV2 = FireAssets.PurpleFireballV2,
	-- FireSplash removed: the impact scorch resolves its asset through
	-- Modules/Index/SplashCatalog.luau's FireImpact profile now.
	Firework = Assets.General.Firework
	--Explosion = FireAssets.Explosion,
	--BurnEffect = FireAssets.BurnEffect
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .75
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 1000

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually. NOT used for
-- Firework.Main.Firework, which is a Sound baked into the VFX prefab itself.
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

-- Firework color spectrum (LightPos01-06's PointLights) — cycled across the
-- 6 lights so the burst reads as a multi-color firework rather than 6 lights
-- all doing the identical animation in lockstep.
local FIREWORK_COLORS = {
	Color3.fromRGB(176, 70, 0),
	Color3.fromRGB(0, 11, 168),
	Color3.fromRGB(156, 0, 218),
	Color3.fromRGB(168, 168, 168),
	Color3.fromRGB(168, 0, 0),
	Color3.fromRGB(229, 195, 0),
}

local FIREWORK_COLOR_FADE_TIME = .4   -- seconds spent crossfading between two colors
local FIREWORK_COLOR_STEPS = 5     -- how many crossfades to chain (5 steps = a full lap of the 6 colors)
local FIREWORK_RAMP_UP_TIME = .4       -- seconds spent tweening Brightness/Range from 0 up to peak
local FIREWORK_PEAK_HOLD_TIME = 1.5    -- seconds spent sitting at peak brightness before dimming starts
local FIREWORK_FADE_OUT_TIME = 3      -- seconds spent dimming Brightness/Range to 0 at the end

-- Chains TweenService tweens across FIREWORK_COLORS, one crossfade at a time
-- (each tween starts from the light's current Color once the previous one
-- completes) — a single tween can't hit more than 2 keypoints, so a multi-
-- color cycle has to be chained like this rather than done in one Create call.
-- startColorIndex offsets where in the color list this light begins, so
-- multiple lights don't all show the same color at once.
local function cycleFireworkLightColor(light, startColorIndex, startDelay)
	task.delay(startDelay, function()
		if not light.Parent then return end
		light.Color = FIREWORK_COLORS[startColorIndex]

		local colorIndex = startColorIndex
		local function nextStep(stepsRemaining)
			if stepsRemaining <= 0 or not light.Parent then return end

			colorIndex = colorIndex % #FIREWORK_COLORS + 1
			local tween = TweenService:Create(light,
				TweenInfo.new(FIREWORK_COLOR_FADE_TIME, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut),
				{Color = FIREWORK_COLORS[colorIndex]}
			)
			tween.Completed:Connect(function()
				nextStep(stepsRemaining - 1)
			end)
			tween:Play()
		end

		nextStep(FIREWORK_COLOR_STEPS)
	end)
end

-- Tweens every LightPosNN/PointLight under a Firework clone up to its
-- Studio-authored max Brightness/Range (captured before the tween so this
-- works regardless of what's set in Studio), gradually crossfades each one
-- through FIREWORK_COLORS (offset per-light so they don't all show the same
-- color at once), then dims back to 0 before the Firework clone is destroyed.
local function igniteFireworkLights(firework)
	for _, child in ipairs(firework:GetChildren()) do
		if child.Name:match("^LightPos%d+$") then
			local light = child:FindFirstChildOfClass("SpotLight")
			if light then
				local maxBrightness = light.Brightness
				local maxRange = light.Range
				local colorIndex = ((tonumber(child.Name:match("%d+")) or 1) - 1) % #FIREWORK_COLORS + 1
				-- Stagger each light's starting point in the color cycle too,
				-- not just its starting color, so they visibly drift apart
				-- instead of crossfading in lockstep.
				local startDelay = ((tonumber(child.Name:match("%d+")) or 1) - 1) * 0.2

				light.Brightness = 0
				light.Range = 0
				light.Color = FIREWORK_COLORS[colorIndex]
				light.Enabled = true

				TweenService:Create(light,
					TweenInfo.new(FIREWORK_RAMP_UP_TIME, Enum.EasingStyle.Quint, Enum.EasingDirection.Out),
					{Brightness = maxBrightness, Range = maxRange}
				):Play()

				cycleFireworkLightColor(light, colorIndex, startDelay)

				-- Fade out FIREWORK_PEAK_HOLD_TIME seconds after this light
				-- actually reaches peak brightness (i.e. once its ramp-up tween
				-- above completes), not off the color cycle's length.
				local fadeOutDelay = FIREWORK_RAMP_UP_TIME + FIREWORK_PEAK_HOLD_TIME
				task.delay(fadeOutDelay, function()
					if not light.Parent then return end
					TweenService:Create(light,
						TweenInfo.new(FIREWORK_FADE_OUT_TIME, Enum.EasingStyle.Quad, Enum.EasingDirection.In),
						{Brightness = 0, Range = 0}
					):Play()
				end)
			end
		end
	end
end

local pinpoint = Instance.new("Part")
pinpoint.CanCollide = false
pinpoint.CanTouch = false
pinpoint.Anchored = true
pinpoint.Transparency = 1
pinpoint.Size = Vector3.new(1,1,1)

local FireModule = {}

local active = {
	magic = {},
	welds = {}
}

function FireModule.Fireball(Properties)
	if Properties.active then
		-- 🔹 Charge-up fireball
		local TipAttachment = Properties.character:FindFirstChild("TipAttachment", true)
		if not TipAttachment then return end

		local spellClone = VFX.Fireball:Clone()
		spellClone.Name = Properties.character.Name .. "_FireballVFX"
		spellClone.Parent = TipAttachment
		spellClone.CFrame = TipAttachment.CFrame
		spellClone.CanCollide = false

		local Sound1 = SoundTemplate:Clone()
		Sound1.Parent = spellClone
		Sound1.SoundId = SFX.FireballCast
		playSFX(Sound1)

		local Sound2 = SoundTemplate:Clone()
		Sound2.Parent = spellClone
		Sound2.SoundId = SFX.FireSizzle

		local weld = Instance.new("Weld")
		weld.Part0 = TipAttachment
		weld.Part1 = spellClone
		weld.Name = "Fireball_Weld"
		weld.Parent = Properties.character.HumanoidRootPart

		active.magic[Properties.character] = spellClone
		active.welds[Properties.character] = weld

		local tweenInfo = TweenInfo.new(
			1, -- duration
			Enum.EasingStyle.Bounce,
			Enum.EasingDirection.Out
		)

		spellClone:FindFirstChild("PointLight").Enabled = true

		local rangeTween = TweenService:Create(spellClone.PointLight,
			TweenInfo.new(
				1, -- Duration in seconds
				Enum.EasingStyle.Quint, -- Easing style
				Enum.EasingDirection.Out -- Easing direction
			),
			{Range = 8, Brightness = 5} -- Target property value
		)

		rangeTween:Play()

		-- Turn on charge particles
		for _, v in ipairs(spellClone.Charge:GetChildren()) do
			v.Enabled = true
			if v.Name == "Charge" or v.Name == "Ember" then
				-- 1. Store the original NumberSequence
				local originalSequence = v.Size

				-- 2. Create a NumberValue to act as our tweenable multiplier
				local sizeMultiplier = Instance.new("NumberValue")
				sizeMultiplier.Value = .005 -- Start at original size (100%)
				sizeMultiplier.Parent = v -- Parent it for organization

				-- 3. Whenever the NumberValue changes, update the particle Size
				sizeMultiplier.Changed:Connect(function(newMultiplier)
					local newKeypoints = {}
					for _, keypoint in ipairs(originalSequence.Keypoints) do
						-- Multiply each keypoint's value by the current multiplier
						table.insert(newKeypoints, 
							NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * newMultiplier)
						)
					end
					-- Apply the new NumberSequence to the particle
					v.Size = NumberSequence.new(newKeypoints)
				end)

				-- 4. Create and play a tween on the NumberValue, not the particle
				local tween = TweenService:Create(sizeMultiplier, tweenInfo, {Value = 2.5})
				tween:Play()

				-- 5. Clean up the NumberValue when the tween completes
				tween.Completed:Connect(function()
					sizeMultiplier:Destroy()
				end)
			end
		end

		task.wait(.125)

		playSFX(Sound2)

		task.wait(.375)

		for _, v in ipairs(spellClone.Ball:GetChildren()) do
			v.Enabled = true
		end

		for _, v in ipairs(spellClone.Charge:GetChildren()) do
			v.Enabled = false
		end		

		Debris:AddItem(spellClone, 10)
		Debris:AddItem(Sound1, 1)
		Debris:AddItem(Sound2, 10)

	else
		if Properties.status == 0 then
			local projectile = active.magic[Properties.character]
			for _, v in ipairs(projectile.Ball:GetChildren()) do
				v.Enabled = false
			end

			for _, v in ipairs(projectile.Charge:GetChildren()) do
				v.Enabled = false
			end

			projectile:Destroy()
			print("Cancelling Fireball Due to Cutscene Server")

			return
		end
		-- 🔹 Launch fireball
		local projectile = active.magic[Properties.character]
		if not projectile then return end

		local Sound1 = SoundTemplate:Clone()
		Sound1.Parent = projectile
		Sound1.SoundId = SFX.FireballBlast
		playSFX(Sound1)

		local MaxTime = 4
		local Speed = 150
		local Gravity = 40

		if active.welds[Properties.character] then
			active.welds[Properties.character]:Destroy()
		end

		-- Ensure target is Vector3
		local targetPos = Properties.targetPosition
		if typeof(targetPos) == "CFrame" then
			targetPos = targetPos.Position
		end

		--projectile.Position = (Properties.character.HumanoidRootPart.CFrame).Position
		projectile.Anchored = true
		projectile.Position = Properties.fireballPos
		projectile.Parent = workspace.FX
		-- Direction from projectile → target

		local startTime = time()
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = {workspace.FX, Properties.character}

		--Debug
		--[[
		local debugSphere = Instance.new("Part")
		debugSphere.Shape = Enum.PartType.Ball
		debugSphere.Size = Vector3.new(5, 5, 5)
		debugSphere.CanCollide = false
		debugSphere.Color = Color3.new(0.290196, 0.631373, 1)
		debugSphere.Transparency = .5
		debugSphere.Parent = workspace.FX
		]]
		local Vel = (projectile.Position - Properties.targetPosition).Unit * -Speed
		print("Start Client Velocity: ", Vel)
		local connection
		connection = RunService.Heartbeat:Connect(function(dt)
			if time() - startTime > MaxTime then
				for i, p in pairs(projectile.Ball:GetChildren()) do
					p.Enabled = false
				end

				connection:Disconnect()
				Debris:AddItem(projectile, 1)

				local Firework = VFX.Firework:Clone()
				Firework.Parent = workspace.FX
				Firework.Position  = projectile.Position

				igniteFireworkLights(Firework)

				--Firework.Main.Dust:Emit(100)
				--Firework.Main.SparksRelease1:Emit(500)
				--Firework.Main.SparksRelease2:Emit(500)

				local Sound2 = SoundTemplate:Clone()
				Sound2.Parent = Firework
				Sound2.SoundId = SFX.FireballImpact
				Sound2.TimePosition = 0
				Sound2.RollOffMaxDistance = 2500
				Sound2.RollOffMode = Enum.RollOffMode.InverseTapered
				Sound2.Volume = 5

				Debris:AddItem(Sound2, 10)

				task.wait(.25)

				for i, v in ipairs(Firework:GetDescendants()) do
					if v:IsA("ParticleEmitter") then
						v:Emit(v:GetAttribute("EmitCount"))
					end
				end

				Firework.Main.Firework:Play()		
				playSFX(Sound2)

				Debris:AddItem(Firework, 10)

				return
			end

			--velocity = velocity - Vector3.new(0, Gravity, 0) * dt
			--local nextPos = projectile.Position + velocity * dt
			--local rayDirection = nextPos - projectile.Position

			local result = workspace:Raycast(projectile.Position, Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt, params)
			if result then
				print("End Client Velocity: ", Vel)
				for i, p in pairs(projectile.Ball:GetChildren()) do
					p.Enabled = false
				end
				connection:Disconnect()
				projectile.Position = result.Position
				Debris:AddItem(projectile, 1)

				local pinpointClone = pinpoint:Clone()
				pinpointClone.Parent = workspace.FX
				pinpointClone.Position = result.Position

				local Sound2 = SoundTemplate:Clone()
				Sound2.Parent = pinpointClone
				Sound2.SoundId = SFX.FireballImpact
				Debris:AddItem(Sound2, 10)

				local FireImpact = FireAssets.FireballImpact:Clone()
				FireImpact.Parent = pinpointClone

				-- Impact scorch on whatever surface was actually struck -- ground,
				-- slope, wall, or ceiling alike. Separate from the Burn field the
				-- server raises via StatusEffectManager.SplashArea: this marks the
				-- detonation point, that marks the gameplay zone, and a fireball
				-- that hits a wall well above the ground correctly produces only
				-- this one.
				--
				-- Replaces a commented-out 3x6 polar-grid loop that sat here (the
				-- one whose own comments read "Inefficient, fix this later" and
				-- "CHANGE THIS TO BE IN GENERAL FUNCS OR SOMETHING"). It was dead
				-- code, so fire impacts have never had a scorch at all.
				SurfaceSplash.Burst(result.Position, FIREBALL_SCORCH_RADIUS, "FireImpact", {
					normal = result.Normal,
				})

				playSFX(Sound2)

				FireImpact.Dust:Emit(60)
				FireImpact.FireSpecs:Emit(60)

				GeneralFunctions.CameraShake(result.Position, 4, 1)

				-- FX calls
				--GeneralFunctions.Crater({
				--	Rotation = 0,
				--	Radius = 8,
				--	Result = result,
				--	Normal = Vector3.new(0,1,0),
				--})
				GeneralFunctions.UniversalCrater({
					Result = result,
					Rotation = 0,
					Radius = 8,
					EruptionForce = 5,
					ForwardForce = 1,
					RockCount = 15,
					MaxHeight = 5,
					MinHeight = 2,
					MaxSurfaceDrop = 6,
					character = Properties.character,
				})
				--GeneralFunctions.eruptingRocks({
				--	Position = result.Position,
				--	XSize = 7,
				--	ZSize = 7,
				--	RockCount = 15,
				--	MaxHeight = 5,
				--	MinHeight = 2,
				--	EruptionForce = 5,
				--	ForwardForce = 1,
				--	Character = Properties.character
				--})

				connection:Disconnect()
				Debris:AddItem(pinpointClone, 5)
			else
				--projectile.Position += Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
				projectile.Position += Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
				Vel -= Vector3.new(0, Gravity, 0) * dt
				--debugSphere.Position = projectile.Position
				--Vel -= Vector3.new(0, Gravity, 0) * dt
				--if velocity.Magnitude > 0 then
				--	projectile.CFrame = CFrame.lookAt(projectile.Position, projectile.Position + velocity.Unit)
				--end
			end
		end)

		Debris:AddItem(Sound1, 3)
	end
end

-- Smoothly tween a ParticleEmitter's color
--[[
local function tweenParticleColor(emitter, colors, duration)
	local index = 1
	local numberVal = Instance.new("NumberValue")
	numberVal.Value = 0

	local function stepTween(fromColor, toColor, time)
		local tween = TweenService:Create(numberVal, TweenInfo.new(time, Enum.EasingStyle.Linear), {Value = 1})
		numberVal.Changed:Connect(function(val)
			emitter.Color = ColorSequence.new(Color3.new(
				fromColor.R + (toColor.R - fromColor.R) * val,
				fromColor.G + (toColor.G - fromColor.G) * val,
				fromColor.B + (toColor.B - fromColor.B) * val
				))
		end)
		tween:Play()
		tween.Completed:Wait()
		numberVal.Value = 0
	end

	for i = 1, #colors-1 do
		stepTween(colors[i], colors[i+1], duration / (#colors-1))
	end

	numberVal:Destroy()
end
]]

local function scaleParticleEmitters(object, multiplier)
	for _, child in ipairs(object:GetDescendants()) do
		if child:IsA("ParticleEmitter") then
			-- Store original size if needed
			local originalSize = child.Size

			-- Create new size sequence with multiplied values
			local newKeypoints = {}
			for _, keypoint in ipairs(originalSize.Keypoints) do
				table.insert(newKeypoints, 
					NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * multiplier)
				)
			end

			-- Apply the new size
			child.Size = NumberSequence.new(newKeypoints)
		end
	end
end

function FireModule.PurpleFireball(Properties)
	if Properties.status == 0 then --Cancel Spell
		local projectile = active.magic[Properties.character]
		for _, v in ipairs(projectile.Charge2:GetChildren()) do
			v.Enabled = false
		end

		for _, v in ipairs(projectile.Charge:GetChildren()) do
			v.Enabled = false
		end

		for _, v in ipairs(projectile.Ball:GetChildren()) do
			v.Enabled = false
		end

		projectile:Destroy()

		print("Cancelling Purple Fireball Due to Cutscene Server")

		return
	elseif Properties.status == 1 then
		-- 🔹 Charge-up fireball
		local TipAttachment = Properties.character:FindFirstChild("TipAttachment", true)
		if not TipAttachment then return end

		local spellClone = VFX.PurpleFireballV2:Clone()
		spellClone.Name = Properties.character.Name .. "_PurpleFireballVFX"
		spellClone.Parent = TipAttachment
		spellClone.CFrame = TipAttachment.CFrame
		spellClone.CanCollide = false
		print("PURPLE FIREBALL STATUS 1")

		local Sound1 = SoundTemplate:Clone()
		Sound1.Parent = spellClone
		Sound1.SoundId = SFX.PurpleFireballCast
		playSFX(Sound1)

		local Sound2 = SoundTemplate:Clone()
		Sound2.Parent = spellClone
		Sound2.SoundId = SFX.PurpleFireSizzle
		Sound2.Volume = 1.5

		local weld = Instance.new("Weld")
		weld.Part0 = TipAttachment
		weld.Part1 = spellClone
		weld.Name = "PurpleFireball_Weld"
		weld.Parent = Properties.character.HumanoidRootPart

		active.magic[Properties.character] = spellClone
		active.welds[Properties.character] = weld

		--local tweenInfo = TweenInfo.new(
		--	1.5, -- duration
		--	Enum.EasingStyle.Bounce,
		--	Enum.EasingDirection.Out
		--)
		local sizeMultiplier0 = Instance.new("NumberValue")
		sizeMultiplier0.Value = 1.5 -- Start at 100% size
		sizeMultiplier0.Name = "SizeMultiplier"
		sizeMultiplier0.Parent = spellClone.Charge.Ember -- Parent it for organization
		local originalSizeSequence = spellClone.Charge.Ember.Size

		spellClone.Charge.Ember.Enabled = true

		-- Whenever the NumberValue changes, update the particle Size
		sizeMultiplier0.Changed:Connect(function(newMultiplier)
			local newKeypoints = {}
			for _, keypoint in ipairs(originalSizeSequence.Keypoints) do
				-- Multiply each keypoint's value by the current multiplier
				table.insert(newKeypoints, 
					NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * newMultiplier)
				)
			end
			-- Apply the new NumberSequence to the particle
			spellClone.Charge.Ember.Size = NumberSequence.new(newKeypoints)
		end)

		-- Create and play the tween on the NumberValue, not the particle
		local sizeTween0 = TweenService:Create(sizeMultiplier0,
			TweenInfo.new(.5, Enum.EasingStyle.Quad, Enum.EasingDirection.In),
			{Value = 0} -- Shrink to 0% size
		)

		task.wait(.125)

		sizeTween0:Play()
		--task.wait(.125)
		spellClone.Charge.Ember.Enabled = false
		-- Turn on charge particles
		for _, v in ipairs(spellClone.Charge2:GetChildren()) do
			v.Enabled = true
			if v.Name == "Ember" then
				spellClone.PointLight.Color = Color3.fromRGB(255, 128, 64)
				-- Configure initial particle properties
				v.Brightness = 15
				v.LightEmission = -0.5
				v.Rate = 10
				v.Size = NumberSequence.new(1)
				-- Define colors with holding times
				local colorStages = {
					{
						color = Color3.fromRGB(255, 128, 64),   -- Base regular
						holdTime = .4,  -- Hold for 0.5 seconds before starting transition
						transitionTime = .1  -- Transition time
					},
					{
						color = Color3.fromRGB(255, 243, 74),   -- Yellow
						holdTime = 0.2,
						transitionTime = 0.095  -- 80% of previous
					},
					{
						color = Color3.fromRGB(255, 253, 247),  -- White
						holdTime = 0.125,
						transitionTime = 0.09
					},
					{
						color = Color3.fromRGB(156, 255, 201),  -- Green
						holdTime = 0.1,
						transitionTime = 0.085
					},
					{
						color = Color3.fromRGB(133, 229, 255),  -- Bright cyan
						holdTime = 0.075,
						transitionTime = 0.08
					},
					{
						color = Color3.fromRGB(131, 106, 255),  -- Light purple
						holdTime = 0.15,
						transitionTime = 0.01
					},
					{
						color = Color3.fromRGB(148, 60, 255),   -- Violet
						holdTime = 1,  -- Final color, no hold
						transitionTime = 0
					}
				}

				-- Current stage index
				local currentStage = 1

				-- Function to interpolate between two colors
				local function interpolateColor(color1, color2, alpha)
					return Color3.new(
						color1.R + (color2.R - color1.R) * alpha,
						color1.G + (color2.G - color1.G) * alpha,
						color1.B + (color2.B - color1.B) * alpha
					)
				end

				-- Function to transition to next stage
				local function transitionToNextStage()
					if currentStage < #colorStages then
						local currentColor = colorStages[currentStage].color
						local nextStage = currentStage + 1
						local nextColor = colorStages[nextStage].color
						local transitionTime = colorStages[currentStage].transitionTime
						if transitionTime > 0 then
							-- Create a smooth transition
							local startTime = tick()
							local endTime = startTime + transitionTime
							-- Update color gradually
							local connection
							connection = game:GetService("RunService").Heartbeat:Connect(function()
								local currentTime = tick()
								local alpha = math.min(1, (currentTime - startTime) / transitionTime)

								-- Interpolate color
								local interpolatedColor = interpolateColor(currentColor, nextColor, alpha)
								v.Color = ColorSequence.new(interpolatedColor)
								spellClone.PointLight.Color = interpolatedColor

								-- Check if transition is complete
								if alpha >= 1 then
									connection:Disconnect()
									-- Move to next stage
									currentStage = nextStage

									-- Check if we should hold at this color before next transition
									local holdTime = colorStages[currentStage].holdTime
									if holdTime > 0 and currentStage < #colorStages then
										task.wait(holdTime)
										transitionToNextStage()
									elseif currentStage < #colorStages then
										-- No hold time, proceed immediately
										transitionToNextStage()
									else
										-- Final stage reached
										-- Update to final properties
										v.Brightness = 15
										v.LightEmission = -0.1
										v.Rate = 15
									end
								end
							end)
						else
							-- Instant color change (shouldn't happen with our setup)
							v.Color = ColorSequence.new(nextColor)
							currentStage = nextStage
							if currentStage < #colorStages then
								transitionToNextStage()
							end
						end
					end
				end
				-- Set initial color
				v.Color = ColorSequence.new(colorStages[1].color)

				-- Create a tweenable value for size control
				local originalSize = v.Size
				local sizeMultiplier = Instance.new("NumberValue")
				sizeMultiplier.Value = 1.25 -- Start smaller than original
				sizeMultiplier.Parent = v

				-- Update size when multiplier changes
				sizeMultiplier.Changed:Connect(function(newMultiplier)
					local newKeypoints = {}
					for _, keypoint in ipairs(originalSize.Keypoints) do
						table.insert(newKeypoints, 
							NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * newMultiplier)
						)
					end
					v.Size = NumberSequence.new(newKeypoints)
				end)

				-- Calculate total animation time for size tweens
				local totalAnimationTime = 0
				for i = 1, #colorStages - 1 do
					totalAnimationTime = totalAnimationTime + colorStages[i].holdTime + colorStages[i].transitionTime
				end

				-- Create the size tween sequence
				local sizeTween1 = TweenService:Create(sizeMultiplier, 
					TweenInfo.new(totalAnimationTime * 0.9, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
					{Value = 1.24} -- Shrink smaller
				)
				local sizeTween15 = TweenService:Create(sizeMultiplier, 
					TweenInfo.new(.75, Enum.EasingStyle.Exponential, Enum.EasingDirection.Out),
					{Value = 0.35} -- Shrink smaller
				)

				--local sizeTween2 = TweenService:Create(sizeMultiplier,
				--	TweenInfo.new(.5, Enum.EasingStyle.Quart, Enum.EasingDirection.InOut),
				--	{Value = 4.0} -- Increase to original size
				--)

				local rangeTween = TweenService:Create(spellClone.PointLight,
					TweenInfo.new(
						2, -- Duration in seconds
						Enum.EasingStyle.Quint, -- Easing style
						Enum.EasingDirection.Out -- Easing direction
					),
					{Range = 20} -- Target property value
				)

				-- Play the size animation
				sizeTween1:Play()
				sizeTween1.Completed:Connect(function()
					sizeTween15:Play()
					playSFX(Sound2)
					sizeTween15.Completed:Connect(function()
						--task.wait(.25)
						--task.spawn(function()
						rangeTween:Play()

						for i, child in pairs(spellClone.Ball:GetChildren()) do
							--print("Child: ", child)
							local emitterSizeMultiplier = Instance.new("NumberValue")
							emitterSizeMultiplier.Value = 0.25 -- Start very small (1% size)
							emitterSizeMultiplier.Parent = child

							child.Enabled = true
							local originalSize = child.Size
							emitterSizeMultiplier.Changed:Connect(function(newMultiplier)

								local newKeypoints = {}
								for _, keypoint in ipairs(originalSize.Keypoints) do
									table.insert(newKeypoints, 
										NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * newMultiplier)
									)
								end
								child.Size = NumberSequence.new(newKeypoints)
							end)

							local emitterTween = TweenService:Create(emitterSizeMultiplier,
								TweenInfo.new(.5, Enum.EasingStyle.Exponential, Enum.EasingDirection.InOut),
								{Value = 1.75} -- Increase to 400% size
							)
							emitterTween:Play()								
						end

						--end)
						--rangeTween:Play()
						--sizeTween2.Completed:Connect(function()


						-- Clean up
						sizeMultiplier:Destroy()
						--end)
					end)
				end)

				-- Start color transitions after initial hold
				task.wait(colorStages[1].holdTime)
				transitionToNextStage()
			end
		end

	elseif Properties.status == 2 then
		-- 🔹 Launch fireball
		local projectile = active.magic[Properties.character]
		if not projectile then return end

		local Sound1 = SoundTemplate:Clone()
		--Sound1.Parent = Properties.character.HumanoidRootPart
		Sound1.Parent = projectile
		Sound1.SoundId = SFX.PurpleFireballBlast
		playSFX(Sound1)

		local MaxTime = 6
		local Speed = 250
		local Gravity = 40

		if active.welds[Properties.character] then
			active.welds[Properties.character]:Destroy()
		end

		-- Ensure target is Vector3
		local targetPos = Properties.targetPosition
		if typeof(targetPos) == "CFrame" then
			targetPos = targetPos.Position
		end

		--projectile.Position = (Properties.character.HumanoidRootPart.CFrame).Position
		projectile.Anchored = true
		projectile.Position = Properties.fireballPos
		projectile.Parent = workspace.FX
		-- Direction from projectile → target

		local startTime = time()
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = {workspace.FX, Properties.character}

		--Debug
		--[[
		local debugSphere = Instance.new("Part")
		debugSphere.Shape = Enum.PartType.Ball
		debugSphere.Size = Vector3.new(5, 5, 5)
		debugSphere.CanCollide = false
		debugSphere.Color = Color3.new(0.290196, 0.631373, 1)
		debugSphere.Transparency = .5
		debugSphere.Parent = workspace.FX
		]]
		local Vel = (projectile.Position - Properties.targetPosition).Unit * -Speed
		local connection
		connection = RunService.Heartbeat:Connect(function(dt)
			if time() - startTime > MaxTime then
				for i, p in pairs(projectile.Ball:GetChildren()) do
					p.Enabled = false
				end

				connection:Disconnect()
				Debris:AddItem(projectile, 2)

				local Firework = VFX.Firework:Clone()

				scaleParticleEmitters(Firework, 20)

				Firework.Parent = workspace.FX
				Firework.Position  = projectile.Position

				igniteFireworkLights(Firework)

				--Firework.Main.Dust:Emit(100)
				--Firework.Main.SparksRelease1:Emit(500)
				--Firework.Main.SparksRelease2:Emit(500)

				local Sound2 = SoundTemplate:Clone()
				Sound2.Parent = Firework
				Sound2.SoundId = SFX.FireballImpact
				Sound2.TimePosition = 0
				Sound2.RollOffMaxDistance = 5000
				Sound2.RollOffMode = Enum.RollOffMode.LinearSquare
				Sound2.Volume = 100

				Debris:AddItem(Sound2, 10)

				task.wait(.25)

				for i, v in ipairs(Firework:GetDescendants()) do
					if v:IsA("ParticleEmitter") then
						v:Emit(v:GetAttribute("EmitCount"))
					end
				end

				Firework.Main.Firework:Play()		
				playSFX(Sound2)

				Debris:AddItem(Firework, 10)

				return
			end

			--velocity = velocity - Vector3.new(0, Gravity, 0) * dt
			--local nextPos = projectile.Position + velocity * dt
			--local rayDirection = nextPos - projectile.Position

			local result = workspace:Raycast(projectile.Position, Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt, params)
			if result then
				for i, p in pairs(projectile.Ball:GetChildren()) do
					p.Enabled = false
				end
				connection:Disconnect()
				projectile.Position = result.Position
				Debris:AddItem(projectile, 1)

				local pinpointClone = pinpoint:Clone()
				pinpointClone.Parent = workspace.FX
				pinpointClone.Position = result.Position

				local Sound2 = SoundTemplate:Clone()
				Sound2.Parent = pinpointClone
				Sound2.SoundId = SFX.WallCrash
				Sound2.Volume = 1.5
				Debris:AddItem(Sound2, 10)

				local FireImpact = FireAssets.FireballImpact:Clone()
				FireImpact.Parent = pinpointClone


				scaleParticleEmitters(FireImpact, 25)

				FireImpact.Dust:Emit(60)
				FireImpact.FireSpecs:Emit(60)

				-- Impact scorch, same as the plain Fireball branch above but at
				-- Purple's larger blast scale. Replaces an identical commented-out
				-- polar-grid loop.
				SurfaceSplash.Burst(result.Position, PURPLE_FIREBALL_SCORCH_RADIUS, "FireImpact", {
					normal = result.Normal,
				})

				playSFX(Sound2)

				GeneralFunctions.CameraShake(result.Position, 10, 2.5)


				-- FX calls
				--GeneralFunctions.Crater({
				--	Rotation = 0,
				--	Radius = 8,
				--	Result = result,
				--	Normal = Vector3.new(0,1,0),
				--})
				GeneralFunctions.UniversalCrater({
					Result = result,
					Rotation = 0,
					Radius = 14,
					EruptionForce = 5,
					ForwardForce = 1,
					RockCount = 15,
					MaxHeight = 5,
					MinHeight = 2,
					MaxSurfaceDrop = 6,
					character = Properties.character,
				})
				--GeneralFunctions.eruptingRocks({
				--	Position = result.Position,
				--	XSize = 7,
				--	ZSize = 7,
				--	RockCount = 15,
				--	MaxHeight = 5,
				--	MinHeight = 2,
				--	EruptionForce = 5,
				--	ForwardForce = 1,
				--	Character = Properties.character
				--})

				connection:Disconnect()
				Debris:AddItem(pinpointClone, 5)
			else
				--projectile.Position += Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
				projectile.Position += Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
				Vel -= Vector3.new(0, Gravity, 0) * dt
				--debugSphere.Position = projectile.Position
				--Vel -= Vector3.new(0, Gravity, 0) * dt
				--if velocity.Magnitude > 0 then
				--	projectile.CFrame = CFrame.lookAt(projectile.Position, projectile.Position + velocity.Unit)
				--end
			end
		end)

		--Debris:AddItem(Sound1, 3)
	end
end

return FireModule
