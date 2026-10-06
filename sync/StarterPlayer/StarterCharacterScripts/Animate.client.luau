local RunService = game:GetService("RunService")
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")
local TS = game:GetService("TweenService")
local CAS = game:GetService("ContextActionService")
local CollectionService = game:GetService("CollectionService")

local FootSteps = require(RS.Modules.Index.Footsteps)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local ItemIndex = require(RS.Modules.Index.Items)

local CarryEvent = RS.Events.Carry
local GripEvent = RS.Events.Grip
local Emotes = RS.Animations.Emotes
local ToolHandlerServer : RemoteFunction = RS.Events.ToolHandlerServer
local ReplicatorClient : RemoteEvent = RS.Events.ReplicatorClient
local CombatClient : RemoteEvent = RS.Events.CombatClient

-- Same lazy same-client BindableEvent pattern GeneralTool.local.luau uses for
-- MagicProjectileLaunched: executeFeint() there fires this to tell Dash() here
-- "cancel now," without either LocalScript reaching into the other's closure.

local DashCancelBindable : BindableEvent = RS.Events:FindFirstChild("DashCancelBindable")
if not DashCancelBindable then
	DashCancelBindable = Instance.new("BindableEvent")
	DashCancelBindable.Name = "DashCancelBindable"
	DashCancelBindable.Parent = RS.Events
end
local FinishedLoading : RemoteEvent = RS.Events.FinishedLoading
local PlayerRespawnEvent : RemoteEvent = RS.Events.PlayerRespawn
local CharacterHandlerEvent : RemoteEvent = RS.Events.CharacterHandler
local CharacterHandlerBindable : BindableEvent = RS.Events.CharacterHandlerBindable
local UserSettingsBindable : BindableEvent = RS.Events.UserSettingsBindable

local camera = game.Workspace.Camera
local player = game.Players.LocalPlayer
local character = script.Parent
local humanoid : Humanoid = character:WaitForChild("Humanoid")
local humanoidRootPart = character:WaitForChild("HumanoidRootPart")
local upperTorso = character:WaitForChild("UpperTorso")
local Animator = humanoid:WaitForChild("Animator")
local AliveData = character:WaitForChild("AliveData")

-- movement-authority: two replicated values mediating this client's dash
-- against the server-authoritative MovementAuthority arbiter (Combat/
-- MovementAuthority.luau). Both are authored in the Studio AliveData template
-- alongside Dash/Stun/Cutscene, so BOTH exist on the server and replicate down
-- to every client. They are deliberately NOT created here: an instance created
-- by a LocalScript exists only on that client and never replicates upward, so
-- a client-created DashPhysicsActive left the server's watcher yielding forever
-- on WaitForChild, and a client-created MovementOwner shadowed the server's own
-- copy — the dash then never claimed authority and never saw itself preempted.
-- WaitForChild (not FindFirstChild) because this script can run before
-- AliveData's children have finished replicating on a fresh spawn; falling back
-- to creating them locally is what reintroduces that exact bug.
--
-- DashPhysicsActive: true exactly while this dash's BodyVelocity/BodyGyro
-- exist. AliveData.Dash itself stays true for a post-dash cooldown AFTER those
-- objects are destroyed, so it can't be used as a release signal without
-- reintroducing the stale-claim window this change exists to close. A
-- server-side watcher (PlayerJoin/init.legacy.luau) claims MovementAuthority on
-- Dash's rising edge and releases it on this value's falling edge.
--
-- MovementOwner (server-written): written by MovementAuthority.Claim/Release
-- whenever a server-side source (a technique, a fling) takes or gives up
-- authority. Watched below so this dash can detect it's been preempted by
-- something it didn't cause itself.
local dashPhysicsActiveValue = AliveData:WaitForChild("DashPhysicsActive")
local movementOwnerValue = AliveData:WaitForChild("MovementOwner")

-- Source tag the server watcher claims under for this dash (PlayerJoin/
-- init.legacy.luau writes this same literal to MovementAuthority.Claim).
-- MovementOwner reflects EVERY claimant, including this dash's own claim, so
-- "preempted" specifically means "owned by someone other than my own dash."
local DASH_MOVEMENT_SOURCE = "Dash"

local function isDashPreempted()
	local owner = movementOwnerValue.Value
	return owner ~= "" and owner ~= DASH_MOVEMENT_SOURCE
end

local EmoteWheelGUI = player.PlayerGui:WaitForChild("EmoteWheel")
local EmoteInventoryGUI = player.PlayerGui:WaitForChild("EmoteInventory")
local AbilitiesUI = player.PlayerGui:WaitForChild("AbilitiesUI")
local MobileUI = player.PlayerGui:WaitForChild("MobileControlsUI")
local CustomizeButton = EmoteWheelGUI:WaitForChild("ImageLabel"):WaitForChild("Customize")

local ScriptFinishedLoading = false

local isMobile = UIS.TouchEnabled and not UIS.MouseEnabled

--Basic Particles/assets
local Dust : ParticleEmitter = character.UpperTorso.Bottom.Dust
local FootPrints = RS.Assets.Footprints

local AnimSystem = {
	States = {
		-- Movement states
		idle = false,
		walking = false,
		running = false,
		crouching = false,
		jumping = false,
		falling = false,
		wasFalling = false,
		fallSFXActive = false, -- tracks whether the wind/falling SFX is currently on, independent of isHighAboveGround()'s own stuck-detection state
		seated = false,
		-- Special states
		Sliding = false,
		Climb = false,
		Carried = false,
		Carrying = false,
		Ragdoll = false,
		--Dash = false,
		canDash = true,
		dashCancelRequested = false,
		canDashCancel = true, -- separate cooldown from canDash: you can re-dash immediately after a cancel, but can't cancel *again* for a while
		dashHitLockout = false, -- can't dash-hit again until the *next* fresh Dash(); Jump/plain Dash are unaffected
		airJumpAvailable = false, -- earned by a dash-hit landed while airborne; consumed by the Space handler, cleared on landing if unused
		aerialDashHitBonusUsed = false, -- caps the dash-hit airborne bonus (air-jump + immediate re-dash) to once per continuous airtime, cleared on landing (Direct Request — prevents chaining it via repeated airborne dash-hits)
		wallJumpCount = 0, -- consecutive wall jumps since the last ground touch; capped at WALL_JUMP_MAX_CHAIN, reset to 0 on landing
		gripping = false,
		shiftLock = false,
		stunnedNum = 1,
		EmoteIndex = 0,
		HealthCheck = false,
		ForceSpeed = false,
		ForceDashSpeed = false,

		-- vVv These get set by the combat system and other scripts, etc. vVv --

		-- Combat states.
		Block = false,
		Parry = false,
		Parried = false,
		ParriedFlag = false,
		Stunned = false,
		StunnedFlag = false,
		Dazed = false,
		Combat = false,
		ForceAction = true,
		SkillActive = false,
		M1ing = false,

		-- System states
		Cutscene = false,
		equipped = false,

		-- vVv What I'm sending out to other scripts
	},
	InputStates = {
		w = false,
		a = false,
		s = false,
		d = false,
		shift = false,
		ctrl = false,
		space = false,
		w2xTap = false,
		autoRun = false,
	},
	Timing = {
		--dashDuration = .5,
		dashDuration = .4,
		dashCD = 2,
		-- Dash-Cancel: a hard clock from dash start, independent of dashDuration
		-- (see openspec/changes/movement-overhaul/design.md Decision 2), and how
		-- long the resulting i-frame window (against M1/Critical only) lasts.
		-- dashCancelIFrame is a placeholder — tune by feel once this is in Studio.
		dashCancelWindow = .15,
		dashCancelIFrame = .2,
		-- How long Y stays held at zero after an airborne dash-hit's own swing
		-- already ends, so gravity doesn't resume before the player has had a
		-- real chance to use the bonus air-jump (Direct Request). Raised from
		-- .15 to .4 after feedback that the original window fell too much
		-- before there was time to actually react and press jump.
		dashHitAirborneHold = .3,
		-- Separate from the above: how long Y stays held at zero after canceling
		-- in the air specifically (Direct Request — raised since this needed
		-- more room than the shared value it started at). Split into its own
		-- constant so tuning Dash-Cancel's hold doesn't also change Dash-Hit's.
		dashCancelAirborneHold = .5,
		jumpCD = .75,
		w2xTap = 0,
	},
	Fov = {
		fovChanging = false,
		defaultFOV = 70
	},
	Misc = {
		dashSpeed = 150,
		dashSpeedHealthLow = 120,
		lastFootStepSound = nil,
		lastFallingSpeed = 0,
		lastFallSFXUpdate = 0, -- os.clock() throttle for the wind/falling SFX volume updates
		EmoteWheelGUIActive = false,
	},

	Ready = false, -- input is ignored until Initialize() finishes loading animations
	Animations = {},
	defaultAnimations = {
		pullout = "rbxassetid://136680881505843",
		idle = "rbxassetid://16728068404",
		walk = "rbxassetid://16728077926",
		walkS = "rbxassetid://77992074606742",
		run = "rbxassetid://16759568078",
		crouch = "rbxassetid://106281865499341",
		crouchW = "rbxassetid://18114715689",
		jump = "rbxassetid://124844043247306",
		fall = "rbxassetid://96231074923888", 
		sit = "rbxassetid://2506281703",
		dashW = "rbxassetid://140238075772318",
		dashA = "rbxassetid://123579975328490",
		dashD = "rbxassetid://18114685011",
		dashS = "rbxassetid://18114678113",
		dazed = "rbxassetid://13683531201",
		dashM1W = "rbxassetid://86537302598416",
		dashM1A = "rbxassetid://73629961888154",
		dashM1D = "rbxassetid://80573433946979",
		dashMagicM1W = "rbxassetid://86537302598416",
		dashMagicM1A = "rbxassetid://79644166393250",
		dashMagicM1D = "rbxassetid://76358996235578",
		dashHandCastMagicM1A = "rbxassetid://128733715580091",
		dashHandCastMagicM1D = "rbxassetid://85641596530620",
		airDashLeft = "rbxassetid://113041993455824",
		airDashRight = "rbxassetid://89634958793456",
		dashCancel = "rbxassetid://100808009886918",
		-- Ledge mantle (movement-overhaul task 6.8). Placeholder id: currently
		-- points at the existing jump animation so the mantle reads as *something*
		-- in playtesting rather than sliding up the ledge in T-pose. Swap for a
		-- dedicated mantle asset when one exists — climbLedge() plays whatever
		-- this resolves to and no-ops safely if the track fails to load.
		ledgeClimb = "rbxassetid://124844043247306",

		parried = "rbxassetid://15303976252",
		block = "rbxassetid://15303985966",
		hit1 = "rbxassetid://114629139490271",
		hit2 = "rbxassetid://115820319491897",
		hit3 = "rbxassetid://129456243118453",
		hitKnockback = "rbxassetid://103109235472635"

	},
	emoteAnimations = {},
	emoteAnimationData = {--EmoteTypes: Static (Non-Moving), Moving
		[1] = {Name = "", Id = "", Looping = false, Moving = false, Multi = 0, VFX = false, Prop = false},
		[2] = {Name = "", Id = "", Looping = false, Moving = false, Multi = 0, VFX = false, Prop = false},
		[3] = {Name = "", Id = "", Looping = false, Moving = false, Multi = 0, VFX = false, Prop = false},
		[4] = {Name = "", Id = "", Looping = false, Moving = false, Multi = 0, VFX = false, Prop = false},
		[5] = {Name = "", Id = "", Looping = false, Moving = false, Multi = 0, VFX = false, Prop = false},
	},

	forceSpeed = 0,
	forceDashSpeed = 0,
	walkSpeed = 10,
	runSpeed = 25,
	carryRunSpeed = 18,
	crouchSpeed = 6,
	blockSpeed = 2,
	healthCheckSpeedWalk = 10,
	healthCheckSpeedRun = 18,
	emoteSpeed = 6,
}

function LoadAnimation(name, animationId)
	-- Fallback to the default animation if the ID is blank or missing
	if not animationId or animationId == "" then 
		animationId = AnimSystem.defaultAnimations[name]
	end

	-- If it's STILL blank (meaning no default exists), then exit
	if not animationId or animationId == "" then return end

	if AnimSystem.Animations[name] then
		local oldTrack = AnimSystem.Animations[name]
		if oldTrack.IsPlaying then
			oldTrack:Stop()
		end
		oldTrack:Destroy() 
		AnimSystem.Animations[name] = nil
	end

	local animation = Instance.new("Animation")
	animation.Name = name
	animation.AnimationId = animationId

	local track = Animator:LoadAnimation(animation)
	AnimSystem.Animations[name] = track

	-- Connect footstep markers if applicable
	if name == "walk" or name == "run" or name == "walkS" then
		track:GetMarkerReachedSignal("FootStep"):Connect(function(marker)
			OnFootStep(marker)
		end)
	end
end

--[[
function LoadAnimation(name, animationId)
	if not animationId then return end
	--if not animationId or animationId == "" then return end

	if AnimSystem.Animations[name] then
		local oldTrack = AnimSystem.Animations[name]
		if oldTrack.IsPlaying then
			oldTrack:Stop()
		end
		oldTrack:Destroy() -- this is key!
		AnimSystem.Animations[name] = nil
	end
	
	if animationId == "" then return end

	local animation = Instance.new("Animation")
	animation.Name = name
	animation.AnimationId = animationId
	
	local track
	--print("Load Animation Function Name: ", name)
	--if name == "itempullout" then --For the objects
	--	local ItemModel = ToolHandlerServer:InvokeServer("GetWeaponModel", 1)
	--	print("Item Model (Animate Script): ", ItemModel)
	--	if ItemModel then
	--		track = ItemModel:FindFirstChildWhichIsA("AnimationController"):LoadAnimation(animation)
	--	end
	--else
		track = Animator:LoadAnimation(animation)
	--end
	AnimSystem.Animations[name] = track
	
	--if name == "itempullout" then print("AnimSystemAnimations: ", AnimSystem.Animations) end
	
	-- Connect footstep markers if applicable
	if name == "walk" or name == "run" or name == "walkS" then
		track:GetMarkerReachedSignal("FootStep"):Connect(function(marker)
			OnFootStep(marker)
		end)
	end
end
]]

