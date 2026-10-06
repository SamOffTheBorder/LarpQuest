local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")
local Debris = game:GetService("Debris")
local SoundService = game:GetService("SoundService")
local RunService = game:GetService("RunService")

local player = game.Players.LocalPlayer
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local EffectTimer = require(RS.Modules.EffectTimer)
local SurfaceSplash = require(RS.Modules.SurfaceSplash)
local SplashCatalog = require(RS.Modules.Index.SplashCatalog)
local StatusEffectAssets = RS.Assets.StatusEffects

--local VFX = {
--	SuperdsCurseGui = script.SuperdsCurseGui,
--	SuperdsCurseInner = script.SuperdsCurseInner,
--	SuperdsCurseOuter = script.SuperdsCurseOuter,
--}

local OGDensity = .385
local OGHaze = 0

local OriginalReverbSettings = {
	AmbientReverb = SoundService.AmbientReverb,
	DistanceFactor = SoundService.DistanceFactor,
	DopplerScale = SoundService.DopplerScale,
	RolloffScale = SoundService.RolloffScale
}

local SFX = {
	SuperdsCurse = "rbxassetid://118075751674485",
	FireBurnDamage = "rbxassetid://85745218315159",
	FireSizzle = "rbxassetid://96090319047289",
}

local VFX = {
	SuperdsCurseGui = StatusEffectAssets.SuperdsCurseGui,
	SuperdsCurseInner = StatusEffectAssets.SuperdsCurseInner,
	SuperdsCurseInner2 = StatusEffectAssets.SuperdsCurseInner2,
	SuperdsCurseOuter = StatusEffectAssets.SuperdsCurseOuter,
	DebuffGui = StatusEffectAssets.DebuffGui,

	-- SplashAreaVFX moved to Modules/Index/SplashCatalog.luau: splash assets are
	-- now looked up per profile by SurfaceSplash, so a new element's field is a
	-- catalogue entry instead of another key here plus another placement loop.
}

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

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .6
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 1

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local pinpointTemplate = Instance.new("Part")
pinpointTemplate.Transparency = 1
pinpointTemplate.CanCollide = false
pinpointTemplate.Anchored = true

local StatusEffectModule = {}

local active = {
	splashAreas = {},
	burnLights = {},
}

-- scaleParticleEmitters removed with the hand-rolled splash loop: SurfaceSplash
-- scales each instance's Part size from the profile's own ScaleRange instead of
-- rewriting every emitter's NumberSequence at placement time.

-- Lingering elemental field marking a gameplay zone (the cylinder volume
-- StatusEffectManager.SplashArea creates server-side). Placement, scatter,
-- surface conformance, budget and teardown all belong to SurfaceSplash now --
-- this function's whole job is translating the replicated payload into one
-- Burst call.
--
-- Replaced a hand-rolled ring x spoke raycast loop that had three defects, all
-- measured live before the rewrite:
--   * A constant angular step meant every ring aligned into spokes -- at
--     splashEffectRadius 30 it was exactly 5 distinct radii x 11 distinct
--     angles at a constant 32.73deg, and Fireball's own radius 12 was a
--     hexagon (2 rings of 6 at 60deg).
--   * Rays cast straight down, so it could only describe a heightfield: on a
--     slope 12 of 55 rays missed outright and the rest smeared over 12.3 studs
--     of height; beside a vertical trunk, 0 of 12 rays could hit the face at
--     all.
--   * `CFrame.new(pos, (pos + normal) * 1.2)` scaled a world-space POINT, so
--     orientation drifted with distance from the world origin -- all 55
--     instances came out ~6.3deg off the flat ground they sat on.
--
-- `active.splashAreas` now maps the volume to a single SurfaceSplash handle
-- rather than an array of cloned instances. SurfaceSplash also binds the burst
-- to the SplashAreaPart itself and tears it down when that part dies, so the
-- teardown ping is the tidy path rather than the only one -- and the lookup is
-- nil-guarded, fixing a `pairs(nil)` crash: the old code indexed the table with
-- no guard, so an `active = false` ping for a part this client never placed
-- threw outright. Easily reached, since replicateFromPoint is distance-filtered
-- at 300 studs, so a client can receive the teardown without the setup.
function StatusEffectModule.SplashArea(Properties)
	local splashPart = Properties.SplashAreaPart
	if not splashPart then return end

	if Properties.active then
		-- Server sends the zone's full diameter; the burst wants a radius.
		local radius = (Properties.SplashEffectRadius or 16) / 2

		local handle = SurfaceSplash.Burst(Properties.SurfacePosition or splashPart.Position, radius, Properties.EffectName, {
			-- Owner binding: the field cannot outlive the volume it marks, even
			-- if the `active = false` teardown ping never arrives.
			owner = splashPart,
			normal = Properties.SurfaceNormal,
		})

		if handle then
			active.splashAreas[splashPart] = handle
		end

		local profile = SplashCatalog.Index[Properties.EffectName]
		if profile and profile.Sound and SFX[profile.Sound] then
			local Sound = SoundTemplate:Clone()
			Sound.Volume = .75
			Sound.Name = profile.Sound
			Sound.SoundId = SFX[profile.Sound]
			Sound.Looped = true
			Sound.Parent = splashPart
			playSFX(Sound)

			Debris:AddItem(Sound, 15)
		end
	else
		-- Explicit teardown. Owner binding already covers the part being
		-- destroyed, so this is the tidy path rather than the only one -- and it
		-- is nil-safe, unlike what it replaced.
		local handle = active.splashAreas[splashPart]
		if handle then
			SurfaceSplash.Clear(handle)
			active.splashAreas[splashPart] = nil
		end
	end
