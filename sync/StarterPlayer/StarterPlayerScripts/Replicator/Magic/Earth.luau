local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)
local itemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local player = Players.LocalPlayer

local Assets = RS.Assets
local GeneralMagicAssets = RS.Assets.Magic
local EarthMagicAssets = GeneralMagicAssets.Earth

-- Client-only signal (never replicates) telling GeneralTool.local.luau's
-- MagicCritical arm-aim IK the charged shot has actually launched, so it can
-- stop tracking the mouse at the true fire moment instead of when the
-- charge-hold input merely resolved. Same lazy find-or-create both scripts
-- use so load order between the two LocalScripts doesn't matter.
local Events = RS:WaitForChild("Events")
local MagicProjectileLaunched = Events:FindFirstChild("MagicProjectileLaunched")
if not MagicProjectileLaunched then
	MagicProjectileLaunched = Instance.new("BindableEvent")
	MagicProjectileLaunched.Name = "MagicProjectileLaunched"
	MagicProjectileLaunched.Parent = Events
end

local SFX = {
	RockImpact = "rbxassetid://121592456623025",
	EarthParry = "rbxassetid://122967763412072",
	EarthLanceStart = "rbxassetid://117553080953132",
	EarthLanceEnd = "rbxassetid://106013129950151",
	Block = "rbxassetid://17593058964",
	BlockBreaker = "rbxassetid://18879924932",
	StoneBulletSpin = "rbxassetid://72200862490381",
	StoneBulletBlast = "rbxassetid://71332639123547",
	StoneBulletStart = "rbxassetid://73563813610126",
}