function PlayFootstepSound(foot, material)
	if not foot or AnimSystem.States.Cutscene or AnimSystem.States.Block then return end --AnimSystem.States.ForceAction
	local sounds = FootSteps.sounds[material]
	if not sounds then print("No Sounds for: ", material) return end
	local random = Random.new()
	local soundId = sounds[random:NextInteger(1, #sounds)]
	if soundId and soundId ~= AnimSystem.Misc.lastFootStepSound then 
		AnimSystem.Misc.lastFootStepSound = soundId
		local sfx = Instance.new("Sound")
		sfx.SoundId = soundId
		sfx.RollOffMaxDistance = 100
		sfx.RollOffMinDistance = 10
		sfx.Volume = FootSteps.volume[material] or 0.5
		sfx.Parent = foot
		sfx:Play()
		task.spawn(function()
			sfx.Ended:Wait()
			sfx:Destroy()
		end)
	else
		PlayFootstepSound(foot, material)
	end
end

-- Light landing (a plain jump / short drop, not a scaled fall — Movements.landing
-- handles the loud, VFX-heavy version above fallSpeed 60). Reuses the walk/run
-- footstep sound for the current floor material, but pitched down, reverb-tailed
-- and slightly boosted so it reads as a soft, muffled *thud* of both feet
-- hitting the ground rather than a normal stride. Volume/pitch scale a little
-- with impact speed so a hop off a crate and a two-storey drop don't sound
-- identical, while both stay well under the scaled-fall landing.
local LAND_STEP_MIN_SPEED = 12   -- below this the drop is trivial; skip the sound entirely
local LAND_STEP_MAX_SPEED = 60   -- at/above this the scaled-fall landing takes over instead
local LAND_STEP_VOLUME_MIN = 0.6 -- x material footstep volume, at MIN_SPEED
local LAND_STEP_VOLUME_MAX = 1.4 -- x material footstep volume, near MAX_SPEED (a bit louder than a stride)
local LAND_STEP_PITCH_MIN = 0.9 -- soft tap
local LAND_STEP_PITCH_MAX = 0.8  -- heavier, more "muffled" on a harder landing

function PlayLandStepSound(fallSpeed)
	if AnimSystem.States.Cutscene or AnimSystem.States.Block then return end
	fallSpeed = math.abs(fallSpeed or 0)
	if fallSpeed < LAND_STEP_MIN_SPEED then return end

	local material = FootSteps.materialMap[humanoid.FloorMaterial]
	local sounds = material and FootSteps.sounds[material]
	if not sounds then return end

	-- 0 at MIN_SPEED, 1 approaching MAX_SPEED
	local t = math.clamp((fallSpeed - LAND_STEP_MIN_SPEED) / (LAND_STEP_MAX_SPEED - LAND_STEP_MIN_SPEED), 0, 1)
	local baseVol = FootSteps.volume[material] or 0.5

	local foot = character:FindFirstChild("LeftFoot") or character:FindFirstChild("RightFoot") or humanoidRootPart
	local sfx = Instance.new("Sound")
	sfx.SoundId = sounds[Random.new():NextInteger(1, #sounds)]
	sfx.RollOffMaxDistance = 100
	sfx.RollOffMinDistance = 10
	sfx.Volume = baseVol * (LAND_STEP_VOLUME_MIN + (LAND_STEP_VOLUME_MAX - LAND_STEP_VOLUME_MIN) * t)
	sfx.PlaybackSpeed = LAND_STEP_PITCH_MIN + (LAND_STEP_PITCH_MAX - LAND_STEP_PITCH_MIN) * t

	-- Reverb tail is what makes it read as "muffled / echoey" rather than a
	-- crisp footstep — a short room so the thud blooms and decays instead of
	-- clicking. Kept subtle: -12..-6 dB wet is roughly half the echo of a
	-- full mostly-wet room.
	local reverb = Instance.new("ReverbSoundEffect")
	reverb.DecayTime = 0.35 + 0.5 * t
	reverb.Density = 1
	reverb.Diffusion = 1
	reverb.DryLevel = 0
	reverb.WetLevel = -18.5 + 6 * t -- more echo on a harder landing, but half the previous level
	reverb.Parent = sfx

	sfx.Parent = foot
	sfx:Play()
	task.spawn(function()
		sfx.Ended:Wait()
		sfx:Destroy()
	end)
end

function OnFootStep(side)
	--if AnimSystem.States.dashing then return end --AnimSystem.States.ForceAction
	local foot = character:FindFirstChild(side)
	local floorMaterial = humanoid.FloorMaterial
	local material = FootSteps.materialMap[floorMaterial]
	PlayFootstepSound(foot, material)

	if material then
		local footprint = FootPrints:FindFirstChild(material)
		if footprint then
			footprint = footprint:Clone()
			--footprint:PivotTo(foot.CFrame * CFrame.new(0, -footprint.PrimaryPart.Size.Y, 0))
			footprint:PivotTo(foot.CFrame * CFrame.new(0, -footprint.PrimaryPart.Size.Y, 0))
			footprint.Parent = workspace.FX
			game.Debris:AddItem(footprint, FootSteps.decay[material] or 3)
		end
	end
end

local function validate()
	return AnimSystem.States.Ragdoll or AnimSystem.States.ForceAction
end

--========== vv Emotes vv ==========--

function LoadEmoteAnimation(buttonIndex : number)
	if AnimSystem.emoteAnimations[buttonIndex] then
		local oldTrack = AnimSystem.emoteAnimations[buttonIndex]
		if oldTrack.IsPlaying then
			oldTrack:Stop()
		end
		oldTrack:Destroy() -- this is key!
		AnimSystem.emoteAnimations[buttonIndex] = nil
	end

	local animation = Instance.new("Animation")
	animation.Name = buttonIndex
	animation.AnimationId = AnimSystem.emoteAnimationData[buttonIndex].Id

	local track = Animator:LoadAnimation(animation)
	AnimSystem.emoteAnimations[buttonIndex] = track

	--For the Viewport Dummys
	local animation2 : Animation = Instance.new("Animation")
	animation2.AnimationId = AnimSystem.emoteAnimationData[buttonIndex].Id

	local dummy = EmoteWheelGUI.ImageLabel:FindFirstChild(buttonIndex).ViewportFrame.WorldModel.Character

	local track2 = dummy.Humanoid.Animator:LoadAnimation(animation2)
	track2.Looped = true
	for _, anim in pairs(dummy.Humanoid.Animator:GetPlayingAnimationTracks()) do
		anim:Stop()
	end
	task.wait(1)
	track2:Play()
end

function EmoteWheelButtonActivated(button : TextButton)
	local buttonNumber = tonumber(button.Name)
	if not buttonNumber then return end

	-- Get the emote data from your AnimSystem table
	local emoteData = AnimSystem.emoteAnimationData[buttonNumber]
	if not emoteData or emoteData.Id == "" then return end

	-- Stop current emote if playing
	if AnimSystem.States.EmoteIndex ~= 0 then
		AnimSystem.emoteAnimations[AnimSystem.States.EmoteIndex]:Stop()
		if AnimSystem.emoteAnimationData[AnimSystem.States.EmoteIndex].Prop then
			-- Clean up prop if exists
		end
	end

	-- Play new emote
	AnimSystem.States.EmoteIndex = buttonNumber
	local emoteTrack = AnimSystem.emoteAnimations[buttonNumber]
	if emoteTrack then
		emoteTrack:Play()
	end
	if not emoteData.Looping then
		task.spawn(function()
			while emoteTrack.IsPlaying do
				if humanoid.MoveDirection.Magnitude > 0 and not emoteData.Moving then
					emoteTrack:Stop()
					break
				end
				task.wait()
			end
			AnimSystem.States.EmoteIndex = 0
		end)
	end
	-- Handle static emotes (cancel on movement)
	--[[
	if not emoteData.Moving then
		local movementConnection
		movementConnection = humanoid:GetPropertyChangedSignal("MoveDirection"):Connect(function()
			if humanoid.MoveDirection.Magnitude > 0 then
				if AnimSystem.States.EmoteIndex == buttonNumber then
					emoteTrack:Stop()
					AnimSystem.States.EmoteIndex = 0
				end
				movementConnection:Disconnect()
			end
		end)
	end
	]]

end

local function setUpEmoteButton(buttonIndex : number)
	local button = EmoteWheelGUI.ImageLabel:FindFirstChild(tostring(buttonIndex))
	if not button then return end

	-- Store original position
	if not button:GetAttribute("OriginalPosition") then
		button:SetAttribute("OriginalPosition", button.Position)
	end

	local viewport = button:FindFirstChild("ViewportFrame")
	local textLabel = button:FindFirstChild("TextLabel")
	local emoteData = AnimSystem.emoteAnimationData[buttonIndex]

	-- Set button state
	button.Visible = emoteData and emoteData.Id ~= ""
	button.Active = emoteData and emoteData.Id ~= ""
	textLabel.Text = emoteData and emoteData.Name or "Empty Slot"

	-- Hover effect with proper position management
	local hoverTween
	button.MouseEnter:Connect(function()
		if hoverTween then hoverTween:Cancel() end

		local originalPos = button:GetAttribute("OriginalPosition")
		hoverTween = TS:Create(button, TweenInfo.new(0.2), {
			Position = UDim2.new(
				originalPos.X.Scale, 
				originalPos.X.Offset,
				originalPos.Y.Scale - 0.05, 
				originalPos.Y.Offset
			)
		})
		hoverTween:Play()
	end)

	button.MouseLeave:Connect(function()
		if hoverTween then hoverTween:Cancel() end

		local originalPos = button:GetAttribute("OriginalPosition")
		hoverTween = TS:Create(button, TweenInfo.new(0.2), {
			Position = originalPos
		})
		hoverTween:Play()
	end)
end

function EmoteWheelGUIHandler(value : BoolValue)
	if validate() then return end
	local imageLabel = EmoteWheelGUI.ImageLabel

	-- Set anchor point to center for stable scaling
	imageLabel.AnchorPoint = Vector2.new(0, 0)

	if value then
		-- Initial state (centered and tiny)
		imageLabel.Size = UDim2.new(0.01, 0, 0.01, 0)
		imageLabel.Position = UDim2.new(0.5, 0, 0.5, 0)
		imageLabel.Visible = true
		EmoteWheelGUI.Enabled = true

		-- Create and play tweens together
		local tweenIn = TS:Create(
			imageLabel,
			TweenInfo.new(0.35, Enum.EasingStyle.Back, Enum.EasingDirection.Out, 0, false, 0),
			{
				Size = UDim2.new(0.4, 0, 0.6, 0),
				Position = UDim2.new(0.3, 0, 0.2, 0)
			}
		)
		tweenIn:Play()
	else
		-- Create reverse tween
		local tweenOut = TS:Create(
			imageLabel,
			TweenInfo.new(0.25, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 0),
			{
				Size = UDim2.new(0.01, 0, 0.01, 0),
				Position = UDim2.new(0.5, 0, 0.5, 0)
			}
		)

		-- Only disable after completion
		local connection
		connection = tweenOut.Completed:Connect(function()
			EmoteWheelGUI.Enabled = false
			EmoteInventoryGUI.Enabled = false

			CustomizeButton.TextLabel.Text = "Customize"
			imageLabel.Visible = false
			connection:Disconnect()
		end)
		tweenOut:Play()
	end
end

CharacterHandlerBindable.Event:Connect(function(data, data2)
	if not AnimSystem.Ready then return end
	if data == "EmoteWheelGUIHandler" then
		EmoteWheelGUIHandler(data2)
	end
end)

--========== ^^ Emotes ^^ ==========--

function FOVChanger(endFOV)
	-- SetAnimations() calls this unconditionally every frame while walking/
	-- running (not just on the walk/run/idle transition), so without this
	-- check every single frame spent moving allocated a brand-new zero-
	-- duration Tween + Completed connection for no visual change at all —
	-- by far the biggest per-frame garbage source in this script.
	if camera.FieldOfView == endFOV then return false end
	if AnimSystem.Fov.fovChanging or AnimSystem.States.SkillActive then return false end
	AnimSystem.Fov.fovChanging = true

	-- Matches the original manual step loop's rate (1.5 FOV per 0.015s) so the
	-- ramp takes the same time regardless of how far FieldOfView has to move.
	local duration = math.abs(endFOV - camera.FieldOfView) / 1.5 * 0.015
	local tween = TS:Create(camera, TweenInfo.new(duration, Enum.EasingStyle.Linear), {FieldOfView = endFOV})
	tween.Completed:Connect(function()
		AnimSystem.Fov.fovChanging = false
	end)
	tween:Play()
end

local function EmoteStringValueSetUp(object, value : string)
	local index = tonumber(object.Name)
	local emoteAnimation : Animation = Emotes:FindFirstChild(value)
	if not index or not emoteAnimation then return end
	local emoteData = {}
	for _, child in ipairs(emoteAnimation:GetChildren()) do
		emoteData[child.Name] = child
	end
	local trackData = AnimSystem.emoteAnimationData[index]

	trackData.Name = value
	trackData.Id = emoteAnimation.AnimationId
	trackData.Looping = emoteData.Looping
	trackData.Moving = emoteData.Moving
	trackData.VFX = emoteData.VFX
	trackData.Prop = emoteData.Prop
	--LoadAnimation
	LoadEmoteAnimation(index)
	setUpEmoteButton(tonumber(object.Name))
end

--Looks changes happening to any boolean object in AliveData or animation objects under this script
function SetupStateObjectListeners() 
	for _, child in ipairs(AliveData:GetChildren()) do
		if child:IsA("BoolValue") then
			child.Changed:Connect(function(value)
				AnimSystem.States[child.Name] = value
			end)
		elseif child.Name == "Speed" then
			child.Changed:Connect(function(value)
				updateSpeed(value)
			end)
		elseif child.Name == "DashSpeed" then
			child.Changed:Connect(function(value)
				updateForceDashSpeed(value)
			end)
		end
	end

	for _, child in ipairs(script:GetChildren()) do
		if child:IsA("Animation") then
			child.Changed:Connect(function(value)
				if child.Name == "Dazed" or child.Name == "Ragdoll" or child.Name == "M1" or child.Name == "Parried" or child.Name == "Stun" or child.Name == "Combo" or child.Name == "HealthCheck"  then return end
				--Include changes, this will be when a player equips a item or something.    
				--LoadAnimation(child.Name:lower(), script[child.Name].AnimationId)
				local Name : string = child.Name
				LoadAnimation(Name:lower(), script[child.Name].AnimationId)
			end)
		elseif child:IsA("StringValue") then --SetupEmoteObjectListeners
			child.Changed:Connect(function(value : string)
				--Setting up emoteAnimationData
				print(child.Name, " Has changed value: ", value)
				EmoteStringValueSetUp(child, value)
			end)
			-- Initial pass: the server sets spawn loadout values before these
			-- .Changed listeners connect, so load anything already present
			if child.Value ~= "" then
				EmoteStringValueSetUp(child, child.Value)
			end
		end
	end
	AliveData:FindFirstChild("Cutscene").Changed:Connect(updateCutscene)
	local forceActionValue = AliveData:FindFirstChild("ForceAction")
	forceActionValue.Changed:Connect(updateForceAction)
	-- Same class of race as the EmoteStringValueSetUp initial pass above: the
	-- respawn pipeline (CharacterManager.luau / GripCarryRagdollManager) can
	-- set AliveData.ForceAction back to false before this script's .Changed
	-- listener finishes connecting, since ForceAction starts true (line 82)
	-- and UpdateMovementStates() bails out entirely while it's true. Missing
	-- that one Changed event left AnimSystem.States.ForceAction permanently
	-- stuck true, and with it walking/running animations, until a second
	-- reset happened to re-trigger the race in the caller's favor. Sync from
	-- the current value once, after connecting, so a value already set
	-- before this ran is not lost.
	updateForceAction(forceActionValue.Value)
	AliveData:FindFirstChild("Equip").Changed:Connect(updateEquip)
	AliveData:FindFirstChild("Dazed").Changed:Connect(updateDazed)
	AliveData:FindFirstChild("Ragdoll").Changed:Connect(updateRagdoll)
	AliveData:FindFirstChild("Block").Changed:Connect(updateBlock)
	AliveData:FindFirstChild("M1").Changed:Connect(updateM1)
	--AliveData:FindFirstChild("Parry").Changed:Connect(updateParry)
	AliveData:FindFirstChild("Parried").Changed:Connect(updateParried)
	AliveData:FindFirstChild("Stun").Changed:Connect(updateStun)
	AliveData:FindFirstChild("Combo").Changed:Connect(updateCombo)

	-- Failsafe for the "Respawn" reload below: CharacterManager.Respawn's
	-- ReloadAnimationTracks() call (see the CharacterHandlerEvent listener
	-- near the bottom of this file) depends on that one RemoteEvent firing
	-- and being received. AliveData.Dying is set true right as death starts
	-- and back to false right as an in-place respawn completes (Ragdoll.Death/
	-- Ragdoll.Respawn in GripCarryRagdollManager) — watching it directly gives
	-- a second, independent trigger for the exact same reload, so a missed/
	-- dropped RemoteEvent doesn't leave animations dead until next respawn.
	local dyingValue = AliveData:FindFirstChild("Dying")
	if dyingValue then
		dyingValue.Changed:Connect(function(isDying)
			if not isDying then
				ReloadAnimationTracks()
			end
		end)
	end
	--humanoid.Seated:Connect(updateSeated)
end

function updateCutscene(value)
	if value then
		character.Humanoid.AutoRotate = false
	else
		character.Humanoid.AutoRotate = true
	end
end

function updateForceAction(value)
	AnimSystem.States.ForceAction = value
end

function updateSpeed(value)
	AnimSystem.forceSpeed = value
end

function updateForceDashSpeed(value)
	AnimSystem.forceDashSpeed = value
end

function updateForceSpeed(value)
	AnimSystem.States.ForceSpeed = value
end

--function updateSeated(value)
--	AnimSystem.States.seated = value
--end

function updateEquip(value)
	if value then
		AnimSystem.Animations.pullout:Play()
		--print("AnimSystemAnimations (pullout): ", AnimSystem.Animations)
		--if AnimSystem.Animations.itempullout ~= nil then
		--	print("PLAYING ITEMPULLOUT")
		--	AnimSystem.Animations.itempullout:Play()
		--end
	end
end

function updateDazed(value)
	if value then
		if not AnimSystem.Animations.dazed.IsPlaying then
			for _, anim in pairs(AnimSystem.Animations) do
				anim:Stop()
			end
			AnimSystem.Animations.dazed:Play()
		end
		humanoid.AutoRotate = false
	else
		AnimSystem.Animations.dazed:Stop()
		humanoid.AutoRotate = true
	end
end

function updateRagdoll(value)
	if value then
		print("RAGDOLL ANIMATE PHYSICS STATE: ", value)
		humanoid:ChangeState(Enum.HumanoidStateType.Physics)
	else
		print("RAGDOLL ANIMATE GETTINGUP STATE: ", value)
		humanoid:ChangeState(Enum.HumanoidStateType.GettingUp)
	end
end

function updateBlock(value)
	if value then
		AnimSystem.States.Block = true
		-- Safety check before playing
		if AnimSystem.Animations.block then
			AnimSystem.Animations.block:Play()
		end
	else
		-- Safety check before stopping
		if AnimSystem.Animations.block then
			AnimSystem.Animations.block:Stop()
		end
		AnimSystem.States.Block = false
	end
end

--[[
function updateBlock(value)
	if value then
		AnimSystem.States.Block = true
		AnimSystem.Animations.block:Play()
	else
		AnimSystem.Animations.block:Stop()
		AnimSystem.States.Block = false
	end
end
]]

function updateM1(value)
	if value then
		AnimSystem.States.Combat = true
	else
		AnimSystem.States.Combat = false
	end
end

function updateParried(value)
	if value then
		AnimSystem.States.Parried = true
	else
		AnimSystem.States.Parried = false
		AnimSystem.States.ParriedFlag = false
	end
end

function updateStun(value)
	if value then
		AnimSystem.States.Stunned = true
		--AnimSystem.States.ForceSpeed = true
		--AnimSystem.States.ForceDashSpeed = true
	else
		AnimSystem.States.Stunned, AnimSystem.States.StunnedFlag = false, false
		--AnimSystem.States.ForceSpeed = false
		--AnimSystem.States.ForceDashSpeed = false
	end
end

local hitAnimFallbackNames = {"hit1", "hit2", "hit3"}

function updateCombo(value)
	-- CombatManager defers its reset-to-0 (task.spawn + task.wait) so the 5
	-- actually replicates as its own event before being reset — but the 0
	-- still arrives as a separate Changed event afterward, and would
	-- otherwise stomp the knockback anim with a random stagger anim right
	-- after it. 0 is never a "real" hit count, so ignore it here.
	if value == 0 then return end

	if value == 5 and AnimSystem.Animations.hitKnockback then
		AnimSystem.Animations.hitKnockback:Play()
		return
	end

	-- Failsafe: a hit landing should always produce some reaction, even if
	-- the specific rolled stagger animation somehow isn't loaded yet (e.g. a
	-- respawn mid-ReloadAnimationTracks race). Try a couple of alternates
	-- before giving up, and fall back to hitKnockback (already confirmed
	-- loaded above, if value == 5) or simply skip rather than index a nil
	-- track and hard-error the whole listener.
	AnimSystem.States.stunnedNum = math.random(1, 3)
	local hitAnim = "hit"..AnimSystem.States.stunnedNum
	local track = AnimSystem.Animations[hitAnim]

	if not track then
		for _, fallbackName in ipairs(hitAnimFallbackNames) do
			track = AnimSystem.Animations[fallbackName]
			if track then break end
		end
	end

	if track then
		track:Play()
	else
		warn("[Animate] updateCombo: no hit-reaction animation track loaded (value=", value, ") — hit landed with no visible reaction")
	end
end

--========== ^ State Changes ^ ==========--

-- Just a request flag; Dash()'s own loop decides eligibility (window elapsed,
-- not already dash-hit) and clears the flag either way. A stale request left
-- over from a rejected/no-op Dash() call is cleared at the top of the next one.
DashCancelBindable.Event:Connect(function()
	AnimSystem.States.dashCancelRequested = true
end)

function Dash() --CHANGE FOV HERE TOO
	-- Not initialized yet (fresh respawn): the dash tracks don't exist, and erroring
	-- mid-function after creating the BodyVelocity/BodyGyro soft-locks the character
	if not AnimSystem.Animations.dashW then return end
	-- AnimSystem.States.Climb is in this guard for the same reason `dashing` is:
	-- a mantle owns the HumanoidRootPart's CFrame outright for its duration. A
	-- dash starting mid-climb would run both motions against the same root part,
	-- and — worse — both drive dashPhysicsActiveValue, so whichever finished
	-- first would clear the other's MovementAuthority claim and leave a live
	-- mover with no authority. Mutually exclusive at both entry points (the Space
	-- handler already refuses to start a mantle while dashing).
	--
	-- Currently inert: the mantle is disabled (see MANTLE DISABLED below), so
	-- nothing ever sets Climb true. Left in place deliberately — it is correct
	-- and free while Climb stays false, and it's the half of the mutual
	-- exclusion that lives outside the ledge code, so removing it is how the
	-- dash/mantle conflict quietly comes back if the mantle is re-enabled.
	if AnimSystem.States.Stunned or AnimSystem.States.dashing or AnimSystem.States.Climb or AnimSystem.Timing.lastDash or AnimSystem.States.Block or AnimSystem.States.Dazed or AnimSystem.States.Cutscene or AliveData.HitCombo.Value >= 4 or validate() or not AnimSystem.States.canDash then return end

	-- Clear any stale request from a Dash() call that returned early above (e.g.
	-- a cancel fired but got dropped because a dash hadn't actually started yet)
	AnimSystem.States.dashCancelRequested = false
	-- One-shot, cleared only by a fresh Dash() call (design.md Decision 4) — not
	-- by time or by Jump, so a dash-hit's lockout only ever blocks another
	-- dash-hit, never a plain Dash or Jump in between.
	AnimSystem.States.dashHitLockout = false

	task.spawn(function() ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "dash", Action = "Dash"}, nil, nil, 100); FOVChanger(90) end)

	AnimSystem.States.dashing = true
	AliveData.Dash.Value = true
	AliveData.DashHitWindow.Value = true
	AnimSystem.States.canDash = false
	-- movement-authority: rising edge the server watcher claims on, aligned
	-- with physics creation immediately below (design.md Decision 4).
	dashPhysicsActiveValue.Value = true
	local bodyVelocity = Instance.new("BodyVelocity")
	bodyVelocity.MaxForce = Vector3.new(2500000, 0, 2500000)
	bodyVelocity.Parent = humanoidRootPart

	-- Add BodyGyro for rotation
	local bodyGyro = Instance.new("BodyGyro")
	bodyGyro.MaxTorque = Vector3.new(0, 0, 0) -- Start with no rotation
	bodyGyro.P = 10000
	bodyGyro.D = 500
	bodyGyro.Parent = humanoidRootPart

	local startTime = tick()
	local elapsed = 0
	local dashDirection
	local initialCFrame = humanoidRootPart.CFrame

	local direction

	-- direction is a single "w"/"a"/"d"/"s" string used everywhere below instead
	-- of the old "direction or AnimSystem.InputStates.X" pattern — that pattern
	-- was broken (direction being ANY truthy value always short-circuited to the
	-- first branch, "w"), which is why mobile could only ever forward-dash no
	-- matter which way the joystick was pointing.
	if isMobile then
		-- Humanoid.MoveDirection is a world-space vector Roblox already computes
		-- identically for keyboard, thumbstick, and gamepad — comparing it to the
		-- camera's axes gives the same "held key relative to camera" semantics
		-- AnimSystem.InputStates.w/a/d captures for desktop, with no new touch UI
		local moveDir = humanoid.MoveDirection
		if moveDir.Magnitude > 0.1 then
			local camCFrame = camera.CFrame
			local forwardDot = moveDir:Dot(camCFrame.LookVector)
			local rightDot = moveDir:Dot(camCFrame.RightVector)
			if math.abs(forwardDot) >= math.abs(rightDot) then
				direction = forwardDot >= 0 and "w" or "s"
			else
				direction = rightDot >= 0 and "d" or "a"
			end
		else
			direction = "w" -- not holding the joystick: default to forward dash
		end
	else
		if AnimSystem.InputStates.w then
			direction = "w"
		elseif AnimSystem.InputStates.a then
			direction = "a"
		elseif AnimSystem.InputStates.d then
			direction = "d"
		else
			direction = "s"
		end
	end

	local InitalDashAnim : AnimationTrack = nil
	local isAirborneDash = humanoid.FloorMaterial == Enum.Material.Air

	-- A dash-cancel grants an immediate re-dash (canDash is set true right in the
	-- cancel branch), so the cancel animation can still be playing when this new
	-- dash starts — stop it here so it doesn't blend against the dash track that
	-- is about to play.
	local dashCancelAnim = AnimSystem.Animations.dashCancel
	if dashCancelAnim and dashCancelAnim.IsPlaying then
		dashCancelAnim:Stop()
	end

	-- Determine initial dash direction
	if direction == "w" then
		dashDirection = humanoidRootPart.CFrame.LookVector
		AnimSystem.Animations.dashW:Play()
		InitalDashAnim = AnimSystem.Animations.dashW
	elseif direction == "a" then
		dashDirection = -humanoidRootPart.CFrame.RightVector
		-- Side dash while airborne plays a dedicated air-dash animation
		-- instead of the grounded dashA, falling back to dashA if the
		-- air-dash track isn't loaded for some reason.
		local anim = (isAirborneDash and AnimSystem.Animations.airDashLeft) or AnimSystem.Animations.dashA
		anim:Play()
		InitalDashAnim = anim
	elseif direction == "d" then
		dashDirection = humanoidRootPart.CFrame.RightVector
		local anim = (isAirborneDash and AnimSystem.Animations.airDashRight) or AnimSystem.Animations.dashD
		anim:Play()
		InitalDashAnim = anim
	else
		dashDirection = -humanoidRootPart.CFrame.LookVector
		AnimSystem.Animations.dashS:Play()
		InitalDashAnim = AnimSystem.Animations.dashS
	end

	local dashAnim : AnimationTrack = nil

	-- Curve settings
	local totalCurveAngle = math.rad(160) -- 30 degrees in radians
	local shouldCurve = false -- Only curve for A/D dash attacks
	local curveDirection = 1 -- 1 for right, -1 for left

	--Dust:Emit(10)
	--task.spawn(function() ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "dash"}, nil, nil, 100); FOVChanger(90) end)
	local dashHit = false
	local dashHitWasAirborne = false

	local model
	local magicTool = false
	while elapsed < AnimSystem.Timing.dashDuration do
		-- movement-authority: a server-side source (technique/fling) claimed a
		-- higher-or-equal priority mid-dash. Tear down immediately rather than
		-- racing it for the rest of the dash's duration (spec: "Dash exits
		-- early when preempted").
		if isDashPreempted() then
			dashPhysicsActiveValue.Value = false
			bodyVelocity:Destroy()
			bodyGyro:Destroy()
			task.spawn(function() FOVChanger(70) end)
			AnimSystem.States.dashing = false
			AliveData.Dash.Value = false
			AliveData.DashHitWindow.Value = false
			AnimSystem.States.canDash = true
			return
		end

		elapsed = tick() - startTime
		local t = elapsed / AnimSystem.Timing.dashDuration

		-- Calculate speed with deceleration
		local speed
		if AnimSystem.States.ForceDashSpeed then
			speed = AnimSystem.forceDashSpeed * (1 - t) * (1 - t) + 5
		elseif AnimSystem.States.HealthCheck or AnimSystem.States.ForceSpeed then
			speed = AnimSystem.Misc.dashSpeedHealthLow * (1 - t) * (1 - t) + 5
		else
			speed = AnimSystem.Misc.dashSpeed * (1 - t) * (1 - t) + 5
		end

		-- Apply rotation to create curve (only for A/D dash attacks)
		if shouldCurve then
			-- Enable rotation
			bodyGyro.MaxTorque = Vector3.new(50000000000, 50000000000, 50000000000)

			-- Calculate current rotation angle
			local currentAngle = totalCurveAngle * t * curveDirection
			local rotationCFrame = CFrame.Angles(0, currentAngle, 0)

			-- Update character orientation
			bodyGyro.CFrame = initialCFrame * rotationCFrame

			-- Update velocity direction to match rotation
			local curvedDirection = (initialCFrame * rotationCFrame).LookVector
			if direction == "a" then
				curvedDirection = -(initialCFrame * rotationCFrame).RightVector
			elseif direction == "d" then
				curvedDirection = (initialCFrame * rotationCFrame).RightVector
			end

			bodyVelocity.Velocity = curvedDirection * speed * 1.75
		else
			bodyVelocity.Velocity = dashDirection * speed
		end

		-- Dash attack logic
		if not dashHit and elapsed < .25 and AliveData.M1.Value and not AnimSystem.States.dashHitLockout then
			dashHit = true
			AliveData.DashHitWindow.Value = false
			AnimSystem.States.dashHitLockout = true

			-- On confirm: an immediate snap-stop (matches the one-shot hard-zero
			-- Dash-Cancel uses), then Y is held at zero every tick for the rest of
			-- the swing below — a single zero here isn't enough on its own, since
			-- gravity re-accumulates into AssemblyLinearVelocity.Y the very next
			-- physics step and the fall resumes almost immediately (this is what
			-- felt broken). Beat Down/Backstep Stab get their "doesn't fall"
			-- feel from Anchoring the whole root for their hit sequence, but a
			-- full anchor here would also stop this dash-attack's own forward
			-- slide/curve (bodyVelocity still needs to drive X/Z) — so this holds
			-- only Y, continuously, leaving X/Z untouched.
			-- If this connected while airborne, remember it for the post-loop
			-- bonus grant below (mid-air jump + immediate re-dash).
			dashHitWasAirborne = humanoid.FloorMaterial == Enum.Material.Air
			humanoidRootPart.AssemblyLinearVelocity = Vector3.zero

			task.spawn(function()
				model = ToolHandlerServer:InvokeServer("GetWeaponModel", 1)
				if ItemIndex.Index[model.Name].Type == "MeleeWeapon" then
					if direction == "w" then
						dashAnim = AnimSystem.Animations.dashM1W
						dashAnim:Play()
						AnimSystem.Animations.dashW:Stop()
					elseif direction == "a" then
						dashAnim = AnimSystem.Animations.dashM1A
						dashAnim:Play()
						-- InitalDashAnim, not the hardcoded dashA: an airborne side
						-- dash played airDashLeft instead, and hardcoding dashA here
						-- would leave that track running underneath dashM1A.
						InitalDashAnim:Stop()
						shouldCurve = true -- Enable curve for A dash attack
						curveDirection = -1 -- Curve left
					elseif direction == "d" then
						dashAnim = AnimSystem.Animations.dashM1D
						dashAnim:Play()
						InitalDashAnim:Stop()
						ToolHandlerServer:InvokeServer("SwitchWeapons", "LeftHand")
						shouldCurve = true -- Enable curve for D dash attack
						curveDirection = 1 -- Curve right
					else
						dashAnim = AnimSystem.Animations.dashM1W
						dashAnim:Play()
						AnimSystem.Animations.dashS:Stop()
					end
				elseif ItemIndex.Index[model.Name].Type == "MagicWeapon" then
					--if ItemIndex.Index[model.Name].Type
					if direction == "w" then
						dashAnim = AnimSystem.Animations.dashMagicM1W
						dashAnim:Play()
						AnimSystem.Animations.dashW:Stop()
					elseif direction == "a" then
						if model.Name == "Hand Cast" then
							dashAnim = AnimSystem.Animations.dashHandCastMagicM1A
						else
							dashAnim = AnimSystem.Animations.dashMagicM1A
						end
						dashAnim:Play()
						InitalDashAnim:Stop()
						--shouldCurve = true -- Enable curve for A dash attack
						curveDirection = -1 -- Curve left
						--task.wait(.25)
					elseif direction == "d" then
						if model.Name == "Hand Cast" then
							dashAnim = AnimSystem.Animations.dashHandCastMagicM1D
						else
							dashAnim = AnimSystem.Animations.dashMagicM1D
						end
						dashAnim:Play()
						InitalDashAnim:Stop()
						ToolHandlerServer:InvokeServer("SwitchWeapons", "LeftHand")
						magicTool = true
						--shouldCurve = true -- Enable curve for D dash attack
						curveDirection = 1 -- Curve right
						--task.wait(.25)
					else
						dashAnim = AnimSystem.Animations.dashM1W
						dashAnim:Play()
						AnimSystem.Animations.dashS:Stop()
					end
				elseif ItemIndex.Index[model.Name].Type == "ArcheryWeapon" then

				end

				if elapsed <= .1 then
					dashAnim.TimePosition = 0
				else
					dashAnim.TimePosition = elapsed - .1
				end
			end)
		end

		--Turn off DashHitWindow
		if elapsed > .25 then
			AliveData.DashHitWindow.Value = false
		end

		-- Holds Y at zero every tick for the rest of the dash-attack, once a
		-- dash-hit has confirmed — the actual fix for "doesn't fall," since the
		-- one-shot zero above only lasts a single tick on its own. X/Z are left
		-- alone (still bodyVelocity-driven) so the forward slide/curve is unaffected.
		if dashHit then
			local vel = humanoidRootPart.AssemblyLinearVelocity
			humanoidRootPart.AssemblyLinearVelocity = Vector3.new(vel.X, 0, vel.Z)
		end

		-- Dash-Cancel: only within the first dashCancelWindow, only if this dash
		-- hasn't already committed to a dash-hit (mutually exclusive per
		-- openspec/changes/movement-overhaul/design.md Decision 3 — if both
		-- landed on the same tick, dashHit above already won), and only if a
		-- prior cancel's own cooldown (canDashCancel, separate from canDash —
		-- you can re-dash immediately, just not cancel again right away) has
		-- cleared.
		if not dashHit and elapsed < AnimSystem.Timing.dashCancelWindow and AnimSystem.States.dashCancelRequested and AnimSystem.States.canDashCancel then
			AnimSystem.States.dashCancelRequested = false

			-- movement-authority: falling edge — physics objects are being
			-- destroyed right here, so the server watcher's claim on this dash
			-- must release now, not when AliveData.Dash eventually flips false.
			dashPhysicsActiveValue.Value = false
			bodyVelocity:Destroy()
			bodyGyro:Destroy()
			humanoidRootPart.AssemblyLinearVelocity = Vector3.zero
			InitalDashAnim:Stop()

			-- Cancel animation replaces the dash track that was just stopped.
			-- Guarded because LoadAnimation silently no-ops on a bad/unpublished
			-- ID, and an unguarded :Play() on a nil track would error inside the
			-- dash loop — the cancel's movement/i-frame behavior must not depend
			-- on the animation having loaded.
			if dashCancelAnim then
				dashCancelAnim:Play()
			end

			-- Airborne hold gets started further down, AFTER AnimSystem.States.dashing
			-- is reset to false — see the note there for why (Fixed: this used to
			-- be started here, but task.spawn runs its body immediately, so the
			-- loop's own "not AnimSystem.States.dashing" check saw dashing still
			-- true on its very first pass and exited instantly, never holding
			-- anything — the exact same ordering bug the dash-hit bonus grant had).
			local wasAirborneAtCancel = humanoid.FloorMaterial == Enum.Material.Air

			AliveData.DashCancelIFrame.Value = true
			task.delay(AnimSystem.Timing.dashCancelIFrame, function()
				AliveData.DashCancelIFrame.Value = false
			end)

			-- Dash-Cancel's own cooldown (Direct Request): double a regular dash's
			-- cooldown, so Dash → Cancel → Dash → Cancel spam can't repeat the
			-- 2.5x chained-dash burst back-to-back. Re-dashing itself (canDash)
			-- is untouched and stays immediate.
			AnimSystem.States.canDashCancel = false
			task.delay(AnimSystem.Timing.dashCD * 2, function()
				AnimSystem.States.canDashCancel = true
			end)

			-- Same VFX as Feint (Combat/CombatHandler/init.legacy.luau clones and
			-- tweens the same FeintHighlight for both actions) — reusing that
			-- dispatch, not a new Movements-module VFX function, since the asset
			-- lives in ServerScriptService where a client script can't reach it.
			task.spawn(function() CombatClient:FireServer("Dash Cancel") end)

			task.spawn(function() FOVChanger(70) end)

			AnimSystem.States.dashing = false
			AliveData.Dash.Value = false
			AliveData.DashHitWindow.Value = false
			AnimSystem.States.canDash = true -- immediate re-dash, per the proposal's chaining rule

			-- Direct Request: canceling in the air also stops y-momentum, same as
			-- Dash-Hit — the one-shot zero earlier only lasts a single tick on its
			-- own (gravity re-accumulates the next physics step regardless), so a
			-- cancel performed mid-air needs the same continuous hold Dash-Hit
			-- uses, not just the instant snap-stop. Doesn't grant a bonus air-jump
			-- (that stays dash-hit-exclusive) — this is purely "don't immediately
			-- fall," giving room to act on the immediate re-dash just above. Must
			-- start after AnimSystem.States.dashing is already false (see the note
			-- above) so its own "not dashing" check doesn't fail immediately.
			-- Stops early once grounded or once a fresh Dash() starts.
			if wasAirborneAtCancel then
				task.spawn(function()
					local holdStart = tick()
					while tick() - holdStart < AnimSystem.Timing.dashCancelAirborneHold
						and humanoid.FloorMaterial == Enum.Material.Air
						and not AnimSystem.States.dashing
						-- movement-authority: stop the moment something else (a
						-- technique, a fling) claims this character — this loop
						-- outliving the dash it belongs to is exactly the class of
						-- bug this change exists to close (design.md, "loop
						-- outlives its owner").
						and not isDashPreempted() do
						local v = humanoidRootPart.AssemblyLinearVelocity
						humanoidRootPart.AssemblyLinearVelocity = Vector3.new(v.X, 0, v.Z)
						task.wait()
					end
				end)
			end

			return
		end

		task.wait()
	end

	task.spawn(function() FOVChanger(70) end)

	-- Clean up
	-- movement-authority: falling edge for the normal (non-cancel) end of a
	-- dash — same reasoning as the dash-cancel branch above.
	dashPhysicsActiveValue.Value = false
	bodyVelocity:Destroy()
	bodyGyro:Destroy()

	-- Landed a dash-hit while airborne: bonus mid-air jump (consumed by the
	-- Space handler above) and immediate re-dash, bypassing the dashCD/4 +
	-- dashCD wait below (and, importantly, the recovery wait below too) —
	-- an aerial-combo reward, distinct from Dash-Cancel's own immediate-
	-- re-dash rule but the same underlying idea.
	--
	-- Fixed: this whole block used to run AFTER the task.wait(dashCD/6)
	-- recovery pause a few lines down, which meant gravity acted completely
	-- unopposed for that ~0.33s before the bonus was even granted — often
	-- enough to already be falling hard, or even to have landed and had the
	-- per-frame grounded check revoke airJumpAvailable again before the
	-- player ever got a chance to press Space ("not able to jump right after
	-- the dash-hit"). Moved here, before that wait, so the hold loop and the
	-- dashing/canDash flips all happen the instant the swing itself ends,
	-- with no gap.
	-- Direct Request: capped to once per continuous airtime — a second
	-- airborne dash-hit in the same jump (having already spent this jump's
	-- one bonus) gets no air-jump and no bonus re-dash, just the normal
	-- dashCD/6 recovery below, same as any other dash-hit. Without this,
	-- repeated airborne dash-hits could chain the bonus indefinitely (the
	-- "aerial stalling" risk flagged in design.md). aerialDashHitBonusUsed
	-- only clears on landing, so it's genuinely once per jump, not once per
	-- dash within it.
	if dashHitWasAirborne and not AnimSystem.States.aerialDashHitBonusUsed then
		AnimSystem.States.aerialDashHitBonusUsed = true
		AnimSystem.States.dashing = false
		AliveData.Dash.Value = false
		AliveData.DashHitWindow.Value = false
		AnimSystem.States.airJumpAvailable = true
		AnimSystem.States.canDash = true

		-- Keep holding Y at zero a bit longer than the swing itself, so gravity
		-- doesn't resume before the player has actually had a chance to use the
		-- bonus jump (Direct Request). Stops early the moment the jump is
		-- consumed (airJumpAvailable flips false) so it doesn't stomp the
		-- jump's own upward velocity back to zero, and also stops if a fresh
		-- Dash() has already started.
		task.spawn(function()
			local holdStart = tick()
			while tick() - holdStart < AnimSystem.Timing.dashHitAirborneHold
				and AnimSystem.States.airJumpAvailable
				and not AnimSystem.States.dashing
				-- movement-authority: same reasoning as the dash-cancel hold loop
				-- above — stop if preempted rather than outliving this dash.
				and not isDashPreempted() do
				local vel = humanoidRootPart.AssemblyLinearVelocity
				humanoidRootPart.AssemblyLinearVelocity = Vector3.new(vel.X, 0, vel.Z)
				task.wait()
			end
		end)
	else
		task.wait(AnimSystem.Timing.dashCD/6)
		AnimSystem.States.dashing = false
		AliveData.Dash.Value = false
		AliveData.DashHitWindow.Value = false
	end

	if dashAnim == AnimSystem.Animations.dashM1D or dashAnim == AnimSystem.Animations.dashHandCastMagicM1D or dashAnim == AnimSystem.Animations.dashMagicM1D then
		print("Timing Animate")
		if ItemIndex.Index[model.Name].Type == "MagicWeapon" or magicTool then
			print("TIMING MAGIC ANIMATE")
			task.spawn(function()
				task.wait(.4) --Noah this is the timing for how much extra time Quagmire has to switch the hand weapon
				print("Timing Animate Switched")
				ToolHandlerServer:InvokeServer("SwitchWeapons", "RightHand")
			end)
		else
			print("Timing Animate Sword")
			ToolHandlerServer:InvokeServer("SwitchWeapons", "RightHand") 
		end
		--ToolHandlerServer:InvokeServer("SwitchWeapons", "RightHand")
	end
	magicTool = false
	if dashHit then
		task.wait(AnimSystem.Timing.dashCD / 4)
	end
	task.wait(AnimSystem.Timing.dashCD)
	AnimSystem.States.canDash = true
end

function SetSpeed()
	if AnimSystem.States.Cutscene or AnimSystem.States.Dazed or AnimSystem.States.Carried or AnimSystem.States.Parried or AnimSystem.States.Ragdoll then --or AnimSystem.States.Stunned
		humanoid.WalkSpeed = 0
		humanoid.JumpPower = 0
	elseif AnimSystem.States.Stunned then
		--AnimSystem.forceSpeed = 6
		--AnimSystem.forceDashSpeed = 50
		humanoid.WalkSpeed = 6
		--humanoid.WalkSpeed = AnimSystem.forceSpeed
	elseif AnimSystem.States.Block or AnimSystem.States.Combat then
		humanoid.WalkSpeed = AnimSystem.blockSpeed
		--elseif AnimSystem.States.ForceSpeed then
		--	humanoid.WalkSpeed = AnimSystem.forceSpeed
	elseif AnimSystem.States.crouching then
		humanoid.WalkSpeed = AnimSystem.crouchSpeed
		humanoid.JumpPower = 25
	elseif AnimSystem.States.running then
		if AnimSystem.States.ForceSpeed then
			humanoid.WalkSpeed = AnimSystem.forceSpeed
			--elseif AnimSystem.States.Stunned then
			--	humanoid.WalkSpeed = 6
		elseif AnimSystem.States.Carrying then
			humanoid.WalkSpeed = AnimSystem.carryRunSpeed
		elseif AnimSystem.States.HealthCheck then
			humanoid.WalkSpeed = AnimSystem.healthCheckSpeedRun
		else
			humanoid.WalkSpeed = AnimSystem.runSpeed
		end
		humanoid.JumpPower = 55
	elseif AnimSystem.States.EmoteIndex ~= 0 then
		humanoid.WalkSpeed = AnimSystem.emoteSpeed
	else
		if AnimSystem.States.ForceSpeed then
			humanoid.WalkSpeed = AnimSystem.forceSpeed
		elseif AnimSystem.States.HealthCheck then
			humanoid.WalkSpeed = AnimSystem.healthCheckSpeedWalk
		else
			humanoid.WalkSpeed = AnimSystem.walkSpeed
		end
		humanoid.JumpPower = 50
	end

	-- Private-server free-tier speed multiplier (private-servers change):
	-- server sets this Humanoid attribute (ServerSettings.ApplyToPlayer), and
	-- since this function is the ONLY place this script writes WalkSpeed, one
	-- multiply here covers every branch above without touching each of them.
	-- A stopped character (WalkSpeed 0 during Cutscene/Ragdoll/etc.) stays 0
	-- either way, so no special-casing needed for that branch.
	local speedMultiplier = humanoid:GetAttribute("SpeedMultiplier")
	if speedMultiplier and speedMultiplier ~= 1 then
		humanoid.WalkSpeed *= speedMultiplier
	end
end

local FALL_EFFECT_HEIGHT = 10 -- studs of clearance below the feet before fall effects kick in
local HRP_TO_FEET = 3.5 -- HumanoidRootPart sits roughly this far above the ground on R15

local fallRayParams = RaycastParams.new()
fallRayParams.FilterType = Enum.RaycastFilterType.Exclude
fallRayParams.FilterDescendantsInstances = {character, workspace.FX, workspace.Entities}

--[[
	Ledge climb + ledge-jump boost (movement-overhaul tasks 6.2-6.11).

	Two DIFFERENT and independent measurements both get called "a ledge" in
	conversation, so the constants are deliberately named apart (design.md
	Decision 13):

	  MANTLE     — how high a surface sits ABOVE THE FEET (LEDGE_MIN/MAX_HEIGHT,
	               ~2-7 studs). "Can I pull myself up onto this?"
	  LEDGE-JUMP — how deep the drop falls BELOW THE EDGE (LEDGE_JUMP_MIN/MAX_DROP,
	               10-25 studs). "How far down does this go?"

	The same geometry can satisfy both — a 3-stud lip at the edge of a 30-stud
	cliff is mantleable AND grants a near-maximum ledge jump. Applying the jump's
	threshold to the mantle would disqualify every climbable ledge, which is why
	these are separate constants and not a shared one.

	All values are placeholders pending the playtest passes (tasks 6.9/6.11).
]]
local LEDGE_MIN_HEIGHT = 2 -- below this, Humanoid's own auto-step already handles it (keeps stair risers out)
local LEDGE_MAX_HEIGHT = 7 -- above this it's a wall, not a ledge
local LEDGE_CLEARANCE = 5 -- standing headroom required above the landing point
local LEDGE_FORWARD_CHECK = 2.5 -- how far ahead to probe for the ledge face
local LEDGE_PROBE_SPREAD = 1.2 -- shoulder-width offset for the side probes; one center ray misses narrow ledges and slightly-off-center approaches
local LEDGE_LANDING_RADIUS = 1.5 -- the landing spot must have this much clear space around it, so we don't mantle into a spot the body doesn't fit
-- Landing surfaces steeper than this are ramps, not ledges. Kept well BELOW
-- Roblox's own walkable-slope limit (~89°) and below typical ramp pitches: a
-- 4-in-6 WedgePart reads as 26.6°, and walking up it is the correct behavior,
-- so the cutoff has to sit under that or wedges get mantled instead of walked.
local LEDGE_MAX_SLOPE = math.rad(20)
local LEDGE_CLIMB_DURATION = .35 -- how long the mantle interpolation takes

local LEDGE_JUMP_MIN_DROP = 10 -- drops shallower than this grant nothing (curbs/stair lips)
local LEDGE_JUMP_MAX_DROP = 25 -- at or beyond this the boost is capped
-- Height and distance scale SEPARATELY (Direct Request: "make it go farther than
-- high", and cap at 1.75x rather than 2x). They shared one multiplier initially,
-- which made a deep drop launch the player mostly upward — a vertical pop rather
-- than the running leap the boost is meant to read as. Keeping the vertical cap
-- low and the forward cap high puts the extra energy into distance: at a maximum
-- drop the jump is only slightly taller than normal but carries much farther.
-- The 1.75 cap applies to the FORWARD component, which is the one that defines
-- how far a max-depth leap actually goes.
local LEDGE_JUMP_MAX_FORWARD_MULTIPLIER = 1.75 -- distance cap at LEDGE_JUMP_MAX_DROP
local LEDGE_JUMP_MAX_HEIGHT_MULTIPLIER = 1.15 -- height cap — deliberately far lower, so the arc goes out, not up
local LEDGE_JUMP_FORWARD_BASE = 20 -- base forward kick, scaled by the forward multiplier
local LEDGE_JUMP_FORWARD_DOT = .7 -- MoveDirection·LookVector must exceed this — forward only, no strafe/backpedal
-- How many frames to keep re-asserting the boost after the press. This script
-- doesn't perform the jump itself (the InputStates.space reader is commented
-- out; the default control module handles Space), so Humanoid's own JumpPower
-- impulse lands on its own schedule. Re-asserting removes the ordering race —
-- a single write could be, and was, silently overwritten by that impulse.
local LEDGE_JUMP_APPLY_FRAMES = 4

-- Same exclude list as fallRayParams (can't self-hit, ignores NPCs/VFX), but a
-- separate object so retuning ledge detection never touches fall detection.
local ledgeRayParams = RaycastParams.new()
ledgeRayParams.FilterType = Enum.RaycastFilterType.Exclude
ledgeRayParams.FilterDescendantsInstances = {character, workspace.FX, workspace.Entities}
-- Ignore non-collidable geometry at the CAST level, not just when classifying
-- what we hit. isClimbableSurface() checks CanCollide too, but that only stops
-- us mantling ONTO decoration — it can't stop decoration from *blocking* a
-- perfectly good ledge, because the ray still stops on it. In practice that was
-- the bug that actually bit: a non-collidable curtain beside a ledge failed the
-- body-fit test, and a decorative slab above one shadowed the landing surface,
-- so real ledges became unclimbable near set dressing you can walk through.
-- With this set, every cast below sees only geometry that physically exists.
ledgeRayParams.RespectCanCollide = true

--[[
	Wall jump (openspec/changes/wall-jump). Mario 64-style: airborne, hold
	input into a wall, press Jump to bounce away from it along the wall's
	outward normal. Chainable (including the same wall re-jumped in a row),
	capped at WALL_JUMP_MAX_CHAIN consecutive jumps before a ground touch
	resets the counter (see the grounded branch of the per-frame state loop
	below, where airJumpAvailable is already forfeited on landing the same
	way).

	All tuning constants below are playtest placeholders, same as the
	LEDGE_JUMP_* block above.
]]
local WALL_JUMP_FORWARD_CHECK = 2.5 -- how far ahead to probe for a wall face
local WALL_MIN_NORMAL_ANGLE = math.rad(75) -- hit normal must be within 15 degrees of vertical to count as a wall — the inverse of LEDGE_MAX_SLOPE's walkable-surface check
local WALL_JUMP_INPUT_DOT = .5 -- -MoveDirection . wallNormal must exceed this: must be holding INTO the wall, not sliding along it
local WALL_JUMP_OUTWARD_SPEED = 45 -- horizontal kick away from the wall, along its normal
local WALL_JUMP_UPWARD_SPEED = 50 -- vertical kick, roughly a normal jump's height
local WALL_JUMP_MAX_CHAIN = 3 -- consecutive wall jumps allowed before a ground touch is required

-- Separate RaycastParams from ledgeRayParams (same exclude list and
-- RespectCanCollide behavior) so retuning wall detection never touches ledge
-- detection, matching the existing fallRayParams/ledgeRayParams separation.
local wallRayParams = RaycastParams.new()
wallRayParams.FilterType = Enum.RaycastFilterType.Exclude
wallRayParams.FilterDescendantsInstances = {character, workspace.FX, workspace.Entities}
wallRayParams.RespectCanCollide = true

--[[
	Finds a wall directly ahead in the held movement direction.

	Casts along Humanoid.MoveDirection (the world-space direction already held
	via keyboard/thumbstick/gamepad), falling back to the camera-relative
	translation Dash() uses for mobile input if MoveDirection is ~zero — a
	player can hold a direction while airborne with no MoveDirection yet
	registered on some input methods, and the fallback keeps this from always
	failing for them the way `if moveDirection.Magnitude < .1 then return nil`
	alone would.

	Returns the raycast result (with .Position/.Normal) or nil.
]]
local function detectWallAhead()
	local moveDirection = humanoid.MoveDirection
	local castDirection

	if moveDirection.Magnitude > .1 then
		castDirection = moveDirection.Unit
	else
		local lookVector = humanoidRootPart.CFrame.LookVector
		local flatLook = Vector3.new(lookVector.X, 0, lookVector.Z)
		if flatLook.Magnitude < .1 then return nil end
		castDirection = flatLook.Unit
	end

	local hit = workspace:Raycast(
		humanoidRootPart.Position,
		castDirection * WALL_JUMP_FORWARD_CHECK,
		wallRayParams
	)
	if not hit then return nil end

	-- Inverse of detectLedge's walkable-surface slope check: a wall is a
	-- surface too steep to stand on, not one you could land on.
	if hit.Normal:Angle(Vector3.yAxis) < WALL_MIN_NORMAL_ANGLE then return nil end

	return hit
end

-- Same lockout-state subset canStartLedgeClimb() gates the mantle on
-- (design.md Decision 6), plus Parried (spec requirement; canStartLedgeClimb
-- omits it, which looks like a pre-existing gap in that function rather than
-- a deliberate exclusion — not this change's function to alter). Climb and
-- Block are deliberately NOT included here: Climb is mantle-specific
-- re-entrancy bookkeeping that doesn't apply to a wall jump, and Block is a
-- grounded action that shouldn't be reachable while airborne in the first
-- place (design.md Decision 6).
local function canWallJump()
	return not (
		AnimSystem.States.Stunned
		or AnimSystem.States.Dazed
		or AnimSystem.States.Cutscene
		or AnimSystem.States.Ragdoll
		or AnimSystem.States.Carried
		or AnimSystem.States.Parried
	) and AnimSystem.States.wallJumpCount < WALL_JUMP_MAX_CHAIN
end

--[[
	Attempts a wall jump: checks the full trigger condition (lockout states,
	chain cap, a wall ahead, and holding input INTO it — not sliding along or
	away from it) and, if it qualifies, performs the launch and returns true.
	Returns false without side effects if any condition fails.

	Combines the eligibility check and the launch into one function (rather
	than a pure predicate the Space handler re-derives the wall hit from)
	because both need the same detectWallAhead() result — splitting them would
	mean raycasting twice for one press.
]]
local function tryWallJump()
	if not canWallJump() then return false end

	local wallHit = detectWallAhead()
	if not wallHit then return false end

	-- Must be holding INTO the wall (negative dot against the outward
	-- normal), not sliding along it or standing still near it — same shape as
	-- LEDGE_JUMP_FORWARD_DOT's "forward only, no strafe/backpedal" check.
	if -humanoid.MoveDirection:Dot(wallHit.Normal) <= WALL_JUMP_INPUT_DOT then
		return false
	end

	AnimSystem.States.wallJumpCount = AnimSystem.States.wallJumpCount + 1
	humanoidRootPart.AssemblyLinearVelocity = wallHit.Normal * WALL_JUMP_OUTWARD_SPEED
		+ Vector3.new(0, WALL_JUMP_UPWARD_SPEED, 0)
	humanoid:ChangeState(Enum.HumanoidStateType.Jumping)

	return true
end

--[[
	Finds a mantleable ledge directly in front of the character.

	Three casts, in the order that rejects cheapest-first:
	  1. forward from chest height  — is there a face to climb at all?
	  2. down from above that hit   — where's the top surface, and is it in band?
	  3. up from the landing point  — is there room to actually stand there?

	Plus a slope check on the landing surface's normal, which is what rejects
	ramps and steep terrain (the most likely false-positive class now that
	detection is untagged — design.md Decision 10).

	Returns the landing position (Vector3) or nil.
]]
--[[
	=========================================================================
	MANTLE DISABLED (Direct Request: "remove the mantles but keep the ledge
	jumps"). Everything from here down to getLedgeJumpMultiplier() —
	isClimbableSurface, detectLedge, canStartLedgeClimb, climbLedge — is the
	ledge-CLIMB implementation. Nothing calls it right now: the Space handler
	no longer runs a mantle check, so a Space press is always a jump.

	Kept rather than deleted because this is a "for now" removal, the code is
	fully verified (22/22 detection cases, 25/25 with the CanCollide pass), and
	re-deleting it later is trivial while re-deriving it is not. To re-enable:
	restore the two Space branches in UIS.InputBegan (grounded mantle check
	ahead of the jump, and the airborne branch ahead of the bonus air-jump) —
	see openspec/changes/movement-overhaul/tasks.md 6.8/6.8d for exactly what
	those looked like.

	NOTE the coupling that survives: the ledge-JUMP still uses ledgeRayParams
	and LEDGE_FORWARD_CHECK from the block above. Those are shared, not
	mantle-only — don't remove them if this dead code is ever cleaned out.
	=========================================================================

	Is this part something a player should be able to stand on at all?

	Split out because the geometric filters (height/slope/clearance) answer
	"is this ledge-SHAPED", which is a different question from "is this REAL".
	A decorative banner and a solid parapet can be identically ledge-shaped.

	Rejects, in rough order of how often they'd bite in a real level:
	  - CanCollide = false — decoration, foliage, trigger volumes, VFX shells.
	    You can walk through these, so mantling onto one puts the player
	    standing in mid-air on something they'd otherwise pass straight through.
	  - unanchored parts — crates, ragdolls, debris. Mantling onto a physics
	    object CFrame-snaps the player onto something that then rolls out from
	    under them, and the snap shoves the part itself.

	The NoClimb tag is the pre-agreed escape hatch from design.md Decision 10 —
	an opt-OUT, so untagged geometry still works everywhere by default (task 6.1)
	and level design only has to mark up the specific things that misbehave.
]]
local function isClimbableSurface(part)
	if not part then return false end
	-- Terrain is a BasePart but is never CanCollide=false or unanchored, and
	-- checking .Anchored on it is meaningless — treat it as always climbable so
	-- terrain cliffs/ledges keep working (the geometric filters still apply).
	if part:IsA("Terrain") then return true end
	if not part:IsA("BasePart") then return false end
	if not part.CanCollide then return false end
	if not part.Anchored then return false end
	if CollectionService:HasTag(part, "NoClimb") then return false end
	return true
end

local function detectLedge()
	local origin = humanoidRootPart.Position
	local lookVector = humanoidRootPart.CFrame.LookVector
	local flatLook = Vector3.new(lookVector.X, 0, lookVector.Z)
	if flatLook.Magnitude < .1 then return nil end
	flatLook = flatLook.Unit

	-- 1. Is there a face in front of us? Cast from just above the feet rather
	-- than from the HumanoidRootPart's center: the root sits ~3.5 studs up, so a
	-- center-height cast flies straight over anything shorter than that and a
	-- 2.5-stud ledge reported "no face" despite being squarely in the band.
	--
	-- Three rays, not one: center plus a shoulder-width probe either side. A
	-- single center ray misses any ledge narrower than the character (posts,
	-- narrow walls, the corner of a platform) and — worse for feel — misses
	-- whenever the player is lined up slightly off-center, which is most of the
	-- time. Any of the three finding a face is enough; the first hit wins, so
	-- head-on approaches behave exactly as before.
	local feetY = origin.Y - HRP_TO_FEET
	local forwardY = feetY + LEDGE_MIN_HEIGHT * .5
	local rightVector = Vector3.new(-flatLook.Z, 0, flatLook.X)

	local forwardHit
	for _, sideOffset in ipairs({0, LEDGE_PROBE_SPREAD, -LEDGE_PROBE_SPREAD}) do
		local castOrigin = Vector3.new(origin.X, forwardY, origin.Z) + rightVector * sideOffset
		local hit = workspace:Raycast(castOrigin, flatLook * LEDGE_FORWARD_CHECK, ledgeRayParams)
		if hit and isClimbableSurface(hit.Instance) then
			forwardHit = hit
			break
		end
	end
	if not forwardHit then return nil end

	-- 2. Find the top surface, casting down from above the max climbable height.
	-- Starting the cast slightly PAST the face (not at it) so we land on top of
	-- the ledge rather than clipping its front edge.
	--
	-- The down-cast starts just above THE HIT PART'S OWN TOP, not at a fixed
	-- height derived from the player. Fixed heights fail in both directions and
	-- there is no value that works for both: start inside the band and the
	-- origin sits inside any taller wall, so the cast hits that wall's FACE and
	-- reports the arbitrary entry height as a surface (a 20-stud wall read as a
	-- 2.3-stud ledge); start above the band to avoid that and the origin lands
	-- inside terrain, which reports a zero-distance hit and made every ledge
	-- read as "too tall".
	--
	-- Anchoring to the geometry we actually hit sidesteps both: the origin is
	-- always in open air directly above that part, so the first thing the cast
	-- meets going down is a genuine top face. A tall wall then self-reports its
	-- real height and gets rejected by the band below, rather than by a guess.
	-- World-space top of the hit part. Uses the ROTATED bounding extent, not
	-- Size.Y * .5: Size is in the part's own local space, so for anything yawed
	-- or tilted (and level geometry is full of both) that half-extent points the
	-- wrong way and the "top" lands inside or below the part. Projecting the
	-- part's three half-axes onto world Y gives the true topmost point for any
	-- orientation, and reduces to Size.Y * .5 for an axis-aligned part.
	local hitPart = forwardHit.Instance
	local partCFrame = hitPart.CFrame
	local halfSize = hitPart.Size * .5
	local verticalExtent = math.abs(partCFrame.RightVector.Y) * halfSize.X
		+ math.abs(partCFrame.UpVector.Y) * halfSize.Y
		+ math.abs(partCFrame.LookVector.Y) * halfSize.Z
	local partTopY = partCFrame.Position.Y + verticalExtent

	local probeOrigin = Vector3.new(forwardHit.Position.X, partTopY + 1, forwardHit.Position.Z)
		+ flatLook * .5
	local surfaceHit = workspace:Raycast(
		probeOrigin,
		Vector3.new(0, -(partTopY + 1 - feetY + 1), 0),
		ledgeRayParams
	)
	if not surfaceHit then return nil end -- nothing to land on: it's a full wall

	-- Started inside a solid anyway (terrain, or geometry stacked directly on
	-- top): a zero-distance hit is the absence of a surface, not one we found.
	if (probeOrigin - surfaceHit.Position).Magnitude < .05 then return nil end

	-- The surface we'd actually land on has to be standable in its own right —
	-- it is frequently NOT the same part the forward ray hit (you can hit a low
	-- wall's face and land on the floor behind it), so checking only the forward
	-- hit would let a decorative or unanchored part through as the landing spot.
	if not isClimbableSurface(surfaceHit.Instance) then return nil end

	-- Must be an upward-facing surface. Without this, the height check can be
	-- satisfied by a wall face or the underside of an overhang (both of which
	-- report a "height" that happens to fall in band) rather than by anything
	-- you could actually stand on. This is also what genuinely rejects ramps —
	-- the same test the slope limit performs, so they're one check, not two.
	if surfaceHit.Normal:Angle(Vector3.yAxis) > LEDGE_MAX_SLOPE then return nil end

	local surfaceHeight = surfaceHit.Position.Y - feetY
	if surfaceHeight < LEDGE_MIN_HEIGHT or surfaceHeight > LEDGE_MAX_HEIGHT then
		-- Below the band: normal walking/auto-step already covers it.
		-- Above the band: a wall, and mantling it would be a teleport.
		return nil
	end

	-- 3. Room to stand? Rejects railings, crawlspaces, and low overhangs.
	local landingPosition = surfaceHit.Position + Vector3.new(0, HRP_TO_FEET, 0)
	if workspace:Raycast(surfaceHit.Position, Vector3.new(0, LEDGE_CLEARANCE, 0), ledgeRayParams) then
		return nil
	end

	-- 4. Does the BODY actually fit there, or only the single point we measured?
	-- The clearance ray above tests one infinitely-thin line straight up from the
	-- landing point; a spot can pass that while being wedged against a wall, in a
	-- narrow gap between two pillars, or in an inside corner. Mantling there
	-- leaves the player clipped into geometry, which is the worst failure mode
	-- this function has (it needs no timing or bad luck — it happens every time
	-- on that ledge). Four cheap horizontal rays at torso height catch it.
	local torsoCenter = landingPosition + Vector3.new(0, 1, 0)
	for _, direction in ipairs({flatLook, -flatLook, rightVector, -rightVector}) do
		if workspace:Raycast(torsoCenter, direction * LEDGE_LANDING_RADIUS, ledgeRayParams) then
			return nil
		end
	end

	return landingPosition
end

--[[
	Mantles the character onto a detected ledge (tasks 6.6/6.7).

	Claims movement authority through AliveData.DashPhysicsActive — the same
	replicated channel Dash() uses. The client can't call MovementAuthority.Claim
	directly (the table is server-side), so the server watcher in
	PlayerJoin.server.luau claims on the rising edge and releases on the falling
	edge. That watcher is claimant-agnostic (it always claims as "Dash" at Dash
	priority), so the mantle reuses it as-is rather than adding a second channel.

	PlatformStand suppresses Humanoid physics so they don't fight the lerp. It is
	restored on EVERY exit path — normal completion and preemption alike — since
	leaving it set is what wedges a character unrecoverably (design.md Risk).
]]
--[[
	Shared gate for starting a mantle, used by both the grounded and the airborne
	Space branches so the two can't drift apart.

	Mirrors Dash()'s own guard (the states that lock out movement actions), plus:
	  - Climb, for re-entrancy — a second press mid-mantle must not start another.
	  - dashing, because a live dash owns the root part (BodyVelocity + BodyGyro
	    + its MovementAuthority claim) and a mantle would fight it for CFrame and
	    stomp that claim. Dash() has the mirror-image check on Climb, so the two
	    can never overlap in either order.

	Deliberately does NOT block a mantle right AFTER a dash ends — dash into a
	wall, then mantle it, is exactly the kind of chaining the dash-cancel tech is
	built around, and blocking it would flatten the movement game this change is
	meant to extend.
]]
local function canStartLedgeClimb()
	return not (
		AnimSystem.States.Climb
		or AnimSystem.States.dashing
		or AnimSystem.States.Stunned
		or AnimSystem.States.Block
		or AnimSystem.States.Dazed
		or AnimSystem.States.Cutscene
		or AnimSystem.States.Ragdoll
		or AnimSystem.States.Carried
	)
end

local function climbLedge(landingPosition)
	AnimSystem.States.Climb = true
	dashPhysicsActiveValue.Value = true
	humanoid.PlatformStand = true

	-- Preserve the airborne dash-hit bonus across the mantle.
	--
	-- A mantle always ends grounded, and the per-frame state loop forfeits
	-- airJumpAvailable the moment it sees the character grounded — so mantling
	-- after an airborne dash-hit silently ate a bonus air-jump the player had
	-- earned and never got to spend. That reads as the mantle *punishing* a
	-- successful aerial exchange, which is backwards: the whole point of the
	-- dash-hit bonus is to extend an aerial sequence, and climbing onto the
	-- ledge you just fought your way to is a continuation of that sequence, not
	-- the end of it.
	--
	-- aerialDashHitBonusUsed is deliberately NOT restored — that cap is per
	-- continuous airtime, and a mantle genuinely does end the airtime. Restoring
	-- it would let a player farm repeated bonuses by mantling between dash-hits,
	-- which is the aerial-stalling exploit design.md Decision 9 exists to close.
	local hadAirJump = AnimSystem.States.airJumpAvailable

	local climbAnim = AnimSystem.Animations.ledgeClimb
	if climbAnim then climbAnim:Play() end

	local startCFrame = humanoidRootPart.CFrame
	local startPosition = startCFrame.Position

	-- Face the ledge over the course of the climb rather than keeping whatever
	-- yaw the player happened to have. Mantling while turned 40 degrees off the
	-- wall looks broken, and leaving the player facing sideways at the top is a
	-- bad hand-off back to normal control.
	local horizontalDelta = Vector3.new(
		landingPosition.X - startPosition.X,
		0,
		landingPosition.Z - startPosition.Z
	)
	local targetCFrame
	if horizontalDelta.Magnitude > .1 then
		targetCFrame = CFrame.lookAt(landingPosition, landingPosition + horizontalDelta.Unit)
	else
		targetCFrame = CFrame.new(landingPosition) * (startCFrame - startPosition)
	end

	local elapsed = 0
	local preempted = false

	-- RenderStepped, not task.wait(): this moves the camera-anchored root part
	-- every frame, so stepping it on the ~60Hz task scheduler instead of the
	-- render loop shows up directly as visible stutter on high-refresh displays.
	-- The rest of this file already drives per-frame character work the same way.
	while elapsed < LEDGE_CLIMB_DURATION do
		-- A technique or knockback took the root part mid-climb: let go rather
		-- than fight it. Getting flung out of a mantle is correct; staying glued
		-- to the ledge through a Critical knockback is not.
		if isDashPreempted() then
			preempted = true
			break
		end
		elapsed = elapsed + RunService.RenderStepped:Wait()
		local alpha = math.clamp(elapsed / LEDGE_CLIMB_DURATION, 0, 1)

		-- Ease out: fast off the ground, settling gently onto the surface. A
		-- linear lerp starts and stops at the same speed, which reads as the
		-- character being dragged on a rail rather than pulling themselves up.
		local eased = 1 - (1 - alpha) ^ 3

		-- Move UP first, then FORWARD, instead of straight along the diagonal.
		-- A straight line from start to landing passes through the ledge's lip,
		-- so the character visibly clips through the corner of the very thing
		-- they're climbing. Front-loading the vertical component traces the
		-- shape of an actual mantle: rise past the edge, then move in over it.
		local verticalAlpha = math.clamp(eased * 1.6, 0, 1)
		local horizontalAlpha = math.clamp((eased - .35) / .65, 0, 1)

		local currentPosition = Vector3.new(
			startPosition.X + (landingPosition.X - startPosition.X) * horizontalAlpha,
			startPosition.Y + (landingPosition.Y - startPosition.Y) * verticalAlpha,
			startPosition.Z + (landingPosition.Z - startPosition.Z) * horizontalAlpha
		)
		humanoidRootPart.CFrame = CFrame.new(currentPosition)
			* (startCFrame - startPosition):Lerp(targetCFrame - targetCFrame.Position, eased)
	end

	if climbAnim and climbAnim.IsPlaying then climbAnim:Stop() end

	if not preempted then
		-- Ground-clamp the final placement (Backstep Stab.luau's pattern) so we
		-- end grounded and controllable rather than a fraction of a stud inside
		-- or floating above the surface.
		local settleHit = workspace:Raycast(
			humanoidRootPart.Position,
			Vector3.new(0, -(HRP_TO_FEET + 2), 0),
			ledgeRayParams
		)
		if settleHit then
			humanoidRootPart.CFrame = CFrame.new(settleHit.Position + Vector3.new(0, HRP_TO_FEET, 0))
				* (humanoidRootPart.CFrame - humanoidRootPart.Position)
		end
		humanoidRootPart.AssemblyLinearVelocity = Vector3.zero
	end

	humanoid.PlatformStand = false

	-- Only release the authority claim if this mantle is still the thing holding
	-- it. Clearing unconditionally would let a preempted climb tear down the
	-- claim belonging to whatever preempted it (a technique, a knockback fling),
	-- leaving that mover running with no authority — the exact stale-claim
	-- failure the DashPhysicsActive falling edge exists to prevent.
	if not isDashPreempted() then
		dashPhysicsActiveValue.Value = false
	end
	AnimSystem.States.Climb = false

	-- Hand the earned air-jump back (see the note where hadAirJump is captured).
	-- Deferred rather than set inline: the per-frame state loop is about to see
	-- the character grounded at the top of the ledge and run its forfeit branch,
	-- which would clear this again on the very next frame if set here. Restoring
	-- after that frame means the bonus survives the mantle exactly as it would
	-- have survived a normal continuation of the aerial sequence.
	if hadAirJump then
		task.defer(function()
			-- Only if nothing else has since taken over — a dash, another mantle,
			-- or a real landing in between all legitimately end the sequence.
			if not AnimSystem.States.Climb and not AnimSystem.States.dashing then
				AnimSystem.States.airJumpAvailable = true
			end
		end)
	end
end

--[[
	Ledge-jump boost (task 6.10, design.md Decision 13).

	Returns TWO multipliers — forward, then height — because the boost is meant
	to send the player farther rather than higher (Direct Request). Both ramp
	linearly from 1x at LEDGE_JUMP_MIN_DROP to their own cap at
	LEDGE_JUMP_MAX_DROP, off the same drop measurement, so they stay in step;
	only the caps differ (1.75x forward vs 1.15x height). Returns 1, 1 — an
	ordinary jump — when this isn't a qualifying forward leap off an edge.

	Starting both ramps at exactly 1x is deliberate: there is no step change as
	the threshold is crossed, so a marginal false-positive produces a
	nearly-normal jump instead of a full boost. The failure mode degrades
	gracefully.
]]
local function getLedgeJumpMultiplier()
	local moveDirection = humanoid.MoveDirection
	if moveDirection.Magnitude < .1 then return 1, 1 end -- standing still

	-- Forward only: a strafe or backpedal off an edge gets a normal jump. This
	-- is stricter than "moving toward the edge" on purpose — the boost should be
	-- a committed forward leap, not something you can back into.
	if moveDirection.Unit:Dot(humanoidRootPart.CFrame.LookVector) < LEDGE_JUMP_FORWARD_DOT then
		return 1, 1
	end

	-- Probe ahead of where we'd land, while our own feet are still supported.
	local probeOrigin = humanoidRootPart.Position + moveDirection.Unit * LEDGE_FORWARD_CHECK
	local dropHit = workspace:Raycast(
		probeOrigin,
		Vector3.new(0, -(LEDGE_JUMP_MAX_DROP + HRP_TO_FEET), 0),
		ledgeRayParams
	)

	local drop
	if dropHit then
		drop = (probeOrigin.Y - HRP_TO_FEET) - dropHit.Position.Y
	else
		-- No ground within range (a deep pit or a bottomless drop): treat as max.
		drop = LEDGE_JUMP_MAX_DROP
	end

	if drop < LEDGE_JUMP_MIN_DROP then return 1, 1 end

	local t = math.clamp(
		(drop - LEDGE_JUMP_MIN_DROP) / (LEDGE_JUMP_MAX_DROP - LEDGE_JUMP_MIN_DROP),
		0,
		1
	)
	return 1 + t * (LEDGE_JUMP_MAX_FORWARD_MULTIPLIER - 1),
		1 + t * (LEDGE_JUMP_MAX_HEIGHT_MULTIPLIER - 1)
end

-- Variables to track fall speed and time
local lastFallSpeed = 0
local sameSpeedStartTime = 0
local fallEffectActive = false


local function isHighAboveGround()
	-- 1. Standard Raycast check
	local result = workspace:Raycast(
		humanoidRootPart.Position,
		Vector3.new(0, -(FALL_EFFECT_HEIGHT + HRP_TO_FEET), 0),
		fallRayParams
	)
	local isPhysicallyHigh = (result == nil)

	-- 2. Velocity Check
	local currentFallSpeed = humanoidRootPart.AssemblyLinearVelocity.Y

	-- If velocity hasn't changed by more than 0.5, they are stuck/glitching
	if math.abs(currentFallSpeed - lastFallSpeed) < 0.5 then
		if sameSpeedStartTime == 0 then
			sameSpeedStartTime = os.clock() -- Start the timer
		end
	else
		sameSpeedStartTime = 0 -- Speed changed, reset the timer
	end

	lastFallSpeed = currentFallSpeed

	-- 3. Evaluate if they've been stuck for 1 second
	local isStuck = (sameSpeedStartTime > 0) and (os.clock() - sameSpeedStartTime >= 1)

	-- 4. Logic to turn the effect off
	if not isPhysicallyHigh or isStuck then
		if fallEffectActive then
			fallEffectActive = false
			-- Fire the RemoteEvent to turn off the effect (handles both landing and getting stuck)
			ReplicatorClient:FireServer("replicateToClient", {character = character, ModuleName = "Movements", FunctionName = "falling"}, false, nil, 100)
		end
		return false
	end

	-- Update active state so it knows to turn off later
	fallEffectActive = true
	return true
end

function SetAnimations()
	-- Horizontal speed, computed arithmetically rather than by building a
	-- throwaway Vector3 just to read .Magnitude — this runs every RenderStepped
	-- frame, so the allocation is pure garbage-collector pressure. Same value,
	-- no temporary. Still needed below to scale walk/run animation playback.
	local hrpVelocity = humanoidRootPart.AssemblyLinearVelocity
	local velocity = math.sqrt(hrpVelocity.X * hrpVelocity.X + hrpVelocity.Z * hrpVelocity.Z)
	local isMoving = humanoid.MoveDirection.Magnitude > .25 -- instead of velocity > 0

	-- Priority: Cutscene disables all animations
	if AnimSystem.States.ForceAction or AnimSystem.States.Carried or AnimSystem.States.Parried and not AnimSystem.States.ParriedFlag or AnimSystem.States.Ragdoll then --AnimSystem.States.Cutscene
		for _, anim in pairs(Animator:GetPlayingAnimationTracks()) do
			anim:Stop()
		end

		if AnimSystem.States.Parried and not AnimSystem.States.ParriedFlag then
			AnimSystem.States.ParriedFlag = true
			AnimSystem.Animations.parried:Play()
		end
		return
	end

	if AnimSystem.States.seated then
		if not AnimSystem.Animations.sit.IsPlaying then
			-- Explicitly stop other animations because our 'return' skips their normal stop logic
			if AnimSystem.Animations.idle then AnimSystem.Animations.idle:Stop(0.2) end
			if AnimSystem.Animations.walk then AnimSystem.Animations.walk:Stop(0.2) end
			if AnimSystem.Animations.run then AnimSystem.Animations.run:Stop(0.2) end
			if AnimSystem.Animations.jump then AnimSystem.Animations.jump:Stop(0.2) end
			if AnimSystem.Animations.fall then AnimSystem.Animations.fall:Stop(0.2) end

			AnimSystem.Animations.sit:Play(0.2)
		end
		return -- Skip jump/idle/walk/run while seated
	else
		if AnimSystem.Animations.sit and AnimSystem.Animations.sit.IsPlaying then
			AnimSystem.Animations.sit:Stop(0.2)
		end
	end
	if AnimSystem.States.jumping and not AnimSystem.States.Combat then
		if not AnimSystem.Animations.jump.IsPlaying then
			AnimSystem.Animations.jump:Play(0)
		end
		if AnimSystem.Animations.fall and AnimSystem.Animations.fall.IsPlaying then
			AnimSystem.Animations.fall:Stop(0.025)
		end
		if AnimSystem.Animations.run and AnimSystem.Animations.run.IsPlaying then
			AnimSystem.Animations.run:Stop(0.025)
		end
		return -- Skip other animations while jumping
	else
		AnimSystem.Animations.jump:Stop(0.025)
	end

	if AnimSystem.States.falling and AnimSystem.States.Combat then
		-- M1 landed mid-fall: cancel the fall pose and its wind SFX rather than
		-- let them fight the M1 animation for the same frame.
		if AnimSystem.Animations.fall and AnimSystem.Animations.fall.IsPlaying then
			AnimSystem.Animations.fall:Stop(0.025)
			ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "falling"}, false, nil, 100)
		end
		AnimSystem.States.fallSFXActive = false
	elseif AnimSystem.States.falling then
		if AnimSystem.Animations.run and AnimSystem.Animations.run.IsPlaying then
			AnimSystem.Animations.run:Stop(0.025)
		end
		if AnimSystem.Animations.fall and not AnimSystem.Animations.fall.IsPlaying then
			AnimSystem.Animations.fall:Play(0.02) -- 0.2 fade weight blends the peak of the jump into the fall
			if isHighAboveGround() then
				local currentFallSpeed = math.abs(humanoidRootPart.AssemblyLinearVelocity.Y)
				ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "falling", fallSpeed = currentFallSpeed}, true, nil, 100)
				AnimSystem.Misc.lastFallSFXUpdate = os.clock()
				AnimSystem.States.fallSFXActive = true
			end
		elseif AnimSystem.States.fallSFXActive then
			-- Wind volume needs to track CURRENT fall speed, not just the
			-- speed at the instant falling began (near-zero) — the branch
			-- above only fires once, gated behind the fall animation just
			-- starting. Throttled (not every RenderStepped frame) since this
			-- fires a RemoteEvent; 0.1s is frequent enough for volume to read
			-- as continuous acceleration rather than choppy steps.
			--
			-- Deliberately NOT calling isHighAboveGround() here (unlike the
			-- branch above) — that function's stuck-detection compares
			-- velocity deltas between calls and was calibrated for its
			-- original sparse, once-per-fall calling pattern. Calling it every
			-- ~0.1s made normal small per-frame gravity deltas look like a
			-- "stuck" character within about a second, incorrectly tripping
			-- fallEffectActive = false and cutting the wind SFX right after
			-- it started. AnimSystem.States.fallSFXActive (set by the branch
			-- above, cleared in the else block below when falling actually
			-- ends) tracks "is the effect currently on" without touching that
			-- unrelated stuck-detection state at all.
			local now = os.clock()
			if now - (AnimSystem.Misc.lastFallSFXUpdate or 0) >= 0.1 then
				AnimSystem.Misc.lastFallSFXUpdate = now
				local currentFallSpeed = math.abs(humanoidRootPart.AssemblyLinearVelocity.Y)
				ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "falling", fallSpeed = currentFallSpeed}, true, nil, 100)
			end
		end
		return -- Skip idle/walk/run while falling
	else
		if AnimSystem.Animations.fall and AnimSystem.Animations.fall.IsPlaying then
			AnimSystem.Animations.fall:Stop(0.1)
			ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "falling"}, false, nil, 100)
		end
		AnimSystem.States.fallSFXActive = false
		if AnimSystem.States.wasFalling then
			AnimSystem.States.wasFalling = false
			-- Landing SFX (both the muffled footstep AND the loud scaled-fall
			-- landing) moved to the humanoid.StateChanged -> Landed handler in
			-- updateLoop: it fires once per real touchdown, whereas this block
			-- sees a one-frame-stale jumping/falling set and misses short hops.
			-- lastFallingSpeed is consumed and cleared there, not here.
		end
	end

	if AnimSystem.States.idle and not AnimSystem.States.crouching then
		if not AnimSystem.Animations.idle.IsPlaying then
			AnimSystem.Animations.idle:Play()
			AnimSystem.Animations.walk:Stop()
		end
		if AnimSystem.Fov.defaultFOV ~= camera.FieldOfView then
			FOVChanger(70)
		end
	else
		AnimSystem.Animations.idle:Stop()
	end

	-- CROUCH
	if AnimSystem.States.crouching then
		if not AnimSystem.Animations.crouch.IsPlaying then
			AnimSystem.Animations.crouch:Play()
			FOVChanger(60)
		end
	else
		AnimSystem.Animations.crouch:Stop()
	end

	if AnimSystem.States.walking then
		if AnimSystem.States.crouching and not AnimSystem.Animations.crouchW.IsPlaying then
			AnimSystem.Animations.walk:Stop()
			AnimSystem.Animations.walkS:Stop()
			AnimSystem.Animations.crouchW:Play()
			--AnimSystem.Animations.crouchW:AdjustSpeed(math.clamp(velocity / 6, 0.6, 2))
			--FOVChanger(60)
		elseif not AnimSystem.States.crouching then
			AnimSystem.Animations.crouchW:Stop()

			if UIS.MouseBehavior == Enum.MouseBehavior.LockCenter then
				if AnimSystem.InputStates.s then
					if not AnimSystem.Animations.walkS.IsPlaying then
						AnimSystem.Animations.walk:Stop()
						AnimSystem.Animations.walkS:Play()
					end
					AnimSystem.Animations.walkS:AdjustSpeed(math.clamp(velocity / 10, 0.6, 2))
					FOVChanger(70)
				else
					if not AnimSystem.Animations.walk.IsPlaying then
						AnimSystem.Animations.walkS:Stop()
						AnimSystem.Animations.walk:Play()
					end
					AnimSystem.Animations.walk:AdjustSpeed(math.clamp(velocity / 10, 0.6, 2))
					FOVChanger(70)
				end
			else
				if not AnimSystem.Animations.walk.IsPlaying then
					AnimSystem.Animations.walkS:Stop()
					AnimSystem.Animations.walk:Play()
				end
				AnimSystem.Animations.walk:AdjustSpeed(math.clamp(velocity / 10, 0.6, 2))
				FOVChanger(70)
			end
		end
	else
		AnimSystem.Animations.walk:Stop()
		AnimSystem.Animations.walkS:Stop()
		AnimSystem.Animations.crouchW:Stop()
	end

	-- Hardcoded "velocity > 10" broke when an effect caps WalkSpeed at/below 10
	-- (e.g. Superd's Curse forcing AliveData.Speed to 10) — running stayed true
	-- but velocity could never clear 10, so neither run nor walk played. Only
	-- lower the threshold when WalkSpeed is actually below the normal floor;
	-- otherwise keep the original 10 so normal running pace/feel is untouched.
	local runAnimThreshold = math.min(10, humanoid.WalkSpeed * 0.5)
	if AnimSystem.States.running and velocity > runAnimThreshold then
		if not AnimSystem.Animations.run.IsPlaying then
			AnimSystem.Animations.run:Play()
			--Dust:Emit(10)
			ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "dash"}, nil, nil, 100)
		end

		-- The jump/fall blocks above this one now return early and stop this
		-- track, so this only ever runs while grounded — no airborne
		-- speed mismatch to correct for here anymore.
		AnimSystem.Animations.run:AdjustSpeed(math.clamp(velocity / 16, 0.6, 2))
		FOVChanger(90)
	else
		AnimSystem.Animations.run:Stop()
	end
