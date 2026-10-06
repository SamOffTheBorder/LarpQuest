local TweenService = game:GetService("TweenService")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Debris = game:GetService("Debris")

local Assets = RS:WaitForChild("Assets")
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local SFX = {
	MagicShimmer = "rbxassetid://94021686114098",
}

local VFX = {
	Dummy = Assets.General.Dummy
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .6
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 1

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFXVolume(sfxSound : Sound)
	sfxSound.Volume = sfxSound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sfxSound:Play()
end

local DemonEyeModule = {}

local active = {
	loops = {} -- Store loop connections for each character
}

-- Colors to tween through
local colorSequence = {
	Color3.fromRGB(173, 216, 230), -- Light Blue
	Color3.fromRGB(255, 255, 128), -- Yellow-ish
	Color3.fromRGB(144, 238, 144), -- Light Green
}

-- Copy pose at a single moment
local function copyCharacterPose(originalCharacter, clone)
	local originalRoot = originalCharacter:FindFirstChild("HumanoidRootPart")
	local cloneRoot = clone:FindFirstChild("HumanoidRootPart")
	if originalRoot and cloneRoot then
		cloneRoot.CFrame = originalRoot.CFrame
	end

	local cloneMotors = {}
	for _, motor in ipairs(clone:GetDescendants()) do
		if motor:IsA("Motor6D") then
			cloneMotors[motor.Parent.Name .. "_" .. motor.Name] = motor
		end
	end

	for _, originalMotor in ipairs(originalCharacter:GetDescendants()) do
		if originalMotor:IsA("Motor6D") then
			local key = originalMotor.Parent.Name .. "_" .. originalMotor.Name
			local cloneMotor = cloneMotors[key]
			if cloneMotor then
				cloneMotor.Transform = originalMotor.Transform
			end
		end
	end
end

-- Tween color cycling on a part until destroyed
local function cycleColors(part)
	task.spawn(function()
		local i = 1
		while part.Parent do
			local nextColor = colorSequence[(i % #colorSequence) + 1]
			local tween = TweenService:Create(
				part,
				TweenInfo.new(0.1, Enum.EasingStyle.Linear),
				{Color = nextColor}
			)
			tween:Play()
			tween.Completed:Wait()
			i += 1
		end
	end)
end

function DemonEyeModule.EyeOfForesight(Properties)
	if Properties.active then
		-- Stop any existing loop
		if active.loops[Properties.character] then
			active.loops[Properties.character]:Disconnect()
			active.loops[Properties.character] = nil
		end

		local sound = SoundTemplate:Clone()
		sound.SoundId = SFX.MagicShimmer
		sound.Volume = .4
		sound.TimePosition = .25
		sound.PlaybackSpeed = 1.25
		sound.Parent = Properties.character
		playSFXVolume(sound)

		Debris:AddItem(sound, 2)

		-- Loop every 0.1s to spawn afterimages
		local lastTime = 0
		local connection
		connection = RunService.Heartbeat:Connect(function(dt)
			lastTime += dt
			if lastTime >= 0.125 then
				lastTime = 0

				-- Create afterimage
				local clone = VFX.Dummy:Clone()
				clone.Name = Properties.character.Name .. "_Afterimage"
				clone.Parent = workspace.FX

				local sizeMultiplyer = math.random(.85, 1.25)
				for _, v in ipairs(clone:GetDescendants()) do
					if v:IsA("BasePart") then
						v.CanCollide = false
						v.CanTouch = false
						v.Transparency = 0.75
						v.Size = v.Size * sizeMultiplyer
						cycleColors(v) -- start cycling colors
					end
				end

				-- Snapshot current pose
				copyCharacterPose(Properties.character, clone)

				-- Tween fade out
				for _, part in ipairs(clone:GetDescendants()) do
					if part:IsA("BasePart") then
						TweenService:Create(part, TweenInfo.new(0.75), {Transparency = 1}):Play()
					end
				end

				-- Auto-destroy after fade
				game:GetService("Debris"):AddItem(clone, 0.6)
			end
		end)

		active.loops[Properties.character] = connection
	else
		-- Disable effect
		if active.loops[Properties.character] then
			active.loops[Properties.character]:Disconnect()
			active.loops[Properties.character] = nil
		end
	end
end

return DemonEyeModule