end

local BURN_LIGHT_COLOR = Color3.fromRGB(255, 120, 40)
local BURN_LIGHT_RANGE = 12
local BURN_LIGHT_MIN_BRIGHTNESS = 1
local BURN_LIGHT_MAX_BRIGHTNESS = 3
local BURN_LIGHT_PULSE_SPEED = 2 -- radians/sec; slow, ~3.1s per full pulse cycle

function StatusEffectModule.Burn(Properties)
	if Properties.active then
		--print("Burn Properties: ", Properties)

		-- replicateToAllClients fires this to EVERY client in the server, not
		-- just the burning target — without this check, the caster (and every
		-- bystander) would also see the Burn timer GUI even though they're not
		-- the one on fire.
		if Properties.character == player.Character then
			EffectTimer.Start("Burn", Properties.Duration)
		end

		-- Refresh pings only carry the extended duration for the timer swipe
		-- above; the VFX/light/sound below are still running from the
		-- original apply and shouldn't be re-triggered on top of themselves.
		if Properties.Refresh then return end

		Properties.character.LeftLowerArm:FindFirstChild("Fire").Enabled = true
		Properties.character.LeftLowerLeg:FindFirstChild("Fire").Enabled = true
		Properties.character.RightLowerArm:FindFirstChild("Fire").Enabled = true
		Properties.character.RightLowerLeg:FindFirstChild("Fire").Enabled = true
		Properties.character.UpperTorso:FindFirstChild("Fire").Enabled = true

		local Sound = SoundTemplate:Clone()
		Sound.Volume = .5
		Sound.Name = "FireBurnDamage"
		Sound.SoundId = SFX.FireBurnDamage
		Sound.RollOffMaxDistance = 100
		Sound.Looped = true
		Sound.Parent = Properties.character.HumanoidRootPart
		playSFX(Sound)

		Debris:AddItem(Sound, 15)

		-- Slow pulsing PointLight on the character while burning; existing
		-- pulse-like effects in this file (e.g. SuperdsCurse's Lighting tween)
		-- use one-shot TweenService eases, not a repeating pulse, so this
		-- drives Brightness directly off a sine wave on Heartbeat instead.
		if active.burnLights[Properties.character] then
			active.burnLights[Properties.character].connection:Disconnect()
			active.burnLights[Properties.character].light:Destroy()
		end

		local light = Instance.new("PointLight")
		light.Name = "BurnLight"
		light.Color = BURN_LIGHT_COLOR
		light.Range = BURN_LIGHT_RANGE
		light.Brightness = BURN_LIGHT_MIN_BRIGHTNESS
		light.Parent = Properties.character.UpperTorso

		local connection = RunService.Heartbeat:Connect(function()
			local pulse = (math.sin(time() * BURN_LIGHT_PULSE_SPEED) + 1) / 2
			light.Brightness = BURN_LIGHT_MIN_BRIGHTNESS + pulse * (BURN_LIGHT_MAX_BRIGHTNESS - BURN_LIGHT_MIN_BRIGHTNESS)
		end)

		active.burnLights[Properties.character] = {light = light, connection = connection}
	else
		EffectTimer.Stop("Burn")

		Properties.character.LeftLowerArm:FindFirstChild("Fire").Enabled = false
		Properties.character.LeftLowerLeg:FindFirstChild("Fire").Enabled = false
		Properties.character.RightLowerArm:FindFirstChild("Fire").Enabled = false
		Properties.character.RightLowerLeg:FindFirstChild("Fire").Enabled = false
		Properties.character.UpperTorso:FindFirstChild("Fire").Enabled = false

		--Properties.character.HumanoidRootPart:FindFirstChild("FireBurnDamage")
		Debris:AddItem(Properties.character.HumanoidRootPart:FindFirstChild("FireBurnDamage"), 0)

		local burnLight = active.burnLights[Properties.character]
		if burnLight then
			burnLight.connection:Disconnect()
			active.burnLights[Properties.character] = nil

			local fadeTween = TS:Create(burnLight.light, TweenInfo.new(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {Brightness = 0, Range = 0})
			fadeTween:Play()
			fadeTween.Completed:Connect(function()
				burnLight.light:Destroy()
			end)
		end
	end
end

function StatusEffectModule.Freeze(Properties)

end

function StatusEffectModule.Zapped(Properties)

end

function StatusEffectModule.SuperdsCurse(Properties)
	local lightingTweenInfo = TweenInfo.new(
		2, -- Duration
		Enum.EasingStyle.Quad, -- Easing style
		Enum.EasingDirection.Out -- Easing direction
	)

	if Properties.active then -- Hit the targets (Local Player is either the Victim or the Caster)
		if Properties.status == 1 then -- Apply Effects
			if Properties.character ~= player.Character then -- The Victim
				-- 1. Spooky Audio changes
				SoundService.AmbientReverb = Enum.ReverbType.GenericReverb
				SoundService.DistanceFactor = 2.0  -- Makes sounds feel closer
				SoundService.DopplerScale = 2.0  -- More pronounced pitch changes
				SoundService.RolloffScale = 1.5   -- Sounds fade faster with distance

				-- 2. Spooky Lighting changes
				local densityTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Density = 2})
				local hazeTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Haze = 2})
				densityTween:Play()
				hazeTween:Play()

				-- 3. Screen GUI Debuff
				local debuffGUICLONE = VFX.DebuffGui:Clone()
				debuffGUICLONE.Darken.Transparency = 1
				debuffGUICLONE.Darken.Visible = true
				debuffGUICLONE.Darken.Vignette.ImageTransparency = 1
				debuffGUICLONE.Darken.Vignette.Visible = true
				debuffGUICLONE.Parent = player.PlayerGui
				TS:Create(debuffGUICLONE.Darken, TweenInfo.new(0.5), {Transparency = .25}):Play()
				TS:Create(debuffGUICLONE.Darken.Vignette, TweenInfo.new(0.25), {ImageTransparency = 0}):Play()

				-- 4. Put the marker on the Victim's own character
				local cloneGUI = deepClone(VFX.SuperdsCurseGui)
				cloneGUI.Parent = player.Character.HumanoidRootPart

			else -- The User (Caster)
				-- The User gets the UI to see victims easily
				for i = 1, #Properties.hitTargets, 1 do
					if Properties.hitTargets[i] == player.Character then continue end
					local cloneGUI = deepClone(VFX.SuperdsCurseGui)
					cloneGUI.Parent = Properties.hitTargets[i].HumanoidRootPart
				end
			end

		elseif Properties.status == 2 then -- Reverting Settings
			if Properties.character ~= player.Character then -- The Victim
				-- 1. Revert Audio
				if OriginalReverbSettings then
					SoundService.AmbientReverb = Enum.ReverbType.NoReverb
					SoundService.DistanceFactor = 3.33  -- Default Roblox value
					SoundService.DopplerScale = 1.0      -- Default
					SoundService.RolloffScale = 1.0      -- Default
				end

				-- 2. Revert Lighting
				local densityTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Density = OGDensity})
				local hazeTween = TS:Create(Lighting.Atmosphere, lightingTweenInfo, {Haze = OGHaze})
				densityTween:Play()
				hazeTween:Play()

				-- 3. Revert and Destroy Screen GUI
				local debuffGui = player.PlayerGui:FindFirstChild("DebuffGui")
				if debuffGui then
					TS:Create(debuffGui.Darken, TweenInfo.new(0.5), {Transparency = 1}):Play()
					Debris:AddItem(debuffGui, 0.5)
				end

				-- 4. Destroy own marker
				local curseGui = player.Character.HumanoidRootPart:FindFirstChild("SuperdsCurseGui")
				if curseGui then
					Debris:AddItem(curseGui, 0.5)
				end

			else -- The User (Caster)
				-- Ends The User UI to see people easily
				for i = 1, #Properties.hitTargets, 1 do
					if Properties.hitTargets[i] == player.Character then continue end
					if Properties.hitTargets[i].HumanoidRootPart:FindFirstChild("SuperdsCurseGui") then
						Properties.hitTargets[i].HumanoidRootPart:FindFirstChild("SuperdsCurseGui"):Destroy()
					end
				end
			end
		end

	else -- Do Ball Thing (Fires for EVERYONE in the server to see the explosion)

		local cloneInner = deepClone(VFX.SuperdsCurseInner)
		local cloneInner2 = deepClone(VFX.SuperdsCurseInner2)
		local cloneOuter = deepClone(VFX.SuperdsCurseOuter)

		local Sound = SoundTemplate:Clone()
		Sound.Volume = .5
		Sound.RollOffMaxDistance = 200
		Sound.Name = "SuperdsCurseSFX"
		Sound.Parent = Properties.character.HumanoidRootPart
		Sound.SoundId = SFX.SuperdsCurse

		cloneInner.Parent = workspace.FX
		cloneInner2.Parent = workspace.FX
		cloneOuter.Parent = workspace.FX
		cloneInner.CFrame = Properties.character.HumanoidRootPart.CFrame
		cloneInner2.CFrame = Properties.character.HumanoidRootPart.CFrame
		cloneOuter.CFrame = Properties.character.HumanoidRootPart.CFrame

		playSFX(Sound)
		Debris:AddItem(Sound, 20)

		local innerOriginalSize = cloneInner.Size
		local outerOriginalSize = cloneOuter.Size

		-- Create tweens to rapidly increase size
		local tweenInfo = TweenInfo.new(
			3, -- Duration (adjust as needed)
			Enum.EasingStyle.Cubic, -- Easing style
			Enum.EasingDirection.Out, -- Easing direction
			0, -- Repeat count (0 means don't repeat)
			false, -- Reverse
			0 -- Delay
		)

		-- Inner ball tweens
		local innerTween = TS:Create(cloneInner, tweenInfo, {Size = innerOriginalSize * 235, Transparency = 1})
		local innerTween2 = TS:Create(cloneInner2, tweenInfo, {Size = innerOriginalSize * 235, Transparency = 1})

		-- Outer ball tween
		local outerTween = TS:Create(cloneOuter, tweenInfo, {Size = outerOriginalSize * 235, Transparency = 1})

		-- Play tweens
		innerTween:Play()
		innerTween2:Play()
		outerTween:Play()

		innerTween.Completed:Connect(function() Debris:AddItem(cloneInner, 0) end)
		innerTween2.Completed:Connect(function() Debris:AddItem(cloneInner2, 0) end)
		outerTween.Completed:Connect(function() Debris:AddItem(cloneOuter, 0) end)
	end
end

return StatusEffectModule