end

function UpdateMovementStates()
	--local Time = tick()
	--if not player.Character.AliveData.CameraWork.Value then --and humanoid.MoveDirection.Magnitude > 0
	--	local torsoOffset = humanoidRootPart.CFrame:ToObjectSpace(upperTorso.CFrame)

	--	local rx, ry, rz = torsoOffset:ToEulerAnglesXYZ()
	--	local posX, posY, posZ = torsoOffset.Position.X, torsoOffset.Position.Y, torsoOffset.Position.Z

	--	-- Multiply by intensity and apply to the camera
	--	local CAMERA_INTENSITY = 0.2 -- You can move this variable to the top of your script if you prefer
	--	local scaledPosition = Vector3.new(posX * CAMERA_INTENSITY, posY * CAMERA_INTENSITY, posZ * CAMERA_INTENSITY)
	--	local scaledRotation = CFrame.Angles(rx * CAMERA_INTENSITY, ry * CAMERA_INTENSITY, rz * CAMERA_INTENSITY)

	--	local cameraAdjustment = CFrame.new(scaledPosition) * scaledRotation

	--	-- Apply the CFrame adjustment directly to the CurrentCamera
	--	workspace.CurrentCamera.CFrame = workspace.CurrentCamera.CFrame * cameraAdjustment
	--end

	if AnimSystem.States.ForceAction then return end
	-- Horizontal speed without building a throwaway Vector3 (same reasoning as
	-- SetAnimations() above — this also runs every RenderStepped frame).
	local hrpVelocity = humanoidRootPart.AssemblyLinearVelocity
	local velocity = math.sqrt(hrpVelocity.X * hrpVelocity.X + hrpVelocity.Z * hrpVelocity.Z)
	local isMoving = velocity > 1

	-- Update crouch state
	--AnimSystem.States.crouching = AnimSystem.InputStates.ctrl

	local currentState = humanoid:GetState()

	if currentState == Enum.HumanoidStateType.Seated then
		AnimSystem.States.seated = true
		AnimSystem.States.walking = false
		AnimSystem.States.running = false
		AnimSystem.States.idle = false
		AnimSystem.States.jumping = false
		AnimSystem.States.falling = false
		return -- Exit early so walking/jumping logic doesn't run!
	else
		AnimSystem.States.seated = false
	end

	local isAirborne = (currentState == Enum.HumanoidStateType.Jumping) or (currentState == Enum.HumanoidStateType.Freefall) or (humanoid.FloorMaterial == Enum.Material.Air)

	if isAirborne then
		-- If we just initiated a jump, OR we are moving upwards
		if currentState == Enum.HumanoidStateType.Jumping or humanoidRootPart.AssemblyLinearVelocity.Y > 0 then
			AnimSystem.States.jumping = true
			AnimSystem.States.falling = false
		else
			AnimSystem.States.jumping = false
			AnimSystem.States.falling = true
		end

		-- If we are in the air, we shouldn't be walking or idling
		AnimSystem.States.walking = false
		--AnimSystem.States.running = false
		AnimSystem.States.idle = false
		--return -- Exit early!
		local fallSpeed = math.abs(humanoidRootPart.AssemblyLinearVelocity.Y)
		if fallSpeed > AnimSystem.Misc.lastFallingSpeed then
			AnimSystem.Misc.lastFallingSpeed = fallSpeed
		end
	else
		AnimSystem.States.jumping = false
		AnimSystem.States.falling = false
		AnimSystem.States.wasFalling = true
		-- Grounded again without using the bonus mid-air jump: forfeit it rather
		-- than let it carry over into an unrelated later jump.
		AnimSystem.States.airJumpAvailable = false
		-- Landing ends the current aerial sequence — a fresh one starts next
		-- time you leave the ground, so it can earn the dash-hit bonus again.
		AnimSystem.States.aerialDashHitBonusUsed = false
		-- Wall-jump chain resets on ground contact (design.md Decision 5) — the
		-- cap exists to bound total airtime extension, so touching ground is
		-- the only thing allowed to clear it, same "forfeit on landing" pattern
		-- as airJumpAvailable above.
		AnimSystem.States.wallJumpCount = 0
	end

	-- Handle jump
	--[[    
	if AnimSystem.InputStates.space and not AnimSystem.States.running then
		AnimSystem.States.jumping = true
		--if humanoid.FloorMaterial ~= Enum.Material.Air then
		--	AnimSystem.States.jumping = false
		--else
		--	AnimSystem.States.jumping = true
		--end
	end
	]]
	--if humanoid.FloorMaterial ~= Enum.Material.Air then
	--	AnimSystem.States.jumping = false
	--end

	-- Cutscene/disable override
	if AnimSystem.States.Cutscene or AnimSystem.States.Dazed then
		AnimSystem.States.walking = false
		AnimSystem.States.running = false
		AnimSystem.States.idle = false -- originally false
		return
	end
	
	if AnimSystem.States.Stunned then
		AnimSystem.States.idle = true -- originally false
		return
	end

	if isMoving then
		AnimSystem.States.idle = false

		if AnimSystem.States.crouching then
			AnimSystem.States.walking = true
			AnimSystem.States.running = false
		elseif (AnimSystem.InputStates.shift or AnimSystem.InputStates.w2xTap or AnimSystem.InputStates.autoRun) and not AnimSystem.States.Block and not AnimSystem.States.M1ing then -- not AliveData.SkillActive.Value
			AnimSystem.States.walking = false
			AnimSystem.States.running = true
		else
			AnimSystem.States.walking = true
			task.spawn(function()
				task.wait(.2)
				AnimSystem.States.running = false
			end)

		end
	else
		AnimSystem.States.walking = false
		AnimSystem.States.running = false
		AnimSystem.States.idle = true
	end

	if AnimSystem.States.EmoteIndex ~= 0 then
		local emoteData = AnimSystem.emoteAnimationData[AnimSystem.States.EmoteIndex]
		if emoteData and not emoteData.Moving.Value and isMoving or emoteData and AnimSystem.States.running then
			AnimSystem.emoteAnimations[AnimSystem.States.EmoteIndex]:Stop()
			AnimSystem.States.EmoteIndex = 0
		end
	end
