local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")

local Assets = RS:WaitForChild("Assets")
local Movement = Assets:WaitForChild("Movement")

local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local SFX = {
	Dash = "rbxassetid://109241190013746",
	Falling = "rbxassetid://75180072857257",
	FallScaled = "rbxassetid://114417029592961"
}

local VFX = {
	Landing = Movement.Landing
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .8
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 100

local SFXCollection = {}

local MovementsModule = {}

local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovementSFX or 1)
	sound:Play()
end

-- Wind/falling volume scaling: 0 at the speed the effect starts triggering
-- (isHighAboveGround's caller, Animate/init.local.luau, only fires this once
-- FALL_EFFECT_HEIGHT clearance + downward velocity are both true), ramping up
-- to full at FallMaxSpeed. Mirrors MovementsModule.landing's fallSpeed-based
-- scaling below, rather than the previous fixed .6s tween to a hardcoded 0.2
-- — that tween never reflected how fast the character was actually falling,
-- which was the reported bug ("not scaled at proper speed for volume").
local FallMinSpeed = 40
local FallMaxSpeed = 250
local FallMaxVolume = 0.6

local function fallVolumeFor(fallSpeed : number) : number
	local intensity = math.clamp((fallSpeed - FallMinSpeed) / (FallMaxSpeed - FallMinSpeed), 0, 1)
	return intensity * FallMaxVolume
end

function MovementsModule.falling(Properties)
	if Properties.active then -- Turn on / update falling
		local sound = SFXCollection[Properties.character]

		if not sound then
			sound = SoundTemplate:Clone()
			sound.Volume = 0
			sound.SoundId = SFX.Falling
			sound.Parent = Properties.character.HumanoidRootPart
			sound:Play()
			SFXCollection[Properties.character] = sound
		end

		-- Continuous per-update volume, not a one-shot tween to a fixed value
		-- — Properties.fallSpeed is sent fresh on every fire (both the initial
		-- one and the per-frame updates Animate/init.local.luau now sends
		-- while actively falling), so this tracks acceleration in real time.
		sound.Volume = fallVolumeFor(Properties.fallSpeed or 0) * (PlayerSettings.InputSettings.MovementSFX or 1)
	else
		local activeSound = SFXCollection[Properties.character]

		if activeSound then
			activeSound:Destroy()
			SFXCollection[Properties.character] = nil
		end
	end
end

function MovementsModule.dash(Properties)
	
	--local Sound = SoundTemplate:Clone()
	--Sound.SoundId = SFX.Dash
	--Sound.TimePosition = 0.05
	--Sound.Volume = .3
	--Sound.Parent = Properties.character
	
	--Sound:Play()
	if Properties.Action == "Dash" then
		playSFX(Properties.character.UpperTorso:FindFirstChild("Bottom").Dash)
		playSFX(Properties.character.UpperTorso:FindFirstChild("Bottom").Dash2)
	end
	
	Properties.character.UpperTorso:FindFirstChild("Bottom").Dust:Emit(10)
	Properties.character.UpperTorso:FindFirstChild("Bottom").Dust.Enabled = true
	task.wait(.4)
	Properties.character.UpperTorso:FindFirstChild("Bottom").Dust.Enabled = false
	
	--Debris:AddItem(Sound, 3)
end

function MovementsModule.landing(Properties)
	local character = Properties.character
	local fallSpeed = Properties.fallSpeed or 0

	-- 0 at fallSpeed 40 (minimum trigger), 1 at fallSpeed 100+
	-- current Studio values are the max, everything scales down from there
	print("Fall Speed: ", fallSpeed)
	local intensity = math.clamp((fallSpeed) / 225, 0, 1)
	local scaled = math.max(intensity, 0.1) -- floor at 20% so minimum landing still has effect
	
	local sound = SoundTemplate:Clone()
	sound.SoundId = SFX.FallScaled
	sound.Volume = 0.05 + intensity * 0.35
	sound.TimePosition = .125
	sound.RollOffMaxDistance = 100 + intensity * 100
	sound.PlaybackSpeed = 2 - intensity * .75
	sound.Parent = character.HumanoidRootPart
	playSFX(sound)
	Debris:AddItem(sound, 3)
	
	-- VFX
	local landing = VFX.Landing:Clone()
	landing.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, -2.4, 0)
	landing.Parent = workspace.FX

	local function scaleParticle(particle)
		-- Emit count (reads EmitCount attribute set in Studio)
		local baseEmit = particle:GetAttribute("EmitCount") or 10
		particle:Emit(math.floor(baseEmit * scaled))

		-- Speed (scales both min and max of the NumberRange)
		particle.Speed = NumberRange.new(
			particle.Speed.Min * scaled,
			particle.Speed.Max * scaled
		)

		-- Acceleration
		particle.Acceleration = particle.Acceleration * scaled

		-- Size (scales each keypoint value down from Studio-set values)
		local newKeypoints = {}
		for _, kp in ipairs(particle.Size.Keypoints) do
			table.insert(newKeypoints, NumberSequenceKeypoint.new(
				kp.Time,
				kp.Value * scaled,
				kp.Envelope * scaled
				))
		end
		particle.Size = NumberSequence.new(newKeypoints)

		-- Transparency (inverse scale: lower intensity = more transparent)
		-- formula: keeps Studio value at scaled=1, fades to fully transparent at scaled=0
		local newTransparency = {}
		for _, kp in ipairs(particle.Transparency.Keypoints) do
			local scaledAlpha = 1 - (1 - kp.Value) * scaled
			table.insert(newTransparency, NumberSequenceKeypoint.new(
				kp.Time,
				math.clamp(scaledAlpha, 0, 1),
				kp.Envelope * (1 - scaled)
				))
		end
		particle.Transparency = NumberSequence.new(newTransparency)
	end

	scaleParticle(landing.Main.Circles)
	scaleParticle(landing.A.Gas)
	scaleParticle(landing.Lines)

	Debris:AddItem(landing, 3)
end


return MovementsModule