local VFX = {
	StoneBullet = EarthMagicAssets.StoneBullet,
	Hit = EarthMagicAssets.Hit,
	WarnOutline = Assets.General.WarnOutline,
	-- Impact VFX for the Stone Bullet Ability (charged/scaled variant, see
	-- StoneBulletCritical/StoneBulletCriticalImpact below) — a separate asset
	-- from Hit since this needs to visually scale with how big the charged
	-- shot got, not just play at a fixed size.
	["StoneBullet ScaledHit"] = EarthMagicAssets["StoneBullet ScaledHit"],
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .9
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 200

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

local EarthModule = {}

local activeTweens = {}
local rotationConnections = {}

-- Fixed rotation handler that respects the object's original orientation
local function startRotation(object, speed, isWeld)
	if rotationConnections[object] then
		rotationConnections[object]:Disconnect()
		rotationConnections[object] = nil
	end

	local rotationAngle = 0
	local isWeldRotation = isWeld or false
	local weldObject = isWeld and object or nil

	-- Store initial orientation for free objects
	local initialOrientation = not isWeld and object.CFrame - object.Position or nil

	rotationConnections[object] = RunService.Heartbeat:Connect(function(deltaTime)
		if (isWeldRotation and (not weldObject or not weldObject.Parent)) or 
			(not isWeldRotation and (not object or not object.Parent)) then
			rotationConnections[object]:Disconnect()
			rotationConnections[object] = nil
			return
		end

		rotationAngle = (rotationAngle + speed * -deltaTime) % (2 * math.pi)

		if isWeldRotation then
			-- For welds, rotate around the Y-axis (up axis)
			weldObject.C0 = CFrame.Angles(0, rotationAngle, 0)
		else
			-- For free objects, rotate around the Y-axis while maintaining position and original orientation
			local currentPosition = object.Position
			object.CFrame = CFrame.new(currentPosition) * 
				initialOrientation *  -- Maintain original facing direction
				CFrame.Angles(0, rotationAngle, 0) *  -- Apply Y-axis rotation
				initialOrientation:Inverse()  -- Counteract the initial orientation
		end
	end)
end

-- Alternative: Rotate around the object's local Y-axis
local function startLocalRotation(object, speed, isWeld)
	if rotationConnections[object] then
		rotationConnections[object]:Disconnect()
		rotationConnections[object] = nil
	end

	local rotationAngle = 0
	local isWeldRotation = isWeld or false
	local weldObject = isWeld and object or nil

	rotationConnections[object] = RunService.Heartbeat:Connect(function(deltaTime)
		if (isWeldRotation and (not weldObject or not weldObject.Parent)) or 
			(not isWeldRotation and (not object or not object.Parent)) then
			rotationConnections[object]:Disconnect()
			rotationConnections[object] = nil
			return
		end

		if isWeldRotation then
			-- Welds need the absolute accumulated angle because C0 is a fixed offset
			rotationAngle = (rotationAngle + speed * deltaTime) % (2 * math.pi)
			weldObject.C0 = CFrame.Angles(0, rotationAngle, 0)
		else
			-- Free objects multiplying their own CFrame only need the delta angle!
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

function EarthModule.StoneBullet(Properties, Data)
	print("STONE BULLET CLIENT VFX")
	if Properties.status == 0 then --Cancel
		print("CANCELING VFX: 0")
		local active = activeTweens[Properties.character]
		if active then
			print("CANCELING VFX: 1")
			if active.weld then
				stopRotation(active.weld)
				active.weld:Destroy()
				print("CANCELING VFX: 2.1")
			end
			if active.spellClone then

				stopRotation(active.spellClone)
				if active.spellClone.Parent then
					active.spellClone:Destroy()
					print("CANCELING VFX: 2.2")
				end
			end
			activeTweens[Properties.character] = nil
			print("CANCELING VFX: 3")
		end

	elseif Properties.status == 1 then --Start
		local TipAttachment = Properties.character[Properties.itemName].TipAttachment

		local spellClone : Part = VFX.StoneBullet:Clone()
		spellClone.Name = Properties.character.Name .. "_StoneBullet"
		spellClone.Parent = TipAttachment
		spellClone.CFrame = TipAttachment.CFrame
		spellClone.Size = Vector3.new(0.1, 0.1, 0.1)
		spellClone.CanCollide = false
		spellClone.Massless = true

		local weld = Instance.new("Weld")
		weld.Part0 = TipAttachment
		weld.Part1 = spellClone
		weld.C0 = CFrame.new()
		weld.Name = "StoneBullet_Weld"
		weld.Parent = Properties.character.HumanoidRootPart

		local sound0 : Sound = SoundTemplate:Clone()
		sound0.SoundId = SFX.StoneBulletSpin
		sound0.RollOffMaxDistance = 100
		sound0.Volume = .3
		sound0.Looped = true
		sound0.Parent = spellClone
		sound0.TimePosition = .05
		playSFX(sound0)

		local sound1 : Sound = SoundTemplate:Clone()
		sound1.SoundId = SFX.StoneBulletStart
		sound1.RollOffMaxDistance = 100
		sound1.Volume = .5
		sound1.PlaybackSpeed = 2
		sound1.Parent = spellClone
		sound1.TimePosition = .025
		playSFX(sound1)

		-- Start rotation using weld (this should work correctly)
		startRotation(weld, 10, true)

		-- Tween to max size
		local tweenInfo = TweenInfo.new(
			.6,
			Enum.EasingStyle.Elastic,
			Enum.EasingDirection.InOut,
			0,
			false
		)

		local tween = TS:Create(spellClone, tweenInfo, { 
			Size = Vector3.new(0.337, 1.605, 0.337)
		})
		tween:Play()

		activeTweens[Properties.character] = { 
			tween = tween, 
			spellClone = spellClone,
			weld = weld
		}

		local sound2 : Sound = SoundTemplate:Clone()
		sound2.SoundId = SFX.StoneBulletBlast
		sound2.RollOffMaxDistance = 100
		sound2.Volume = .3
		sound2.Parent = spellClone
		sound2.TimePosition = 0

		local connection
		connection = tween.Completed:Connect(function()
			connection:Disconnect()
			playSFX(sound2)

			Debris:AddItem(sound2, 3)
			task.wait(.1)
			if spellClone and spellClone.Parent then
				spellClone.Parent = workspace.FX
			end
		end)

		Debris:AddItem(spellClone, 3)
	else --Fire
		local active = activeTweens[Properties.character]
		if not active then return end

		active.tween:Cancel()
		if active.weld then
			stopRotation(active.weld)
			active.weld:Destroy()
		end

		local spellClone = active.spellClone
		spellClone.Trail1.Enabled = true
		spellClone.Trail2.Enabled = true
		spellClone.Parent = workspace.FX
		spellClone.CanCollide = false
		spellClone.Anchored = true -- (Keep this from the previous fix!)

		-- 1. Grab the raw Position from the Tip and the RootPart's Y height
		local rawStartPos = Properties.character[Properties.itemName].TipAttachment.CFrame.Position
		local rootY = Properties.character.HumanoidRootPart.Position.Y

		-- THE FIX: Keep the Tip's X and Z, but force the Y to always be RootPart + 1.5 studs
		local fixedYHeight = rootY + 1.1
		local startPos = Vector3.new(rawStartPos.X, fixedYHeight, rawStartPos.Z)

		-- 2. Grab the Direction from the RootPart
		local direction = Properties.character.HumanoidRootPart.CFrame.LookVector

		-- 3. Create a new CFrame located at our fixed startPos, pointing where the RootPart is facing
		spellClone.CFrame = CFrame.lookAt(startPos, startPos + direction) * CFrame.Angles(math.rad(-90), 0, 0)

		-- 4. Calculate end position using that exact same direction
		local range = itemIndex.Index[Properties.itemName].HBCasting.Range - 5
		local endPosition = startPos + (direction * range)

		-- Start local rotation (rotates around the object's own Y-axis)
		startLocalRotation(spellClone, 15, false)

		-- Tween only the position while maintaining our new, perfectly straight orientation
		local tweenInfo = TweenInfo.new(
			0.35,
			Enum.EasingStyle.Quad,
			Enum.EasingDirection.Out
		)

		local tween = TS:Create(spellClone, tweenInfo, {
			Position = endPosition
		})
		tween:Play()

		tween.Completed:Connect(function()
			stopRotation(spellClone)
			Debris:AddItem(spellClone, 0)
		end)

		activeTweens[Properties.character] = nil
	end
end

--========== Stone Bullet Ability (charged/scaled variant) ==========--
-- Separate from EarthModule.StoneBullet above, which continues to serve
-- normal M1 exactly as before and is untouched by any of this. One function,
-- branching on Properties.status, matching this file's own convention
-- (EarthModule.StoneBullet/EarthLance/etc. all split their phases this way
-- rather than as separate functions) — status 1 = charge start (hold
-- begins), status 2 = launch (server confirmed the shot), status 3 = impact
-- (the raycast connected with something, character or terrain). Uses its
-- own state table (activeCriticalTweens) so this cast path can never
-- collide with normal M1's own activeTweens even if triggered back-to-back.
local activeCriticalTweens = {}

local MAGIC_CRITICAL_MAX_CHARGE_TIME = 5 -- mirrors the server's max charge window — purely cosmetic pacing here
local MAGIC_CRITICAL_MAX_SCALE = 6 -- mirrors the server's MAX_CHARGE_SCALE

-- SFX scales at half the rate VFX does: a chargeScale of 6x doubles VFX size
-- 6x over baseline but only scales volume by 1 + (6-1)*0.5 = 3.5x — the boom
-- gets louder but not as aggressively as the visual grows.
local SFX_SCALE_FACTOR = 0.5
local function sfxVolumeScale(chargeScale)
	return 1 + (chargeScale - 1) * SFX_SCALE_FACTOR
end

-- Pitch drops as the shot gets bigger (a bigger stone bullet should sound
-- deeper/heavier, not higher), same half-rate-of-VFX relationship as volume
-- but in the opposite direction — clamped so max chargeScale (6x) never
-- drops PlaybackSpeed below 0.75, comfortably audible/undistorted.
local SFX_PITCH_SCALE_FACTOR = 0.05
local function sfxPitchScale(chargeScale)
	return math.clamp(1 - (chargeScale - 1) * SFX_PITCH_SCALE_FACTOR, 0.75, 1)
end

-- Uniformly scales `root` (a Part, not a Model — ScaleTo only works on
-- Models) and every descendant that visually depends on size: BaseParts get
-- their Size and offset from root resized/repositioned, Attachments (End/
-- Midpoint here) get their Position offset scaled so the emitters/trail
-- endpoints they carry move outward proportionally, ParticleEmitters get
-- their Size NumberSequence scaled, and Trails (Tail1-4/Trail1/Trail2) get
-- their WidthScale scaled. `baseScale` is the scale this VFX tree was
-- already at when captured (root.Size / its original authored size) so
-- repeated calls (e.g. the live charge-up ramp) don't compound.
local function scaleVFXTree(root, chargeScale, baseSize)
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
		elseif descendant:IsA("Trail") then
			local base = descendant:GetAttribute("BaseWidthScale")
			if not base then
				base = descendant.WidthScale
				descendant:SetAttribute("BaseWidthScale", base)
			end
			local keypoints = {}
			for i, keypoint in ipairs(base.Keypoints) do
				keypoints[i] = NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * chargeScale, keypoint.Envelope * chargeScale)
			end
			descendant.WidthScale = NumberSequence.new(keypoints)
		end
	end
end

function EarthModule.StoneBulletCritical(Properties)
	if Properties.status == 1 then --Charge start: called the moment the hold begins
		local TipAttachment = Properties.character[Properties.itemName].TipAttachment

		local spellClone : Part = VFX.StoneBullet:Clone()
		spellClone.Name = Properties.character.Name .. "_StoneBulletCritical"
		spellClone.Parent = TipAttachment
		spellClone.CFrame = TipAttachment.CFrame
		spellClone.Size = Vector3.new(0.1, 0.1, 0.1)
		spellClone.CanCollide = false
		spellClone.Massless = true

		local weld = Instance.new("Weld")
		weld.Part0 = TipAttachment
		weld.Part1 = spellClone
		weld.C0 = CFrame.new()
		weld.Name = "StoneBulletCritical_Weld"
		weld.Parent = Properties.character.HumanoidRootPart

		-- Volume ramps alongside the charge-orb tween below (Heartbeat-driven,
		-- since Volume can't be handed to TweenService as a property tween
		-- target the same way Size can) — scaled at half the VFX rate per
		-- sfxVolumeScale, so the charge cue swells but not as sharply as the
		-- orb itself grows.
		local sound0 : Sound = SoundTemplate:Clone()
		sound0.SoundId = SFX.StoneBulletSpin
		sound0.RollOffMaxDistance = 100
		sound0.Volume = .3
		sound0.Looped = true
		sound0.Parent = spellClone
		sound0.TimePosition = .05
		playSFX(sound0)

		local baseSpinVolume = sound0.Volume
		local chargeStartTime = time()
		local volumeConnection
		volumeConnection = RunService.Heartbeat:Connect(function()
			if not sound0.Parent then
				volumeConnection:Disconnect()
				return
			end
			local heldFraction = math.clamp((time() - chargeStartTime) / MAGIC_CRITICAL_MAX_CHARGE_TIME, 0, 1)
			local liveScale = 1 + heldFraction * (MAGIC_CRITICAL_MAX_SCALE - 1)
			sound0.Volume = baseSpinVolume * sfxVolumeScale(liveScale)
			sound0.PlaybackSpeed = sfxPitchScale(liveScale)
		end)

		-- (volumeConnection is stopped explicitly in the status 2/cancel paths below,
		-- not just left to the sound0.Parent guard — spellClone survives past launch.)

		-- Grows all the way to MAGIC_CRITICAL_MAX_SCALE over the full possible
		-- hold window — a release before that just cancels the tween early at
		-- whatever size it's reached, matching the actual charge duration.
		-- Size itself still tweens via TweenService (smooth Elastic-style easing
		-- reads better than stepping it in Heartbeat), but the rest of the VFX
		-- tree (Attachments/ParticleEmitters/Trails — Dirt/Swirly/Tail1-4/etc.)
		-- can't be handed to TweenService as one Tween, so a Heartbeat loop
		-- reads the live Size against BASE_SPELL_SIZE each frame and drives
		-- scaleVFXTree with the equivalent chargeScale.
		local BASE_SPELL_SIZE = Vector3.new(0.337, 1.605, 0.337)
		local tweenInfo = TweenInfo.new(
			MAGIC_CRITICAL_MAX_CHARGE_TIME,
			Enum.EasingStyle.Linear,
			Enum.EasingDirection.Out,
			0,
			false
		)

		local tween = TS:Create(spellClone, tweenInfo, {
			Size = BASE_SPELL_SIZE * MAGIC_CRITICAL_MAX_SCALE
		})
		tween:Play()

		-- Sits pushed forward (the character's own world-space facing
		-- direction, not a guessed local axis on TipAttachment — that guess
		-- is what previously shot the orb "up" instead of forward) as it
		-- charges up, so a bigger orb doesn't expand back through the
		-- hand/tip, AND spins in place at that offset point — same self-spin
		-- as the regular (uncharged) Stone Bullet's startRotation(weld, 10,
		-- true) above, just composed by hand here instead of calling
		-- startRotation directly: that helper always overwrites weld.C0 with
		-- ONLY a rotation (no translation), which would erase the standoff
		-- offset every frame and pull the orb back into the hand/tip. Doing
		-- both in one CFrame — translate to the standoff point, THEN rotate
		-- — spins the orb around its own center at that point instead of
		-- orbiting around the tip.
		local BASE_CLEARANCE = 2 -- studs of standoff at chargeScale 1, before any growth
		local CLEARANCE_PER_SCALE = 0.35 -- extra studs pushed out per point of chargeScale above 1
		local SPIN_SPEED = 10 -- matches the regular Stone Bullet's own startRotation speed
		local spinAngle = 0
		local growConnection
		growConnection = RunService.Heartbeat:Connect(function(deltaTime)
			if not spellClone.Parent then
				growConnection:Disconnect()
				return
			end
			local heldFraction = math.clamp((time() - chargeStartTime) / MAGIC_CRITICAL_MAX_CHARGE_TIME, 0, 1)
			local liveScale = 1 + heldFraction * (MAGIC_CRITICAL_MAX_SCALE - 1)
			scaleVFXTree(spellClone, liveScale, BASE_SPELL_SIZE)

			spinAngle = (spinAngle + SPIN_SPEED * -deltaTime) % (2 * math.pi)

			local root = Properties.character:FindFirstChild("HumanoidRootPart")
			if root then
				local forward = root.CFrame.LookVector
				local clearance = BASE_CLEARANCE + (liveScale - 1) * CLEARANCE_PER_SCALE
				-- weld.C0 is in TipAttachment's local space, so convert the
				-- world-space forward offset into that space before assigning.
				-- Deliberately spins around TipAttachment's own local Y (NOT a
				-- world-space rebuild) — the StoneBullet mesh's "End"/Swirly
				-- attachment offsets are authored assuming the orb keeps
				-- TipAttachment's own basis, so forcing the whole orb to face
				-- world-forward here (a previous attempt) rotated the mesh away
				-- from where those child attachments actually sit, making them
				-- appear to detach/float. Standoff distance is still fine to
                                -- push out along world-forward; just the rotation must stay
                                -- TipAttachment-relative like the original spin did.
				local localOffset = TipAttachment.CFrame:VectorToObjectSpace(forward * clearance)
				weld.C0 = CFrame.new(localOffset) * CFrame.Angles(0, spinAngle, 0)
			end
		end)

		activeCriticalTweens[Properties.character] = {
			tween = tween,
			spellClone = spellClone,
			weld = weld,
			volumeConnection = volumeConnection,
			growConnection = growConnection,
			spinSound = sound0,
			baseSpinVolume = baseSpinVolume,
			baseSpellSize = BASE_SPELL_SIZE,
		}
		
		--
		
		local Copy = VFX.WarnOutline:Clone()
		Copy.OutlineTransparency = 0
		Copy.Parent = Properties.character

		local tweenInfo = TweenInfo.new(
			1.2, -- Duration in seconds (adjust as needed)
			Enum.EasingStyle.Linear, -- Easing style
			Enum.EasingDirection.Out -- Easing direction
		)

		local goal = {
			FillTransparency = 1,
		}

		TS:Create(Copy, tweenInfo, goal):Play()
		
		local tweenInfo2 = TweenInfo.new(
			2, -- Duration in seconds (adjust as needed)
			Enum.EasingStyle.Exponential, -- Easing style
			Enum.EasingDirection.Out -- Easing direction
		)

		local goal = {
			OutlineTransparency = 1,
		}

		TS:Create(Copy, tweenInfo2, goal):Play()
		
		Debris:AddItem(Copy, 8)
		
	elseif Properties.status == 2 then --Launch: server confirmed the shot, fires once release resolves
		local active = activeCriticalTweens[Properties.character]
		if not active then return end

		-- Tell this client's own MagicCritical arm-aim IK (if it was the
		-- caster) that the shot has actually left the wand — this replicates
		-- to every nearby client, but only the caster's own client has that
		-- IK running, so it's harmless for everyone else.
		if Properties.character == player.Character then
			MagicProjectileLaunched:Fire()
		end

		active.tween:Cancel()
		stopRotation(active.weld)
		active.weld:Destroy()

		if active.volumeConnection then
			active.volumeConnection:Disconnect()
		end
		if active.growConnection then
			active.growConnection:Disconnect()
		end
		-- Snap the spin cue's volume to the actual resolved chargeScale (not
		-- whatever the live ramp last read) the instant the server confirms
		-- release, same half-rate SFX scaling as everywhere else.
		local chargeScaleAtLaunch = Properties.chargeScale or 1
		if active.spinSound and active.spinSound.Parent then
			active.spinSound.Volume = active.baseSpinVolume * sfxVolumeScale(chargeScaleAtLaunch)
			active.spinSound.PlaybackSpeed = sfxPitchScale(chargeScaleAtLaunch)
		end

		local spellClone = active.spellClone
		spellClone.Trail1.Enabled = true
		spellClone.Trail2.Enabled = true
		spellClone.Parent = workspace.FX
		spellClone.CanCollide = false
		spellClone.Anchored = true

		-- Fires from the wand tip itself (the arm), not a height-forced point
		-- in front of the character's root — that forced Y (rootY + 1.1)
		-- combined with the old hardcoded LookVector direction below is why
		-- the bolt always looked like it left from the player's front/chest
		-- instead of the hand holding the wand.
		local startPos = Properties.character[Properties.itemName].TipAttachment.CFrame.Position

		-- Properties.direction is the resolved mouse-aim fire direction the
		-- server now sends with the launch dispatch (see Stone Bullet.luau) —
		-- falls back to root facing only if a caster somehow launches without
		-- it (e.g. an NPC/legacy path).
		local direction = Properties.direction
		if typeof(direction) ~= "Vector3" or direction.Magnitude < 0.01 then
			direction = Properties.character.HumanoidRootPart.CFrame.LookVector
		else
			direction = direction.Unit
		end
		spellClone.CFrame = CFrame.lookAt(startPos, startPos + direction) * CFrame.Angles(math.rad(-90), 0, 0)

		local chargeScale = Properties.chargeScale or 1

		-- Snap the traveling bolt to the actual resolved chargeScale — the
		-- pre-launch tween above always grows toward MAGIC_CRITICAL_MAX_SCALE
		-- regardless of how long the hold actually was, so a quick tap would
		-- otherwise still launch a max-size bolt. scaleVFXTree resizes the
		-- root part AND every descendant that reads as size (Attachments'
		-- offsets, ParticleEmitters' Size, Trails' WidthScale — Dirt/Swirly/
		-- Midpoint/Tail1-4/Trail1/Trail2, all of it) to match.
		scaleVFXTree(spellClone, chargeScale, active.baseSpellSize)

		-- Must match the server's own range formula exactly (Stone Bullet.luau's
		-- BASE_RANGE * 1.5 * chargeScale) — BASE_RANGE is pinned to "Hand
		-- Cast"'s HBCasting.Range regardless of which wand is actually
		-- equipped (see that file's header comment), so reading
		-- Properties.itemName's own HBCasting.Range here was wrong whenever
		-- the caster held a different wand: the visible bolt would stop short
		-- of (or overshoot) wherever the server's raycast actually resolved.
		local range = (itemIndex.Index["Hand Cast"].HBCasting.Range * 1.5) * chargeScale
		local endPosition = startPos + (direction * range)

		startLocalRotation(spellClone, 15, false)

		local tweenInfo = TweenInfo.new(
			0.35,
			Enum.EasingStyle.Quad,
			Enum.EasingDirection.Out
		)

		local tween = TS:Create(spellClone, tweenInfo, {
			Position = endPosition
		})
		tween:Play()

		tween.Completed:Connect(function()
			stopRotation(spellClone)
			Debris:AddItem(spellClone, 0)
		end)

		activeCriticalTweens[Properties.character] = nil

	elseif Properties.status == 3 then --Impact: raycast connected with something, character or terrain
		local position = Properties.position
		if not position then return end

		local chargeScale = Properties.chargeScale or 1

		local Sound = SoundTemplate:Clone()
		Sound.Volume = .3 * sfxVolumeScale(chargeScale)
		Sound.PlaybackSpeed = sfxPitchScale(chargeScale)
		Sound.SoundId = SFX.StoneBulletBlast
		local soundAnchor = pinpoint:Clone()
		soundAnchor.Anchored = true
		soundAnchor.Transparency = 1
		soundAnchor.Position = position
		soundAnchor.Parent = workspace.FX
		Sound.Parent = soundAnchor
		playSFX(Sound)
		Debris:AddItem(soundAnchor, 3)

		local HitClone = VFX["StoneBullet ScaledHit"]:Clone()
		HitClone.Parent = workspace.FX
		-- StoneBullet ScaledHit may be a Model (PivotTo) or a single BasePart
		-- (.Position) — EarthModule.Damage's Hit asset is assumed to be a
		-- BasePart, but this asset's Explorer icon looked Model-like, so handle
		-- both rather than guessing wrong and erroring on impact. Scaling the
		-- whole model/part by chargeScale (full rate, unlike SFX) makes the
		-- impact burst visually match how big the charged shot got.
		if HitClone:IsA("Model") then
			HitClone:PivotTo(CFrame.new(position))
			HitClone:ScaleTo(chargeScale)
		else
			HitClone.Position = position
			HitClone.Size = HitClone.Size * chargeScale
		end

		-- StoneBullet ScaledHit's actual emitter children, confirmed in Studio:
		-- Dots, Dust, PosExpSmoke, Smoke1, Smoke2 (Dust was missing from the
		-- earlier placeholder list). Searched via GetDescendants (not direct
		-- FindFirstChild) since a Model-shaped asset likely nests its emitters
		-- inside child parts rather than parenting them to the Model root.
		-- Model:ScaleTo above only resizes physical geometry (parts/meshes/
		-- attachments) — it does NOT touch ParticleEmitter.Size, so without
		-- this the particles kept spawning at their originally-authored size
		-- regardless of chargeScale (only the emit COUNT was scaling, not the
		-- actual per-particle size — why the hit didn't visually read as
		-- scaling). Scale each emitter's Size sequence the same way
		-- scaleVFXTree does for the traveling bolt.
		local EMIT_COUNTS = { Dots = 35, Dust = 40, PosExpSmoke = 50, Smoke1 = 50, Smoke2 = 3 }
		for _, descendant in ipairs(HitClone:GetDescendants()) do
			if descendant:IsA("ParticleEmitter") then
				local keypoints = {}
				for i, keypoint in ipairs(descendant.Size.Keypoints) do
					keypoints[i] = NumberSequenceKeypoint.new(keypoint.Time, keypoint.Value * chargeScale, keypoint.Envelope * chargeScale)
				end
				descendant.Size = NumberSequence.new(keypoints)

				local baseCount = EMIT_COUNTS[descendant.Name]
				if baseCount then
					descendant:Emit(math.floor(baseCount * chargeScale))
				end
			end
		end

		Debris:AddItem(HitClone, 3)

		-- Universal terrain crater: only for wall/ground hits, not when the
		-- shot connected with a character (hitCharacter, set by the server at
		-- the raycast site — Stone Bullet.luau's status-3 dispatch) — a
		-- character hit already gets its own Damage/Block/BlockBreaker/Parry
		-- VFX via the ReplicatorClient "Earth"/state dispatch (category is no
		-- longer forced false), so erupting rocks under the player too would
		-- double up. RockCount/EruptionForce/heights all scale with
		-- chargeScale so a bigger charged shot punches a proportionally
		-- bigger crater, same as every other VFX here.
		if not Properties.hitCharacter then
			local Sound2 = SoundTemplate:Clone()
			Sound2.Volume = .3 * sfxVolumeScale(chargeScale)
			Sound2.PlaybackSpeed = sfxPitchScale(chargeScale)
			Sound2.SoundId = SFX.RockImpact
			Sound2.Parent = soundAnchor
			playSFX(Sound2)

			-- Rocks fly away from the caster (continuing the bullet's own travel
			-- direction outward from the impact point) rather than eruptingRocks'
			-- default straight-up launch — LookVector steers the horizontal
			-- spreadDirection/forwardMomentum component, and MaxHeight/
			-- EruptionForce are kept low relative to ForwardForce so the outward
			-- blast reads as the dominant motion instead of a vertical eruption.
			local awayFromCaster = Properties.direction
			if typeof(awayFromCaster) ~= "Vector3" or awayFromCaster.Magnitude < 0.01 then
				awayFromCaster = Vector3.new(0, 0, -1)
			end

			-- MinHeight must stay strictly below MaxHeight for every chargeScale
			-- math.random(minHeight*100, maxHeight*100) throws "interval is
			-- empty" the instant min > max, which a fixed MinHeight = 0.5
			-- alongside a scaled-down MaxHeight (1.5 * chargeScale * .25 = 0.375
			-- at chargeScale 1) could hit — deriving MinHeight as a fraction of
			-- MaxHeight keeps the ordering guaranteed at every scale.
			local craterMaxHeight = 1.5 * chargeScale * .25
			GeneralFunctions.eruptingRocks({
				Position = position,
				LookVector = awayFromCaster,
				XSize = 8 * chargeScale * .5,
				ZSize = 8 * chargeScale * .5,
				RockCount = math.floor(30 * chargeScale * .25),
				MaxHeight = craterMaxHeight,
				MinHeight = craterMaxHeight * 0.3,
				EruptionForce = 4 * chargeScale * .5,
				ForwardForce = 20 * chargeScale * .25,
			})
		end
	end
end

-- Simple alternative: Use a single CFrame multiplication for local rotation
local function startSimpleRotation(object, degreesPerSecond)
	if rotationConnections[object] then
		rotationConnections[object]:Disconnect()
	end

	local degreesPerFrame = degreesPerSecond / 60
	rotationConnections[object] = RunService.Heartbeat:Connect(function()
		if not object or not object.Parent then
			rotationConnections[object]:Disconnect()
			return
		end
		-- Rotate around local Y-axis
		object.CFrame = object.CFrame * CFrame.Angles(0, math.rad(degreesPerFrame), 0)
	end)
end

function EarthModule.CleanupCharacter(character)
	local active = activeTweens[character]
	if active then
		if active.weld then
			stopRotation(active.weld)
			active.weld:Destroy()
		end
		if active.spellClone then
			stopRotation(active.spellClone)
			if active.spellClone.Parent then
				active.spellClone:Destroy()
			end
		end
		activeTweens[character] = nil
	end
end

function EarthModule.EarthLance(Properties)
	if Properties.active == true then
		if Properties.status == 0 then 
			local pinpointClone = pinpoint:Clone()
			pinpointClone.Anchored = true
			pinpointClone.Parent = workspace.FX
			pinpointClone.Transparency = 1
			pinpointClone.Position = Properties.position

			local Sound = SoundTemplate:Clone()
			Sound.Parent = pinpointClone
			Sound.Volume = 2
			Sound.TimePosition = 2
			Sound.SoundId = SFX.EarthLanceEnd
			playSFX(Sound)
			Debris:AddItem(Sound, 1)
			GeneralFunctions.eruptingRocks({
				Position = Properties.position,
				XSize = 8,
				ZSize = 8,
				RockCount = 50,
				MaxHeight = .1,
				MinHeight = 0,
				EruptionForce = .25,
				ForwardForce = 2,
				Character = Properties.character
			})

			return
		end
		local pinpointClone = pinpoint:Clone()
		pinpointClone.Anchored = true
		pinpointClone.Parent = workspace.FX
		pinpointClone.Transparency = 1
		pinpointClone.Position = Properties.position

		GeneralFunctions.CameraShake(Properties.position, 10, 2)

		local Sound = SoundTemplate:Clone()
		Sound.Parent = pinpointClone
		Sound.Volume = 1
		Sound.SoundId = SFX.EarthLanceStart
		playSFX(Sound)

		Debris:AddItem(pinpointClone, 4)

		task.wait(.25)
		GeneralFunctions.eruptingRocks({
			Position = Properties.position,
			XSize = 18,
			ZSize = 18,
			RockCount = 30,
			MaxHeight = 12,
			MinHeight = 5,
			EruptionForce = 20,
			ForwardForce = 5,
			Character = Properties.character
		})
	else
		if Properties.status == 1 then

			GeneralFunctions.eruptingRocks({
				Position = Properties.position,
				XSize = 16,
				ZSize = 16,
				RockCount = 2,
				MaxHeight = .05,
				MinHeight = 0,
				EruptionForce = .125,
				ForwardForce = 0,
				Character = Properties.character
			})
		elseif Properties.status == 2 then
			local pinpointClone = pinpoint:Clone()
			pinpointClone.Anchored = true
			pinpointClone.Parent = workspace.FX
			pinpointClone.Transparency = 1
			pinpointClone.Position = Properties.position

			local Sound = SoundTemplate:Clone()
			Sound.Parent = pinpointClone
			Sound.Volume = .8
			Sound.PlaybackSpeed = .8
			Sound.SoundId = SFX.EarthLanceEnd
			playSFX(Sound)

			Debris:AddItem(pinpointClone, 5)
		else
			local pinpointClone = pinpoint:Clone()
			pinpointClone.Anchored = true
			pinpointClone.Parent = workspace.FX
			pinpointClone.Transparency = 1
			pinpointClone.Position = Properties.position

			local Sound = SoundTemplate:Clone()
			Sound.Parent = pinpointClone
			Sound.Volume = 1
			Sound.SoundId = SFX.EarthLanceEnd
			playSFX(Sound)

			Debris:AddItem(pinpointClone, 5)

			GeneralFunctions.eruptingRocks({
				Position = Properties.position,
				XSize = 8,
				ZSize = 8,
				RockCount = 40,
				MaxHeight = .1,
				MinHeight = 0,
				EruptionForce = .25,
				ForwardForce = 0,
				Character = Properties.character
			})
		end

	end
end

function EarthModule.Damage(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.RockImpact
	playSFX(Sound)

	Debris:AddItem(Sound, 2)

	local HitClone = VFX.Hit:Clone()
	HitClone.Parent = workspace.FX
	HitClone.Position = Properties.target.HumanoidRootPart.Position

	HitClone.Dots:Emit(35)
	HitClone.PosExpSmoke:Emit(50)
	HitClone.Smoke1:Emit(50)
	HitClone.Smoke2:Emit(3)

	Debris:AddItem(HitClone, 3)
end

function EarthModule.Block(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.Block
	Sound.TimePosition = .2
	playSFX(Sound)

	Debris:AddItem(Sound, 1)

	local HitClone = VFX.Hit:Clone()
	HitClone.Parent = workspace.FX
	HitClone.Position = Properties.target.HumanoidRootPart.Position

	HitClone.Dots:Emit(35)
	HitClone.PosExpSmoke:Emit(50)
	HitClone.Smoke1:Emit(50)
	HitClone.Smoke2:Emit(3)

	Debris:AddItem(HitClone, 3)
end

function EarthModule.BlockBreaker(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.BlockBreaker
	playSFX(Sound)

	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	Debris:AddItem(Sound, 5)

	local HitClone = VFX.Hit:Clone()
	HitClone.Parent = workspace.FX
	HitClone.Position = Properties.target.HumanoidRootPart.Position

	HitClone.Dots:Emit(35)
	HitClone.PosExpSmoke:Emit(50)
	HitClone.Smoke1:Emit(50)
	HitClone.Smoke2:Emit(3)

	Debris:AddItem(HitClone, 3)
end


function EarthModule.ForceDazed(Properties)
	--local Sound = SoundTemplate:Clone()
	--Sound.Parent = Properties.target.HumanoidRootPart

	--Sound.SoundId = SFX.BlockBreaker
	--Sound:Play()

	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	Properties.target.UpperTorso.BlockBreakerVFX.Circles:Emit(7)

	--Debris:AddItem(Sound, 5)
end

function EarthModule.Counter(Properties)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(5)
	--Properties.target.HumanoidRootPart.BlockBreakerVFX.Circles:Emit(7)
	Properties.instigator.Head.VFX.Zzz.Enabled = true
	task.wait(3)
	Properties.instigator.Head.VFX.Zzz.Enabled = false
end

-- Earth Fortress (openspec/changes/roxy-earth-fortress,
-- earth-fortress-destruction-feedback). Status-branched like EarthLance
-- above: 1 = raise, 2 = hit, 3 = panel break, 4 = collapse (spec
-- "Client-side rendering only" requirement). Real dome/wall asset swaps
-- (parent task 9.2) and SFX (9.4) are still open -- this is the per-segment
-- HIT INDICATOR (task 9.3): a struck segment flashes, and an accumulated
-- damage tint persists between hits so a structure's condition is readable
-- at a glance (design.md Decisions 5/6).

-- Per-structure client state, keyed by Properties.structureId (design.md
-- Decision 6). Each entry: {tintByIndex = {[panelIndex] = hpFraction}}.
-- Segments are resolved on demand via FortressStructureId/FortressPanelIndex
-- attributes (set server-side at build time) rather than cached Instance
-- references, so a segment's actual Instance identity never has to survive
-- across dispatches -- only its address does.
local fortressState = {}

local FORTRESS_TINT_COLOR = Color3.fromRGB(40, 20, 12) -- scorched-earth dark, mixed in by hpFraction
local FORTRESS_FLASH_COLOR = Color3.fromRGB(255, 214, 140)
local FORTRESS_FLASH_DURATION = 0.18
-- Bucketed rather than a continuous ramp (design.md Open Question 2 --
-- starting position) -- reads as discrete "how close to breaking" states at
-- combat speed rather than a hard-to-parse continuous gradient.
local FORTRESS_TINT_BUCKETS = {1, 0.66, 0.33, 0}

local function bucketedTintAlpha(hpFraction)
	for _, bucket in ipairs(FORTRESS_TINT_BUCKETS) do
		if hpFraction >= bucket then
			return 1 - bucket
		end
	end
	return 1
end

-- Resolves {structureId, panelIndex} to every live part carrying that
-- address. A dome wedge is several stacked ring parts sharing one
-- FortressPanelIndex (StructureManager's multi-part panel, mirrored 1:1 by
-- the attributes Earth Fortress.luau sets at build time); a wall panel is
-- one part.
--
-- Indexed once per structure, not scanned per dispatch. A panel's address is
-- fixed for the structure's whole lifetime (the attributes are written at
-- build time and never rewritten), which is exactly what makes one scan
-- sufficient. The scan itself is the expensive part: one splashing AoE fans
-- out to a status-2 dispatch for the struck panel AND one per splash
-- neighbour, so a per-dispatch walk of workspace.Structures multiplies
-- (dispatches x descendants x clients) -- a standing dome is 80 parts on its
-- own. The index is built lazily on first use, and dropped wholesale on
-- status 4 / rebuilt on status 1, so it can never outlive its structure.
local function buildSegmentIndex(structureId)
	local byIndex = {}
	local structuresFolder = workspace:FindFirstChild("Structures")
	if not structuresFolder then return byIndex end

	for _, descendant in ipairs(structuresFolder:GetDescendants()) do
		if descendant:IsA("BasePart") and descendant:GetAttribute("FortressStructureId") == structureId then
			local panelIndex = descendant:GetAttribute("FortressPanelIndex")
			if panelIndex then
				local bucket = byIndex[panelIndex]
				if not bucket then
					bucket = {}
					byIndex[panelIndex] = bucket
				end
				table.insert(bucket, descendant)
			end
		end
	end

	return byIndex
end

local EMPTY_SEGMENT = table.freeze({})

local function findSegmentParts(entry, structureId, panelIndex)
	if not entry.segmentIndex then
		entry.segmentIndex = buildSegmentIndex(structureId)
	end

	local parts = entry.segmentIndex[panelIndex]
	if not parts then return EMPTY_SEGMENT end

	-- A part can still go away under the index (a wedge mid-sink, a panel torn
	-- down server-side between dispatches), so liveness is checked at use --
	-- the index caches the ADDRESS lookup, not the guarantee that a part is
	-- still parented.
	local live = {}
	for _, part in ipairs(parts) do
		if part.Parent then
			table.insert(live, part)
		end
	end
	return live
end

-- Returns the tinted color it applied, so a caller that needs the same value
-- again (flashSegment's settle target) doesn't re-read the attribute and
-- redo the parse/Lerp that just ran here.
local function applyTint(part, hpFraction)
	if not part:GetAttribute("FortressOriginalColor") then
		-- Stored as a packed number (Attributes don't take Color3 keys cleanly
		-- across every Studio version this project targets) -- read back and
		-- unpacked the one time it's needed, on the first tint this part ever
		-- receives, so repeated hits keep mixing FROM the true original color
		-- rather than from an already-tinted one.
		part:SetAttribute("FortressOriginalColor", part.Color:ToHex())
	end

	local originalHex = part:GetAttribute("FortressOriginalColor")
	local originalColor = Color3.fromHex(originalHex)
	local alpha = bucketedTintAlpha(hpFraction)
	local tinted = originalColor:Lerp(FORTRESS_TINT_COLOR, alpha)
	part.Color = tinted
	return tinted
end

-- Brief additive-read flash layered ON TOP of the persistent tint (design.md
-- Decision 6: "the flash says just hit, the tint says this close to
-- breaking"). Runs as its own tween back to whatever the tint should be
-- AFTER the flash, so a hit on an already-damaged segment flashes bright and
-- then settles back to its correct (not original) tinted color.
local function flashSegment(part, hpFraction)
	-- applyTint both captures FortressOriginalColor (before the flash
	-- overwrites .Color) and hands back the exact color this segment should
	-- settle to -- so the settle target costs nothing extra to know.
	local settleColor = applyTint(part, hpFraction)
	part.Color = FORTRESS_FLASH_COLOR

	local tween = TS:Create(part, TweenInfo.new(FORTRESS_FLASH_DURATION, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {Color = settleColor})
	tween:Play()
end

-- Small non-anchored impact burst at the hit point -- reuses the general
-- Hit VFX template already used elsewhere in this module (Parry, EarthLance)
-- rather than authoring a new asset, since task 9.2's real fortress art is
-- still open and this only needs to read as "something got hit here".
local function playImpactBurst(position)
	local hitClone = VFX.Hit:Clone()
	hitClone.Parent = workspace.FX
	hitClone.Position = position

	hitClone.Dots:Emit(10)
	hitClone.PosExpSmoke:Emit(12)

	Debris:AddItem(hitClone, 2)
end

-- ===== Progressive damage carving: INVESTIGATED, NOT POSSIBLE CLIENT-SIDE =====
--
-- Goal was for segments to erode in real time -- each hit subtracting a small
-- chunk at the impact point, so a wall wears away from whichever side is
-- taking fire instead of only ever popping from whole-segment to gone.
--
-- This cannot be done on the client. Roblox's CSG API is server-only:
-- SubtractAsync/UnionAsync from a LocalScript fail with "CSG API can only be
-- called from the Server", on replicated AND locally-created parts alike
-- (verified live in Play). So the project's usual "VFX render client-side"
-- rule cannot be satisfied for true geometry negation -- there is no
-- client-side path to it at all.
--
-- Measured cost of doing it server-side instead (live, in Play): 6.6 ms for a
-- panel's first carve and 16.5 ms for the second on the resulting union, and
-- climbing as carves accumulate. 16.5 ms is a full frame at 60 fps, and a
-- splashing AoE can strike many panels of a 30-panel wall at once -- so
-- server-side CSG per hit is a real hitch, not a theoretical one.
--
-- What ships instead: the tint + flash below (applyTint/flashSegment), which
-- is what actually communicates segment damage today.
--
-- If real granular breakage is wanted later, the two viable routes are:
--   1. Pre-authored damage stages -- intact/cracked/ruined variants per
--      segment, swapped at HP thresholds. Zero runtime CSG, art-directed,
--      replicates cleanly; costs an art pass. Fits alongside task 9.2's art.
--   2. Build-time chunk overlays -- small parts layered on each segment at
--      build time and deleted individually as damage lands. No CSG anywhere,
--      works client-side, reads as pieces breaking off at the impact point;
--      the holes are additive geometry rather than true negation.

local function getOrCreateFortressEntry(structureId)
	local entry = fortressState[structureId]
	if not entry then
		entry = {tintByIndex = {}, segmentIndex = nil}
		fortressState[structureId] = entry
	end
	return entry
end

function EarthModule.EarthFortress(Properties)
	local structureId = Properties.structureId
	if not structureId then return end

	if Properties.status == 1 then
		-- Raise: structure is materializing at Properties.position. Self-heals
		-- stale state (design.md Decision 6 risk mitigation) -- a fresh
		-- structureId always starts with a clean entry, so a missed status 4
		-- from a prior structure can never bleed into this one.
		-- segmentIndex left nil: the structure's parts may not have replicated
		-- to this client yet at raise time, so the index is built lazily on the
		-- first hit instead of here.
		fortressState[structureId] = {tintByIndex = {}, segmentIndex = nil}

	elseif Properties.status == 2 then
		-- Hit: a panel took damage. Flash + persist tint on every live part at
		-- this {structureId, panelIndex} address.
		local entry = getOrCreateFortressEntry(structureId)
		entry.tintByIndex[Properties.panelIndex] = Properties.hpFraction

		for _, part in ipairs(findSegmentParts(entry, structureId, Properties.panelIndex)) do
			flashSegment(part, Properties.hpFraction)
		end

		if Properties.position then
			playImpactBurst(Properties.position)
		end

	elseif Properties.status == 3 then
		-- Panel break: a panel was destroyed. Distinct from a mere hit (spec
		-- "Segment destruction and structure collapse are visually distinct") --
		-- the segment's own Destroying-Instance signal or its parent going away
		-- reads as "gone" on its own once the server actually removes the part
		-- (StructureManager.destroyPanel / the dome's sink animation), so this
		-- only needs to clear this segment's tracked state -- a fresh panel
		-- built later in the SAME slot must never inherit a dead segment's tint.
		local entry = fortressState[structureId]
		if entry then
			entry.tintByIndex[Properties.panelIndex] = nil
			-- The index's entry for this panel is now dead geometry. Dropping
			-- just this key keeps the rest of the structure's index intact --
			-- findSegmentParts also filters unparented parts at use, so a
			-- destroyed panel resolves to nothing either way.
			if entry.segmentIndex then
				entry.segmentIndex[Properties.panelIndex] = nil
			end
		end

	elseif Properties.status == 4 then
		-- Collapse: the structure ended (decay, damage, or recast -- all three
		-- route through the same server-side hook, so this single branch
		-- covers every end condition per spec "Recast collapse reads as a
		-- collapse"). Clears all of this structure's client-side state; the
		-- parts themselves are already being torn down server-side.
		fortressState[structureId] = nil
	end
end

function EarthModule.Parry(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Parent = Properties.target.HumanoidRootPart

	Sound.SoundId = SFX.EarthParry
	Sound.TimePosition = .1
	playSFX(Sound)

	Debris:AddItem(Sound, 2)

	Properties.target.UpperTorso.ParryVFX.Parry:Emit(15)
	Properties.target.UpperTorso.ParryVFX.PointLight.Enabled = true

	task.spawn(function()
		task.wait(.1)
		Properties.target.UpperTorso.ParryVFX.PointLight.Enabled = false
	end)

	local HitClone = VFX.Hit:Clone()
	HitClone.Parent = workspace.FX
	HitClone.Position = Properties.target.HumanoidRootPart.Position

	HitClone.Dots:Emit(35)
	HitClone.PosExpSmoke:Emit(50)
	HitClone.Smoke1:Emit(50)
	HitClone.Smoke2:Emit(3)

	Debris:AddItem(HitClone, 3)
end

return EarthModule