end


function updateLoop()
	RunService.RenderStepped:Connect(function()
		if AnimSystem.States.Ragdoll or AnimSystem.States.ForceAction then return end
		UpdateMovementStates()
		SetSpeed()
		SetAnimations()
	end)

	-- Landing SFX, driven off the Humanoid's own Landed state — it fires
	-- exactly once per ground contact from the air, unlike the per-frame
	-- SetAnimations block, which reads a one-frame-stale jumping/falling set
	-- and misses the brief touchdown window on a short hop (that block still
	-- owns the falling wind SFX and the fall pose; only the landing sound
	-- moved here).
	--
	-- Split at LAND_STEP_MAX_SPEED (60):
	--   below it  -> local muffled "footstep" thud (PlayLandStepSound)
	--   above it  -> the loud, VFX-heavy Movements.landing (same server call
	--               the old per-frame block made)
	-- Impact speed comes from AnimSystem.Misc.lastFallingSpeed (the peak
	-- downward speed the airborne branch recorded) — by the time Landed
	-- fires the Humanoid has already arrested AssemblyLinearVelocity, so
	-- reading it here reports ~0.
	humanoid.StateChanged:Connect(function(_, newState)
		if newState ~= Enum.HumanoidStateType.Landed then return end
		if AnimSystem.States.Ragdoll or AnimSystem.States.dashing or AnimSystem.States.Climb then return end

		local fallSpeed = math.abs(AnimSystem.Misc.lastFallingSpeed or 0)
		AnimSystem.Misc.lastFallingSpeed = 0

		if fallSpeed > LAND_STEP_MAX_SPEED then
			ReplicatorClient:FireServer("replicateToClient", {character = player.Character, ModuleName = "Movements", FunctionName = "landing", fallSpeed = fallSpeed}, nil, nil, 150)
		else
			PlayLandStepSound(fallSpeed)
		end
	end)
