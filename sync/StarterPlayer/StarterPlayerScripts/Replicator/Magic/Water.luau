local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local itemIndex = require(RS.Modules.Index.Items)

local player = Players.LocalPlayer

local Assets = RS.Assets
local MagicAssets = Assets.Magic
local WaterAssets = MagicAssets.Water

local clouds = workspace.Terrain.Clouds
local atmos = Lighting.Atmosphere

local UI = RS.UI

local SFX = {
	rain = workspace.SFX.rainSound,
	LightningPt1 = "rbxassetid://134368189855485",
	LightningPt2 = "rbxassetid://71986406511576",
	Flashbang = "rbxassetid://133456437767244",
	WallCrash = "rbxassetid://96522648016298",
}

local VFX = {
	Waterball = WaterAssets.Waterball,

	LightningVFXPart = WaterAssets.Lightning,
	WhiteFrame = RS.UI.General.WhiteFrame,
	SnowPart = WaterAssets.SnowPart,
	IcePart = WaterAssets.IcePart,

	IceCube = WaterAssets.IceCube,
	SnowflakeEmitter = WaterAssets.Snowflake,
	SparkleEmitter = WaterAssets.Sparkle,
	IceSpike = WaterAssets.IceSpike,
	FrostNovaStorm = WaterAssets.FrostNovaStorm,
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .9
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 200

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually. NOT used for SFX.rain,
-- which is a persistent ambient sound whose Volume is separately tweened.
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

-- Client-only signal telling GeneralTool.local.luau's MagicCritical arm-aim
-- IK the charged shot actually launched — same lazy find-or-create Earth.luau
-- uses so load order between the Replicator modules doesn't matter.
local Events = RS:WaitForChild("Events")
local MagicProjectileLaunched = Events:FindFirstChild("MagicProjectileLaunched")
if not MagicProjectileLaunched then
	MagicProjectileLaunched = Instance.new("BindableEvent")
	MagicProjectileLaunched.Name = "MagicProjectileLaunched"
	MagicProjectileLaunched.Parent = Events
end

local rotationConnections = {}

local function startRotation(object, speed, isWeld)
	if rotationConnections[object] then
		rotationConnections[object]:Disconnect()
		rotationConnections[object] = nil
	end

	local rotationAngle = 0
	rotationConnections[object] = RunService.Heartbeat:Connect(function(deltaTime)
		if not object or not object.Parent then
			rotationConnections[object]:Disconnect()
			rotationConnections[object] = nil
			return
		end
		rotationAngle = (rotationAngle + speed * deltaTime) % (2 * math.pi)
		if isWeld then
			object.C0 = CFrame.Angles(0, rotationAngle, 0)
		else
			object.CFrame = object.CFrame * CFrame.Angles(0, speed * deltaTime, 0)
		end
	end)
end

local function stopRotation(object)
	if rotationConnections[object] then
		rotationConnections[object]:Disconnect()
		rotationConnections[object] = nil
	end
end

local WaterModule = {}

local activeWaterballs = {}

--========== Normal M1 Waterball (uncharged) ==========--
-- Matches EarthModule.StoneBullet's shape exactly (status 0/1/else, no
-- `active` field — driven by M1.luau's fully generic MagicM1/MagicM1Start/
-- MagicM1Cancel, which resolve ModuleName/FunctionName off the equipped
-- weapon's DefaultSpell). An instant cast at a fixed point in front of the
-- caster within HBCasting.Range, not a traveling raycast projectile — the
-- server-side hit check happens in M1Module.MagicM1 via magnitudeRangeCheck,
-- same as every other Magic M1.
--
-- WaterballCharge (the dedicated charge-loop asset) is NOT used here — its
-- VFX is bugged. Instead the single Waterball asset (Ball/Charge/Release
-- attachments, all three) is cloned once at charge-start and carried
-- straight through to Fire, rather than destroying a charge clone and
-- spawning a separate travel clone.
--
-- TIMING: the charge→fire window is the equipped weapon's own SwingSpeed —
-- GeneralTool.client.luau's MagicM1 holds at `time() - lastHit <
-- weaponSettings.stats.SwingSpeed.Value` between firing "Magic M1 Start"
-- (status 1 here) and the shot (Fire here). That value differs sharply per
-- wand, so a single hardcoded grow time can't fit them all:
--
--   Mistral (Roxy)         SwingSpeed 1.5   DefaultSpell Waterball
--   Aqua Heartia (Quagmire) SwingSpeed 1.0  DefaultSpell Stone Bullet
--   Hand Cast              SwingSpeed 0.7   DefaultSpell Stone Bullet
--
-- Stone Bullet's grow is a flat .6s (Earth.luau's own tweenInfo), which lands
-- at ~86% of Hand Cast's window and ~60% of Aqua Heartia's — it reads right
-- because both are short. Waterball's old flat .4s against Mistral's 1.5s
-- filled only ~27% of the hold, so the orb finished swelling almost
-- immediately and then floated fully-formed for over a second before
-- release. Deriving from SwingSpeed keeps that same "still growing as you
-- release" feel on every wand instead of just the one it was tuned against.
local WATERBALL_GROW_FRACTION = 0.8 -- portion of the charge window the orb spends swelling (Stone Bullet sits ~.6–.86; the top of that range suits water's slower swell)
local WATERBALL_FALLBACK_SWING_SPEED = 1 -- used only if the weapon has no Stats.SwingSpeed to read

-- Reads the equipped weapon's SwingSpeed off the ReplicatedStorage.Items
-- template (same RS.Items lookup the Melee replicators use) rather than the
-- equipped clone — the template always has the Stats folder, and this runs
-- for every nearby player's cast, not just the local one.
local ItemsFolder = RS:WaitForChild("Items")

local function getSwingSpeed(itemName)
	local template = ItemsFolder:FindFirstChild(itemName)
	local stats = template and template:FindFirstChild("Stats")
	local swingSpeed = stats and stats:FindFirstChild("SwingSpeed")
	return (swingSpeed and swingSpeed.Value) or WATERBALL_FALLBACK_SWING_SPEED
end

function WaterModule.Waterball(Properties)
	if Properties.status == 0 then --Cancel
		local active = activeWaterballs[Properties.character]
		if active then
			if active.growTween then
				active.growTween:Cancel()
			end
			if active.weld then
				active.weld:Destroy()
			end
			if active.spellClone and active.spellClone.Parent then
				active.spellClone:Destroy()
			end
			activeWaterballs[Properties.character] = nil
		end

	elseif Properties.status == 1 then --Start
		local TipAttachment = Properties.character[Properties.itemName].TipAttachment

		local spellClone = VFX.Waterball:Clone()
		spellClone.Name = Properties.character.Name .. "_Waterball"
		spellClone.Parent = TipAttachment
		spellClone.CFrame = TipAttachment.CFrame
		spellClone.CanCollide = false

		local weld = Instance.new("Weld")
		weld.Part0 = TipAttachment
		weld.Part1 = spellClone
		weld.Name = "Waterball_Weld"
		weld.Parent = Properties.character.HumanoidRootPart

		-- Grow the orb mesh in from nothing (Size 0, fully transparent) up to
		-- the asset's own authored Size/Transparency, same "start at 0, tween
		-- to the real value" shape Fireball.luau uses for its Charge/Ember
		-- NumberSequence multiplier. Duration tracks this wand's own charge
		-- window (see the SwingSpeed table above) so the swell still reads as
		-- in-progress at release on a slow wand like Mistral.
		local growTime = getSwingSpeed(Properties.itemName) * WATERBALL_GROW_FRACTION

		local targetSize = spellClone.Size
		local targetTransparency = spellClone.Transparency
		spellClone.Size = Vector3.zero
		spellClone.Transparency = 1

		local growTween = TS:Create(spellClone,
			TweenInfo.new(growTime, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
			{ Size = targetSize, Transparency = targetTransparency }
		)
		growTween:Play()

		activeWaterballs[Properties.character] = {
			spellClone = spellClone,
			weld = weld,
			growTween = growTween,
			targetSize = targetSize,
			targetTransparency = targetTransparency,
		}

		-- Charge-loop particles only — Ball (surface swirl/specs/droplets)
		-- stays off until Fire, right before the shot launches.
		for _, p in ipairs(spellClone.Charge:GetChildren()) do
			p.Enabled = true
		end

		-- No Debris safety-net here (unlike the old two-clone version) — this
		-- same instance is the one Fire below launches, so destroying it on a
		-- timer would blow up any charge held past that timer (which is
		-- exactly what threw "Release is not a valid member of Part" once M1
		-- was held long enough for Debris to start tearing the clone apart
		-- mid-Fire). Cleanup on an interrupted charge is Cancel's (status 0)
		-- job; cleanup on a completed cast is Fire's own tween.Completed below.
	else --Fire
		local active = activeWaterballs[Properties.character]
		if not active then return end

		-- Snap the orb to its finished grown state before it launches — M1 can
		-- release well before WATERBALL_M1_GROW_TIME elapses (a quick tap), and
		-- firing off a half-grown orb would look broken.
		if active.growTween then
			active.growTween:Cancel()
		end

		local spellClone = active.spellClone
		spellClone.Size = active.targetSize
		spellClone.Transparency = active.targetTransparency
		spellClone.Release.Blast:Emit(15)

		if active.weld then
			active.weld:Destroy()
		end

		-- Same clone carries from charge straight into flight — re-parent out
		-- of the TipAttachment and into workspace.FX, then anchor it in place
		-- to travel under the tween below instead of a fresh Waterball clone.
		spellClone.Name = Properties.character.Name .. "_WaterballFire"
		spellClone.Parent = workspace.FX
		spellClone.CanCollide = false
		spellClone.Anchored = true

		local startPos = Properties.character[Properties.itemName].TipAttachment.CFrame.Position
		local direction = Properties.character.HumanoidRootPart.CFrame.LookVector

		spellClone.CFrame = CFrame.new(startPos, startPos + direction)

		local range = itemIndex.Index[Properties.itemName].HBCasting.Range - 5
		local endPosition = startPos + (direction * range)

		-- Ball VFX (the orb's surface swirl/specs/droplets) switches on right
		-- here, immediately before the shot launches.
		for _, p in ipairs(spellClone.Ball:GetChildren()) do
			p.Enabled = true
		end

		local tweenInfo = TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
		local tween = TS:Create(spellClone, tweenInfo, { Position = endPosition })
		tween:Play()

		tween.Completed:Connect(function()
			for _, p in ipairs(spellClone.Ball:GetChildren()) do
				p.Enabled = false
			end
			for _, p in ipairs(spellClone.Charge:GetChildren()) do
				p.Enabled = false
			end
			Debris:AddItem(spellClone, 0)
		end)

		activeWaterballs[Properties.character] = nil
	end
end

--========== Waterball Ability (charged/scaled variant) ==========--
-- Separate from WaterModule.Waterball above, which continues to serve normal
-- M1 exactly as before. Mirrors EarthModule.StoneBulletCritical's status
-- 1/2/3 shape (charge start / launch / impact) and its own isolated state
-- table.
--
-- Deliberately built to LOOK like the M1 Waterball, just scaled up: same
-- single VFX.Waterball clone carried from charge straight into flight (not a
-- separate WaterballCharge asset), same Charge-particles-first-then-Ball-at-
-- fire sequencing, same Release.Blast emit on launch. The only difference is
-- that everything is scaled by chargeScale.
--
-- An earlier version scaled only the Part's Size, which did almost nothing
-- visually: the Waterball asset's visible water is entirely ParticleEmitters
-- (Ball/Outer/InnerSwirl/Droplets, Charge/InnerEmber/OuterSpecs,
-- Release/Blast) whose sizes live in their own Size NumberSequences, and
-- particles do NOT inherit their parent Part's Size. Scaling the tree —
-- emitter NumberSequences and Attachment offsets alongside the Part — is
-- what actually makes a charged shot read as bigger.
local activeCriticalWaterballs = {}

local MAGIC_CRITICAL_MAX_CHARGE_TIME = 5 -- mirrors the server's MAX_CHARGE_TIME
local MAGIC_CRITICAL_MAX_SCALE = 4 -- mirrors the server's MAX_CHARGE_SCALE

-- Slack past MAX_CHARGE_TIME before the charge ramp gives up on a status 2
-- that is never coming (caster died/respawned mid-charge). Generous enough to
-- cover the server's own round-trip on a legitimately maxed-out hold — the
-- ramp has already clamped to full scale by then, so overshooting it costs
-- nothing visually.
local CHARGE_RAMP_GRACE = 3

-- Scales a whole VFX tree by chargeScale: the root Part's Size, every
-- Attachment's offset (so emitters mounted off-centre move outward with the
-- orb instead of staying pinned at the original radius), and every
-- ParticleEmitter's Size NumberSequence.
--
-- Same shape as EarthModule.scaleVFXTree in Earth.luau (Stone Bullet
-- Critical's own rescaler) minus the Trail branch, since Waterball's asset
-- has no Trails. Base values are cached in attributes on first call so the
-- live charge ramp can call this every frame without compounding.
local function scaleWaterballTree(root, chargeScale, baseSize)
	root.Size = baseSize * chargeScale

	for _, descendant in ipairs(root:GetDescendants()) do
		if descendant:IsA("Attachment") then
			local base = descendant:GetAttribute("BasePosition")
			if not base then
				base = descendant.Position
				descendant:SetAttribute("BasePosition", base)
			end
			descendant.Position = base * chargeScale
		elseif descendant:IsA("ParticleEmitter") then
			local base = descendant:GetAttribute("BaseSize")
			if not base then
				base = descendant.Size
				descendant:SetAttribute("BaseSize", base)
			end
			local keypoints = {}
			for i, keypoint in ipairs(base.Keypoints) do
				keypoints[i] = NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * chargeScale, keypoint.Envelope * chargeScale)
			end
			descendant.Size = NumberSequence.new(keypoints)
		end
	end
end

function WaterModule.WaterballCritical(Properties)
	if Properties.status == 1 then --Charge start
		local TipAttachment = Properties.character[Properties.itemName].TipAttachment

		-- VFX.Waterball, not VFX.WaterballCharge — the same asset the M1 uses,
		-- so the Critical reads as the same spell. This one clone carries from
		-- charge straight into flight (see status 2), exactly like the M1's
		-- Start->Fire path, which is also why it has the Ball attachment the
		-- flight phase needs.
		local spellClone = VFX.Waterball:Clone()
		spellClone.Name = Properties.character.Name .. "_WaterballCritical"
		spellClone.Parent = TipAttachment
		spellClone.CFrame = TipAttachment.CFrame
		spellClone.CanCollide = false
		spellClone.Massless = true

		local weld = Instance.new("Weld")
		weld.Part0 = TipAttachment
		weld.Part1 = spellClone
		weld.Name = "WaterballCritical_Weld"
		weld.Parent = Properties.character.HumanoidRootPart

		-- Charge-loop particles only, Ball stays off until launch — same
		-- sequencing as the M1's Start branch.
		for _, p in ipairs(spellClone.Charge:GetChildren()) do
			p.Enabled = true
		end

		startRotation(weld, 6, true)

		-- Authored size captured BEFORE any scaling, so the live ramp below and
		-- the launch branch both scale from the same baseline.
		local baseSize = spellClone.Size

		-- Grow in from nothing like the M1 does, but ramp all the way to
		-- MAGIC_CRITICAL_MAX_SCALE across the full hold window. A release part
		-- way through just stops the ramp at whatever scale it reached.
		--
		-- Driven by Heartbeat rather than TweenService because the Part's Size
		-- is only a fraction of what has to grow: the emitters' own Size
		-- NumberSequences and the Attachment offsets need rescaling too, and
		-- those can't be handed to a single Tween. Same reason Stone Bullet
		-- Critical drives its own growth from Heartbeat.
		local chargeStartTime = time()
		local growConnection
		growConnection = RunService.Heartbeat:Connect(function()
			-- Self-terminating on three conditions, because status 2 is not
			-- guaranteed to arrive: the server always fires it in a normal
			-- cast, but a caster who dies or respawns mid-charge never gets
			-- there, and a per-frame connection left running is worse than the
			-- tween this replaced. Clone destroyed, character gone, or held
			-- well past the max window all stop it.
			if not spellClone.Parent
				or not Properties.character.Parent
				or time() - chargeStartTime > MAGIC_CRITICAL_MAX_CHARGE_TIME + CHARGE_RAMP_GRACE then
				growConnection:Disconnect()
				return
			end
			local heldFraction = math.clamp((time() - chargeStartTime) / MAGIC_CRITICAL_MAX_CHARGE_TIME, 0, 1)
			local liveScale = 1 + heldFraction * (MAGIC_CRITICAL_MAX_SCALE - 1)
			scaleWaterballTree(spellClone, liveScale, baseSize)
		end)

		activeCriticalWaterballs[Properties.character] = {
			spellClone = spellClone,
			weld = weld,
			growConnection = growConnection,
			baseSize = baseSize,
		}

	elseif Properties.status == 2 then --Launch: server confirmed the shot
		local active = activeCriticalWaterballs[Properties.character]
		if not active then return end

		if Properties.character == player.Character then
			MagicProjectileLaunched:Fire()
		end

		-- Stop the live grow ramp, then pin the tree to the server's
		-- authoritative chargeScale. The ramp is client-side timing and the
		-- server's value is what damage/hitbox/range actually used, so this
		-- snap keeps the visible orb honest about the shot that was fired.
		if active.growConnection then
			active.growConnection:Disconnect()
		end

		local chargeScale = Properties.chargeScale or 1

		local spellClone = active.spellClone
		scaleWaterballTree(spellClone, chargeScale, active.baseSize)

		-- Blast burst on release, scaled with the shot — the M1 emits a flat
		-- 15 here; a charged shot's release should read bigger.
		spellClone.Release.Blast:Emit(math.floor(15 * chargeScale))

		stopRotation(active.weld)
		active.weld:Destroy()

		-- Same clone carries from charge into flight (the M1's Fire branch does
		-- exactly this): re-parent out of the TipAttachment into workspace.FX
		-- and anchor it to travel under the tween below.
		spellClone.Name = Properties.character.Name .. "_WaterballCriticalFire"
		spellClone.Parent = workspace.FX
		spellClone.CanCollide = false
		spellClone.Anchored = true

		local startPos = Properties.character[Properties.itemName].TipAttachment.CFrame.Position

		local direction = Properties.direction
		if typeof(direction) ~= "Vector3" or direction.Magnitude < 0.01 then
			direction = Properties.character.HumanoidRootPart.CFrame.LookVector
		else
			direction = direction.Unit
		end
		spellClone.CFrame = CFrame.new(startPos, startPos + direction)

		-- Ball VFX switches on right as the shot launches, same as the M1.
		for _, p in ipairs(spellClone.Ball:GetChildren()) do
			p.Enabled = true
		end

		-- Must match the server's own range formula (Waterball.luau's
		-- BASE_RANGE * 1.5 * chargeScale, pinned to Mistral's HBCasting.Range).
		local range = (itemIndex.Index["Mistral"].HBCasting.Range * 1.5) * chargeScale
		local endPosition = startPos + (direction * range)

		local tweenInfo = TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
		local tween = TS:Create(spellClone, tweenInfo, { Position = endPosition })
		tween:Play()

		tween.Completed:Connect(function()
			-- Switch the loops off before cleanup so the orb doesn't keep
			-- emitting at the end of its flight, same as the M1's Fire branch.
			for _, p in ipairs(spellClone.Ball:GetChildren()) do
				p.Enabled = false
			end
			for _, p in ipairs(spellClone.Charge:GetChildren()) do
				p.Enabled = false
			end
			Debris:AddItem(spellClone, 0)
		end)

		activeCriticalWaterballs[Properties.character] = nil

	elseif Properties.status == 3 then --Impact
		local position = Properties.position
		if not position then return end

		local chargeScale = Properties.chargeScale or 1

		local impact = VFX.Waterball:Clone()
		impact.Anchored = true
		impact.CanCollide = false
		-- Scale the whole tree, not just the Part — Release/Blast's own Size
		-- NumberSequence is what the splash actually looks like, and particles
		-- don't inherit the Part's Size.
		scaleWaterballTree(impact, chargeScale, impact.Size)
		impact.Position = position
		impact.Parent = workspace.FX
		for _, p in ipairs(impact.Release:GetChildren()) do
			p:Emit(math.floor(20 * chargeScale))
		end

		local sound = SoundTemplate:Clone()
		sound.Parent = impact
		sound.SoundId = SFX.LightningPt2
		sound.Volume = .5 * chargeScale
		playSFX(sound)
		Debris:AddItem(sound, 5)
		Debris:AddItem(impact, 3)

		GeneralFunctions.CameraShake(position, 4 * chargeScale, 1)
	end
end

function WaterModule.Damage(Properties)

end

function WaterModule.Block(Properties)

end

function WaterModule.Parry(Properties)

end

function WaterModule.Lightning(Properties)
	if Properties.active == true then
		if Properties.status == 1 then
			local LightningClone = workspace.FX:FindFirstChild(Properties.character.Name .. "_LightningSpellVFX")

			local pointLights = {}
			for i = 1, 7 do
				local attachment = LightningClone:FindFirstChild("Light0" .. i)
				if attachment then
					local pl = attachment:FindFirstChild("PointLight")
					if pl then
						table.insert(pointLights, pl)
					end
				end
			end

			local Sound = SoundTemplate:Clone()
			Sound.RollOffMaxDistance = 5000
			--set rolloff mode on sound
			Sound.Name = "LightningSFX"
			Sound.Parent = LightningClone.CircleBottom
			Sound.SoundId = SFX.LightningPt2
			Sound.Volume = 6

			LightningClone.Lower.Start:Emit(1)

			local transparencyInfoLightningFirst
			local transparencyInfoOuter1First
			local transparencyInfoOuter2First
			local transparencyInfoOuter3First

			local tweenLightningFirst
			local tweenOuter1First
			local tweenOuter2First
			local tweenOuter3First

			local sizeInfoLightningSecond
			local sizeInfoOuter1Second
			local sizeInfoOuter2Second
			local sizeInfoOuter3Second

			local tweenLightningSecond
			local tweenOuter1Second
			local tweenOuter2Second
			local tweenOuter3Second

			local flag = false

			task.spawn(function()
				transparencyInfoLightningFirst = TweenInfo.new(
					.25,
					Enum.EasingStyle.Bounce,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)
				transparencyInfoOuter1First = TweenInfo.new(
					.25,
					Enum.EasingStyle.Bounce,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)
				transparencyInfoOuter2First = TweenInfo.new(
					.25,
					Enum.EasingStyle.Bounce,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)
				transparencyInfoOuter3First = TweenInfo.new(
					.25,
					Enum.EasingStyle.Bounce,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)

				----------

				sizeInfoLightningSecond = TweenInfo.new(
					1,
					Enum.EasingStyle.Sine,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)
				sizeInfoOuter1Second = TweenInfo.new(
					1.1,
					Enum.EasingStyle.Sine,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)
				sizeInfoOuter2Second = TweenInfo.new(
					1.2,
					Enum.EasingStyle.Sine,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)
				sizeInfoOuter3Second = TweenInfo.new(
					1.3,
					Enum.EasingStyle.Sine,
					Enum.EasingDirection.InOut,
					0, -- Repeat count (-1 for infinite)
					false -- Reverses
				)

				tweenLightningFirst = TS:Create(LightningClone, transparencyInfoLightningFirst, {Transparency = 0})
				tweenOuter1First = TS:Create(LightningClone.Outer1, transparencyInfoOuter1First, {Transparency = .975})
				tweenOuter2First = TS:Create(LightningClone.Outer2, transparencyInfoOuter2First, {Transparency = .95})
				tweenOuter3First = TS:Create(LightningClone.Outer3, transparencyInfoOuter3First, {Transparency = .925})

				----------

				tweenLightningSecond = TS:Create(LightningClone, sizeInfoLightningSecond, {Size = Vector3.new(0.01, 300, 0.01)})
				tweenOuter1Second = TS:Create(LightningClone.Outer1, sizeInfoOuter1Second, {Size = Vector3.new(300, 0.01, 0.01)})
				tweenOuter2Second = TS:Create(LightningClone.Outer2, sizeInfoOuter2Second, {Size = Vector3.new(300, 0.01, 0.01)})
				tweenOuter3Second = TS:Create(LightningClone.Outer3, sizeInfoOuter3Second, {Size = Vector3.new(300, 0.01, 0.01)})

				flag = true
			end)

			task.wait(.25)

			for _, pl in ipairs(pointLights) do
				TS:Create(pl, TweenInfo.new(0.02, Enum.EasingStyle.Linear), {Brightness = 150, Range = 200}):Play()
			end

			local flickering = true
			local ijk = 0
			task.spawn(function()
				task.wait(0.25)
				while flickering do
					local bright = math.random(50 - ijk, 200 - ijk)
					for _, pl in ipairs(pointLights) do
						pl.Brightness = bright
					end
					task.wait(0.02)
					ijk += 2
				end
			end)

			repeat
				task.wait(.001)
			until flag

			tweenLightningFirst.Completed:Connect(function()
				tweenLightningSecond:Play()
				tweenOuter1Second:Play()
				tweenOuter2Second:Play()
				tweenOuter3Second:Play()
				task.wait(.1)
				LightningClone.CircleBottom.Center.Crack.Enabled = true
			end)

			LightningClone.CircleBottom.SpotLight.Enabled = true

			LightningClone.MiniCircle.Lightning1:Emit(2)
			LightningClone.MiniCircle.Lightning2:Emit(2)
			LightningClone.MiniCircle.Lightning3:Emit(2)
			LightningClone.MiniCircle.Lightning4:Emit(2)

			tweenLightningFirst:Play()
			tweenOuter1First:Play()
			tweenOuter2First:Play()
			tweenOuter3First:Play()

			playSFX(Sound)

			tweenOuter3Second.Completed:Connect(function()
				flickering = false
				LightningClone.Transparency = 1
				LightningClone.Outer1.Transparency = 1
				LightningClone.Outer2.Transparency = 1
				LightningClone.Outer3.Transparency = 1
				LightningClone.CircleBottom.SpotLight.Enabled = false
				for _, pl in ipairs(pointLights) do
					TS:Create(pl, TweenInfo.new(1, Enum.EasingStyle.Sine, Enum.EasingDirection.Out), {Brightness = 0, Range = 0}):Play()
				end
			end)

			local Sound67 = SoundTemplate:Clone()
			Sound67.SoundId = SFX.WallCrash
			Sound67.RollOffMaxDistance = 1000
			Sound67.Volume = 3
			Sound67.Parent = LightningClone.CircleBottom

			GeneralFunctions.UniversalCrater({
				Round = false,
				--Delayed = true,
				Rotation = 20,
				Radius = 15,
				Tilt = 10,
				EruptionForce = 8,
				ForwardForce = 0,
				RockCount = 20,
				MaxHeight = 5,
				MinHeight = 2,
				Position = LightningClone.CircleBottom.Position,
			})

			GeneralFunctions.eruptingRocks({
				Position = LightningClone.CircleBottom.Position,
				XSize = 50,
				ZSize = 50,
				RockCount = 100,
				MaxHeight = 100,
				MinHeight = 10,
				EruptionForce = 10,
				ForwardForce = 10,
				Character = Properties.character
			})

			playSFX(Sound67)

			GeneralFunctions.CameraShake(LightningClone.CircleBottom.Position, 20, 3)

			--if Properties.target == player.Character then
			--	task.wait(.2)
			--	local a = VFX.WhiteFrame:Clone()
			--	a.Parent = player.PlayerGui.FX
			--	TS:Create(a, TweenInfo.new(5), {Transparency = 1}):Play()
			--end
		elseif Properties.status == 2 then
			task.wait(.2)
			local a = VFX.WhiteFrame:Clone()
			a.Parent = player.PlayerGui.FX
			player.PlayerGui.FX.DisplayOrder = 10
			a.Transparency = 0
			--TS:Create(a, TweenInfo.new(3), {Transparency = 1}):Play()

			local Sound = SoundTemplate:Clone()
			Sound.Volume = 3
			Sound.SoundId = SFX.Flashbang
			Sound.Parent = player.Character.HumanoidRootPart
			playSFX(Sound)
			task.wait(2)
			local tween = TS:Create(a, TweenInfo.new(2), {Transparency = 1})
			tween:Play()
			tween.Completed:Connect(function()
				player.PlayerGui.FX.DisplayOrder = 0
			end)
		end
	else
		SFX.rain:Play()
		TS:Create(atmos, TweenInfo.new(2.5), {Density = .5}):Play()
		TS:Create(clouds, TweenInfo.new(2.5), {Density = .75}):Play()
		TS:Create(clouds, TweenInfo.new(2.5), {Cover = .90}):Play()
		TS:Create(SFX.rain, TweenInfo.new(4), {Volume = 1.25}):Play()
		TS:Create(Lighting, TweenInfo.new(2.5), {ExposureCompensation = -0.5}):Play()

		local LightningClone = VFX.LightningVFXPart:Clone()
		LightningClone.Name = Properties.character.Name .. "_LightningSpellVFX"
		LightningClone.Parent = workspace.FX
		--LightningClone.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, 66.25, -100) * CFrame.Angles(0, 0, 0)
		LightningClone.CFrame = Properties.targetPosition * CFrame.new(0, 69.125, 0)
		LightningClone.Top.Lightning1.Enabled = true
		LightningClone.Top.Swirl.Enabled = true
		LightningClone.Top.ThickSwirl.Enabled = true

		LightningClone.CircleTop.Clouds.Enabled = true
		LightningClone.CircleTop.Rain.Enabled = true
		LightningClone.CircleTop.Swirl.Enabled = true

		LightningClone.CircleBottom.RainSplash.Enabled = true

		--for i = 1, 7 do
		--	local attachment = LightningClone:FindFirstChild("Light0" .. i)
		--	if attachment then
		--		local pl = attachment:FindFirstChild("PointLight")
		--		if pl then
		--			pl.Brightness = 0.1
		--			pl.Range = 20
		--		end
		--	end
		--end

		local Sound = SoundTemplate:Clone()
		Sound.RollOffMaxDistance = 1000
		Sound.Name = "LightningSFX"
		Sound.Parent = LightningClone.CircleBottom
		Sound.SoundId = SFX.LightningPt1

		Sound.Volume = 1.75

		playSFX(Sound)

		task.wait(18)
		SFX.rain:Play()
		TS:Create(atmos, TweenInfo.new(10), {Density = 0}):Play()
		TS:Create(clouds, TweenInfo.new(10), {Density = 0}):Play()
		TS:Create(clouds, TweenInfo.new(10), {Cover = 0}):Play()
		TS:Create(SFX.rain, TweenInfo.new(6), {Volume = 0}):Play()
		TS:Create(Lighting, TweenInfo.new(10), {ExposureCompensation = 0}):Play()


		LightningClone.Top.Lightning1.Enabled = false
		LightningClone.Top.Swirl.Enabled = false
		LightningClone.Top.ThickSwirl.Enabled = false

		LightningClone.CircleTop.Clouds.Enabled = false
		LightningClone.CircleTop.Rain.Enabled = false
		LightningClone.CircleTop.Swirl.Enabled = false

		LightningClone.CircleBottom.RainSplash.Enabled = false

		Debris:AddItem(LightningClone)
	end
end

function WaterModule.FrostNova(Properties)
	if Properties.active then
		print(Properties)
		for _, target in pairs(Properties.hitTargets) do
			local targetHRP = target:FindFirstChild("HumanoidRootPart")
			if not targetHRP then continue end

			task.spawn(function()
				-- Determine the area to encase (roughly the size of a character)
				local areaSize = Vector3.new(4, 6, 4) 
				local cubeCount = 24 -- Increased count to cover the vertical height

				for i = 1, cubeCount do
					local iceCube = VFX.IceCube:Clone()
					iceCube.Parent = workspace.FX

					-- Generate a random position offset within the 'encasement' area
					local randomOffset = Vector3.new(
						math.random(-areaSize.X/2, areaSize.X/2),
						math.random(-areaSize.Y/2, areaSize.Y/2), -- Vertical offset
						math.random(-areaSize.Z/2, areaSize.Z/2)
					)

					local randomTransparencyOffset = math.random(1, 10)
					iceCube.Transparency = iceCube.Transparency + randomTransparencyOffset / 100

					-- Position the cube relative to the HRP and add random rotation
					iceCube.CFrame = targetHRP.CFrame * CFrame.new(randomOffset) * CFrame.Angles(
						math.rad(math.random(0, 360)), 
						math.rad(math.random(0, 360)), 
						math.rad(math.random(0, 360))
					)

					-- Weld to the target so the ice follows them if they move/fall
					local weld = Instance.new("WeldConstraint")
					weld.Part0 = iceCube
					weld.Part1 = targetHRP
					weld.Parent = iceCube

					-- 20% chance to add Snowflake and Sparkle emitters
					if math.random(1, 10) == 1 then
						local snow = VFX.SnowflakeEmitter:Clone()
						local sparkle = VFX.SparkleEmitter:Clone()

						snow.Lifetime = NumberRange.new(math.random(50, 125) / 100)
						sparkle.Lifetime = NumberRange.new(math.random(85, 150) / 100)

						snow.Parent = iceCube
						sparkle.Parent = iceCube

						if snow:IsA("ParticleEmitter") then snow.Enabled = true end
						if sparkle:IsA("ParticleEmitter") then sparkle.Enabled = true end
					end

					Debris:AddItem(iceCube, 5)
				end
			end)
		end
	else
		-- Your existing storm effect code
		local FrostNovaStorm = VFX.FrostNovaStorm:Clone()
		FrostNovaStorm.CFrame = Properties.character.HumanoidRootPart.CFrame * CFrame.new(0, 50, 0) * CFrame.Angles(0, 0, math.rad(90))
		FrostNovaStorm.Parent = workspace.FX

		FrostNovaStorm.CenterTop.Swirl1.Enabled = true
		FrostNovaStorm.CenterTop.Swirl2.Enabled = true

		FrostNovaStorm.Clouds.Enabled = true
		FrostNovaStorm.Snowflake1.Enabled = true
		FrostNovaStorm.Snowflake2.Enabled = true

		task.wait(8)

		FrostNovaStorm.CenterTop.Swirl1.Enabled = false
		FrostNovaStorm.CenterTop.Swirl2.Enabled = false

		FrostNovaStorm.Clouds.Enabled = false
		FrostNovaStorm.Snowflake1.Enabled = false
		FrostNovaStorm.Snowflake2.Enabled = false
		Debris:AddItem(FrostNovaStorm)
	end
end

return WaterModule