end

-- Re-runs just the animation-track loading, without re-registering
-- SetupStateObjectListeners' Changed connections or re-binding the
-- TorsoCameraSway render step — those only need to happen once at
-- script-start; calling the full Initialize() again on every in-place
-- respawn (CharacterManager.Respawn does not reload the character/script,
-- it just clears AliveData flags and fires CharacterHandlerEvent) would
-- leak a duplicate connection/render-step binding per respawn.
--
-- Weapon-aware reload: CharacterManager.Respawn's "Respawn" remote and
-- ToolManager.Equip's "ForceEquip" remote both fire on the same server
-- frame with no ordering guarantee between them, and GeneralTool's Equip()
-- reacts to "ForceEquip" by writing the weapon's AnimationId straight onto
-- this script's own Animation children (Idle/Run/PullOut/etc, see the
-- .Changed bridge in SetupStateObjectListeners). If this function blindly
-- reloaded AnimSystem.defaultAnimations, whichever of the two remotes'
-- handlers happened to finish last would win, so a weapon idle already
-- applied by Equip() could get silently stomped back to bare-handed —
-- exactly the reported "idle doesn't happen properly after respawn" bug.
-- Neither CharacterManager.Respawn nor the death/ragdoll path ever calls
-- ToolManager.Unequip, so the weapon's AnimationId already stamped on
-- these children survives the death->respawn cycle untouched — reading it
-- back here instead of the hardcoded default makes the final state correct
-- regardless of which remote's handler runs last.
local defaultAnimationScriptNames = {
	idle = "Idle",
	run = "Run",
	pullout = "PullOut",
}

function ReloadAnimationTracks()
	for name, defaultId in pairs(AnimSystem.defaultAnimations) do
		local id = defaultId
		local scriptChildName = defaultAnimationScriptNames[name]
		if scriptChildName then
			local animInstance = script:FindFirstChild(scriptChildName)
			if animInstance and animInstance.AnimationId ~= "" then
				id = animInstance.AnimationId
			end
		end
		LoadAnimation(name, id)
	end

	-- Failsafe visibility: idle/walk/run silently not playing after a respawn
	-- is exactly the reported symptom, and LoadAnimation() has no return value
	-- to signal failure. Warn loudly instead of leaving it to reproduce again.
	for _, name in ipairs({"idle", "walk", "run"}) do
		if not AnimSystem.Animations[name] then
			warn("[Animate] ReloadAnimationTracks: '" .. name .. "' track failed to load after respawn")
		end
	end
end

function Initialize()
	SetupStateObjectListeners()

	for name, id in pairs(AnimSystem.defaultAnimations) do
		LoadAnimation(name, id)
	end

	-- Set up emote buttons with proper ReplicatedStorage lookup
	for i, button in ipairs(EmoteWheelGUI.ImageLabel:GetChildren()) do
		if button:IsA("TextButton") then
			local buttonNumber = tonumber(button.Name)
			if buttonNumber then
				button.Activated:Connect(function()
					EmoteWheelButtonActivated(button)
				end)
				--setUpEmoteButton(buttonNumber)
			end
		end
	end

	updateLoop()

	AnimSystem.Ready = true
end

UIS.InputBegan:Connect(function(input, GPE)
	if GPE or not AnimSystem.Ready or AnimSystem.States.ForceAction then return end

	local keyCode = input.KeyCode
	if keyCode == Enum.KeyCode.W then
		-- Was hardcoded true, which stomped the Settings UI AutoRun toggle on
		-- every W press; only re-arm auto-run when the setting allows it
		AnimSystem.InputStates.autoRun = PlayerSettings.InputSettings.AutoRun ~= false
		AnimSystem.InputStates.w = true

		--print("Timing: ", AnimSystem.Timing.w2xTap - tick())
		if tick() - AnimSystem.Timing.w2xTap < .2 then
			AnimSystem.InputStates.w2xTap = true
		end
		AnimSystem.Timing.w2xTap = tick()
	elseif keyCode == Enum.KeyCode.A then
		AnimSystem.InputStates.a = true
	elseif keyCode == Enum.KeyCode.S then
		AnimSystem.InputStates.s = true
		AnimSystem.InputStates.autoRun = false
	elseif keyCode == Enum.KeyCode.D then
		AnimSystem.InputStates.d = true
	elseif keyCode == Enum.KeyCode.Space and humanoid.FloorMaterial ~= Enum.Material.Air then
		-- Ledge-jump boost (movement-overhaul task 6.10).
		--
		-- The ledge-CLIMB (mantle) that used to run ahead of this jump is
		-- currently disabled — see the MANTLE DISABLED note above detectLedge().
		-- With it gone this branch is a plain grounded jump again, plus the
		-- boost, so a Space press always jumps and is never consumed by a climb.
		AnimSystem.InputStates.space = true

		-- Scales with how deep the drop ahead falls, and only when moving
		-- forward off it. getLedgeJumpMultiplier() returns exactly 1 for an
		-- ordinary jump, so the multiply is a no-op then. Deferred a frame
		-- because Humanoid applies its own JumpPower impulse as it leaves the
		-- ground; multiplying before that lands would just get overwritten.
		local forwardMultiplier, heightMultiplier = getLedgeJumpMultiplier()
		if forwardMultiplier > 1 then
			local moveDirection = humanoid.MoveDirection

			-- Separate multipliers per axis (Direct Request: "make it go farther
			-- than high"). Forward carries the boost (up to 1.75x); height barely
			-- moves (up to 1.15x), so the arc stretches outward instead of
			-- popping the player upward.
			--
			-- Scale the kick by how far PAST 1x the forward multiplier is, not by
			-- the multiplier itself: multiplying the flat base directly made the
			-- kick all-or-nothing at the threshold (a 10.00-stud drop got nothing
			-- and a 10.01-stud drop got the entire 20-stud base, jumping distance
			-- 8.97 -> 20.19 studs across a hundredth of a stud), which breaks the
			-- no-felt-step-change rule the ramp exists to provide.
			local kickScale = (forwardMultiplier - 1) / (LEDGE_JUMP_MAX_FORWARD_MULTIPLIER - 1)
			local forwardKick = moveDirection * (LEDGE_JUMP_FORWARD_BASE * kickScale)

			-- Apply over the first few frames of the jump rather than in a single
			-- task.defer.
			--
			-- The single deferred write raced the engine and lost: this script
			-- does not perform the jump itself (the block that reads
			-- InputStates.space is commented out — the default control module
			-- reads Space directly), so Humanoid applies its own JumpPower
			-- impulse on its own schedule, which is NOT guaranteed to be before
			-- the deferred callback. When the write landed first, Humanoid's
			-- impulse overwrote Y a moment later and the boost silently vanished
			-- — the reported "ledge jumps aren't working at all".
			--
			-- Re-asserting each frame until the character is actually rising
			-- removes the ordering dependency entirely: whichever runs first, the
			-- boost ends up on top. Bounded by frame count AND by an explicit
			-- "already rising" exit so it can never fight a landing or a fling.
			task.spawn(function()
				for _ = 1, LEDGE_JUMP_APPLY_FRAMES do
					local vel = humanoidRootPart.AssemblyLinearVelocity
					-- Base the vertical component on JumpPower (a known constant)
					-- rather than on whatever Y happens to be this frame, so the
					-- result is identical regardless of when Humanoid's own
					-- impulse lands relative to this loop.
					humanoidRootPart.AssemblyLinearVelocity = Vector3.new(
						vel.X + forwardKick.X,
						math.max(vel.Y, humanoid.JumpPower * heightMultiplier),
						vel.Z + forwardKick.Z
					)
					RunService.Heartbeat:Wait()
					-- Stop as soon as we're clearly airborne and rising under the
					-- boost; re-applying past that point would flatten the arc.
					if humanoid.FloorMaterial == Enum.Material.Air
						and humanoidRootPart.AssemblyLinearVelocity.Y > 0 then
						break
					end
				end
			end)
		end
	elseif false and keyCode == Enum.KeyCode.Space and humanoid.FloorMaterial == Enum.Material.Air and tryWallJump() then
		-- WALL JUMP DISABLED (Direct Request, 2026-08-17) — pending further
		-- playtest feel/tuning. `false and` short-circuits this branch so a
		-- Space press always falls through to the airJumpAvailable branch (or
		-- a no-op) below, without deleting or restructuring any of the
		-- detection/launch code. To re-enable: delete `false and` from this
		-- condition. See openspec/changes/wall-jump/tasks.md section 6 for the
		-- remaining playtest/tuning work, and docs/docs/design/wall-jump.md
		-- for the full design writeup.
		--
		-- Wall jump (openspec/changes/wall-jump). Checked BEFORE the
		-- airJumpAvailable branch below (design.md Decision 1): a wall jump is
		-- spatially deliberate (the player chose to approach a wall and hold
		-- input into it), where the bonus air jump is a standing reward
		-- available regardless of position — if both are available in the same
		-- frame, the more specific input wins and the bonus jump stays banked
		-- for a later press instead of being silently consumed here.
		--
		-- tryWallJump() both decides eligibility AND performs the launch (it
		-- needs the wall hit it found to apply the velocity, so re-deriving it
		-- here would just repeat the raycast) — see its definition above
		-- detectWallAhead() for the full guard and launch logic.
	elseif keyCode == Enum.KeyCode.Space and humanoid.FloorMaterial == Enum.Material.Air and AnimSystem.States.airJumpAvailable then
		-- Bonus mid-air jump, earned by landing a dash-hit while airborne (see
		-- Dash()'s dash-hit branch). ChangeState + a direct velocity kick (not
		-- Humanoid.Jump, which the engine only honors from a grounded state) so
		-- this works purely from Freefall; the per-frame state-tracking loop
		-- below picks up the Jumping state on its own and plays the normal jump
		-- animation — no separate animation call needed here.
		-- Fixed ("I kinda float up, its not like a regular jump"): this used to
		-- keep re-pinning Y at a constant jumpVelocityY for a fresh hold window
		-- after launching, which held the character at a flat climb rate with
		-- no deceleration — a straight-line float, not the parabolic arc a real
		-- jump has. A normal jump is SUPPOSED to decay under gravity (that's
		-- what makes it look/feel like a jump); the no-fall hold only ever
		-- needed to cover the *waiting-to-jump* window before this point, not
		-- the jump itself. So: apply the launch velocity and let gravity take
		-- over immediately, same as any other jump.
		AnimSystem.States.airJumpAvailable = false
		local vel = humanoidRootPart.AssemblyLinearVelocity
		humanoidRootPart.AssemblyLinearVelocity = Vector3.new(vel.X, humanoid.JumpPower, vel.Z)
		humanoid:ChangeState(Enum.HumanoidStateType.Jumping)
	elseif keyCode == Enum.KeyCode.LeftControl then
		AnimSystem.InputStates.shift = true
		--elseif keyCode == Enum.KeyCode.LeftControl then
		--	AnimSystem.InputStates.ctrl = true	
	elseif keyCode == Enum.KeyCode.Q then
		--Dash Functionality
		Dash()
	elseif keyCode == Enum.KeyCode.B then
		--Gripping Functionality
		--elseif keyCode == Enum.KeyCode.LeftAlt then
		--	AnimSystem.States.shiftLock = not AnimSystem.States.shiftLock
		--elseif keyCode == PlayerSettings.InputSettings.Grip then
		--	GripEvent:FireServer()
		--	print("Grip: Sending to server")
		--elseif keyCode == PlayerSettings.InputSettings.PickUp then
		--	CarryEvent:FireServer()
		--	print("Carry: Sending to server")
	elseif keyCode == PlayerSettings.InputSettings.EmoteWheel then
		AnimSystem.Misc.EmoteWheelGUIActive = not AnimSystem.Misc.EmoteWheelGUIActive
		EmoteWheelGUIHandler(AnimSystem.Misc.EmoteWheelGUIActive)
	elseif AnimSystem.Misc.EmoteWheelGUIActive and (input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch) then

	end
end)

UIS.InputEnded:Connect(function(input, GPE)
	if GPE or not AnimSystem.Ready or AnimSystem.States.ForceAction then return end

	local keyCode = input.KeyCode

	if keyCode == Enum.KeyCode.W then
		AnimSystem.InputStates.w = false

		if AnimSystem.InputStates.w2xTap then
			AnimSystem.InputStates.w2xTap = false
		end

	elseif keyCode == Enum.KeyCode.A then
		AnimSystem.InputStates.a = false
	elseif keyCode == Enum.KeyCode.S then
		AnimSystem.InputStates.s = false
	elseif keyCode == Enum.KeyCode.D then
		AnimSystem.InputStates.d = false
	elseif keyCode == Enum.KeyCode.Space then
		AnimSystem.InputStates.space = false
	elseif keyCode == Enum.KeyCode.LeftControl then
		AnimSystem.InputStates.shift = false
		--elseif keyCode == Enum.KeyCode.LeftControl then
		--	AnimSystem.InputStates.ctrl = false
		--elseif keyCode == PlayerSettings.InputSettings.EmoteWheel then
		--	EmoteWheelGUIHandler(false)
	end
end)

-- Gamepad dash: Q has no console equivalent. The original dead binding below
-- used ButtonY, but that collides with GeneralTool.local.luau's EquipWeapon
-- binding (also ButtonY) — both would fire on the same press. ButtonL3 (left
-- stick click) isn't used by any gameplay action in this codebase.
local function handleDash(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		Dash()
	end
end

CAS:BindAction("Dash", handleDash, false, Enum.KeyCode.ButtonL3)

if isMobile then
	MobileUI:FindFirstChild("DashFrame").FrameBtn.MouseButton1Down:Connect(function()
		if not AnimSystem.Ready or AnimSystem.States.ForceAction then return end
		Dash()
	end)
end

Initialize()
--if not player.Character.AliveData.CameraWork.Value then


local MAX_SWAY_DEGREES = 5
local maxSway = math.rad(MAX_SWAY_DEGREES)

local RESPONSIVENESS = 3.5
local TENSION = 1.2

local currentSway = CFrame.identity
local previousSway = CFrame.identity 

local function updateCamera(deltaTime)
	-- Settings UI toggle: read live from the module (cached for the whole
	-- session, so the choice survives respawns while this script resets).
	-- Explicit == false so a missing key (older module copy) means ON, not off
	if PlayerSettings.InputSettings.CameraShake == false then return end

	local character = player.Character
	local hrp = character and character:FindFirstChild("HumanoidRootPart")
	if not player or not character or not hrp then return end

	local upperTorso = character:FindFirstChild("UpperTorso")
	local humanoid = character:FindFirstChild("Humanoid")

	local cameraWork = character:FindFirstChild("AliveData") and character.AliveData:FindFirstChild("CameraWork")
	if cameraWork and not cameraWork.Value then
		if not upperTorso then return end
		local waist = upperTorso:FindFirstChild("Waist")

		if waist and waist:IsA("Motor6D") then

			local speed = humanoidRootPart.AssemblyLinearVelocity.Magnitude

			-- 2. Create a Speed Multiplier
			-- Standard Roblox WalkSpeed is 16.
			-- If standing still (0), the multiplier is 1 (normal sway).
			-- If walking (16), the multiplier becomes 2 (double sway).
			-- If sprinting (32), the multiplier becomes 3 (triple sway).
			local speedMultiplier = 1 + (speed / 32)

			-- 3. Grab pure animation data
			local animCFrame = waist.Transform

			-- 4. Extract directional vectors
			local rawYaw = -animCFrame.LookVector.X
			local rawRoll = -animCFrame.RightVector.Y

			-- 5. Apply the Tension curve
			local curvedYaw = math.sign(rawYaw) * (math.abs(rawYaw) ^ TENSION)
			local curvedRoll = math.sign(rawRoll) * (math.abs(rawRoll) ^ TENSION)

			-- 6. Apply max sway AND multiply it by our new Speed Multiplier!
			local yawTarget = curvedYaw * (maxSway * math.abs(speedMultiplier) ^ TENSION / 3)
			local rollTarget = curvedRoll * (maxSway * math.abs(speedMultiplier) ^ TENSION / 3)

			-- 7. Set where the camera WANTS to be
			local targetSway = CFrame.fromOrientation(0, yawTarget, rollTarget)

			-- 8. Smoothly pull current sway toward the target
			local lerpSpeed = math.clamp(RESPONSIVENESS * (deltaTime * 60), 0, 1)
			currentSway = currentSway:Lerp(targetSway, lerpSpeed)

			-- 9. Calculate only the change in sway
			local deltaSway = previousSway:Inverse() * currentSway

			-- 10. Apply the change
			camera.CFrame = camera.CFrame * deltaSway

			-- 11. Update previousSway
			previousSway = currentSway
		end
	end
end

local isMobile = UIS.TouchEnabled and not UIS.MouseEnabled
local isConsole = UIS.GamepadEnabled and not UIS.KeyboardEnabled

-- Settings UI: AutoRun starts from the saved setting (PlayerSettings keeps the
-- current value across respawns); mobile/console always force it on since they
-- have no run key
AnimSystem.InputStates.autoRun = PlayerSettings.InputSettings.AutoRun or isMobile or isConsole

-- Live updates while this character is alive (CameraShake needs no handler
-- here; updateCamera reads the module value every frame)
UserSettingsBindable.Event:Connect(function(settingName, value)
	if settingName == "AutoRun" then
		AnimSystem.InputStates.autoRun = value or isMobile or isConsole
	end
end)

RunService:BindToRenderStep("TorsoCameraSway", Enum.RenderPriority.Camera.Value + 1, updateCamera)



-- CharacterManager.Respawn (an in-place reset, not a character reload) fires
-- CharacterHandlerEvent with "Respawn" — this used to listen on the wrong
-- RemoteEvent (PlayerRespawnEvent, which nothing server-side actually fires
-- on this path) so animation tracks never got reloaded after a respawn.
CharacterHandlerEvent.OnClientEvent:Connect(function(category)
	if category == "Respawn" then
		ReloadAnimationTracks()
	end
end)

--FinishedLoading.OnClientEvent:Connect(function(category)
--	if category == "Respawned" then
--		print("Animate Respawned")
--		Initialize()
--		RunService:BindToRenderStep("TorsoCameraSway", Enum.RenderPriority.Camera.Value + 1, updateCamera)
--		--print("Camera sway initialized for", player.Name)
--	end
--end)