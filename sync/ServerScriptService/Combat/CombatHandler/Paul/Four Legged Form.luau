-- Paul's Mode [E] — replaces Initial Strike while Fallen Nobel Mode is active.
--
-- Flow: all-fours rush -> acquire a target -> leap with both swords ->
--   catch  : grab-lock into a spin-cut finisher (dismemberment on kill)
--   whiff  : recovery slash, no lock, punishable
--
-- Whiff is the DEFAULT path and catch is the exception, deliberately: a denied
-- grab-lock (target already in someone else's cutscene) and "nobody in range"
-- then resolve through one already-exercised path. Writing catch as the default
-- inverts the risk — a missed denial branch strands a player in Cutscene, which
-- is unrecoverable without a respawn.
--
-- SCOPE: functionality pass. Three animations are live — Instigator (the all-fours
-- rush), InstigatorFallbackSlash (the whiff recovery) and TargetSpin (played on
-- the GRABBED victim during the spin-cut). None carry keyframe markers yet, so
-- stage transitions are still timed. Rush and whiff durations are matched to
-- their track lengths; the spin-cut beats are timed to READ against TargetSpin
-- (2.07s) rather than sliced to it. All four tracks are now authored —
-- InstigatorLeap (2.03s) plays from the start of the lunge and is cross-faded
-- out when the spin or whiff stage takes over.
-- See openspec/changes/paul-four-legged-form/design.md (D1).

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorAnimation : Animation = script.Instigator -- Movement
local InstigatorLeapAnimation : Animation = script.InstigatorLeap
local InstigatorFallbackSlash : Animation = script.InstigatorFallbackSlash
-- Played on the grabbed victim's own Animator (not Paul's) once the spin-cut's
-- cutscene lock is held. 2.07s, no loop, no markers.
local TargetSpinAnimation : Animation = script.TargetSpin

local FourLeggedForm = {}

local properties = {
	action = "Four Legged Form",
	category = "MeleeDefaults",
	ModuleName = "Sword God",
	FunctionName = "FourLeggedForm",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	forceDaze = false,
	damage = 20,
}

-- Durations are matched to the authored tracks (measured via
-- KeyframeSequenceProvider), not guessed: Instigator runs 2.35s and does NOT
-- loop, so a shorter rush would cut the gait off mid-stride; the fallback slash
-- runs 0.67s, so a shorter recovery would clip the swing. Speed/range are still
-- balance values and stay tunable (task 7.3).
local RUSH_DURATION = 2.35
local RUSH_SPEED = 55
local RUSH_WALKSPEED = 27
local ACQUIRE_RANGE = 12
local ACQUIRE_ANGLE = 45
local WHIFF_RECOVERY = 0.67

-- The rush must run this long before the acquisition cone is polled at all
-- (design D10). Without it, activating with someone already in range leaps on
-- frame one and the all-fours rush never visibly happens -- which is the whole
-- identity of the move. Makes activation range a real decision, not a free lunge.
local MIN_RUSH_BEFORE_LEAP = 0.5

-- Leap travel toward the acquired target. LEAP_DURATION is the TRAVEL window, not
-- the InstigatorLeap track length (2.03s) — the track is a full jump+swing+land
-- and the lunge only covers its opening; the track keeps playing through the
-- connect and is cross-faded out at the spin/whiff transition. Kept short and
-- tunable as a balance value (task 7.3).
local LEAP_SPEED = 90
local LEAP_DURATION = 0.35
local LEAP_CONNECT_RANGE = 7

-- Fallback slash hitbox. Slightly tighter than the acquisition cone on purpose:
-- anything inside ACQUIRE_RANGE should have been caught and taken the leap
-- instead, so this only rewards the case where someone closed in during the
-- recovery itself. A magnitude cone rather than a welded .Touched part keeps one
-- detection idiom in this file and leaves nothing for cleanup() to destroy.
local SLASH_RANGE = 10
local SLASH_ANGLE = 45

-- Spin-cut (group 5). Damage is dealt per beat rather than as one lump sum so it
-- stays visible hit-by-hit and reads correctly if the sequence is interrupted
-- (design D5). SPIN_BEATS * SPIN_BEAT_DAMAGE is the total; keep it below
-- Cleaving Dance's 80-120 [T] band since this is the [E] (design Open Q3).
local SPIN_BEATS = 5
local SPIN_BEAT_DAMAGE = 7        -- 5 x 14 = 70 total, inside the 60-80 proposal
local SPIN_BEAT_INTERVAL = 0.18    -- placeholder until the track carries markers
local SPIN_HOLD_OFFSET = CFrame.new(0, 0, -3.5) -- target pinned in front of Paul

-- The first spin beat lands this long after TargetSpin starts, so the damage
-- reads as the swords connecting on the spin rather than the instant the grab
-- locks. Beats 1-5 then run at SPIN_BEAT_INTERVAL, ending ~2.3s in — the
-- 2.07s track plays essentially in full underneath. Re-time onto a keyframe
-- marker if TargetSpin ever gets one.
local SPIN_WINDUP = 1.4

-- TryGrabLock's own safety net force-unlocks after this long. It must outlast
-- the whole grabbed sequence or the net fires mid-spin and releases a target we
-- are still animating. Spin runs SPIN_BEATS * SPIN_BEAT_INTERVAL (~0.9s); the
-- margin covers the release beat and any frame-time drift.
local GRAB_LOCK_TIMEOUT = 6
-- Fires partway through the 0.67s track so damage lands on the swing rather than
-- on the wind-up. Re-time against a keyframe marker if the track ever gets one.
local SLASH_HIT_AT = 0.25

-- Re-pressing [E] mid-rush signals "commit now" to the rush already in
-- flight. Every press invokes Activate fresh through CombatServer
-- .OnServerInvoke, so a second press has no other way to reach the first
-- call's locals — the SkillActive gate below would otherwise just refuse it.
-- A BoolValue parented to the character is the existing idiom for this kind
-- of cross-call signal (see Void Spear, Light Reversal); it self-cleans with
-- the character, and cleanup() destroys it on every terminal path so a stale
-- flag can never survive into the next rush.
local FORCE_LEAP_FLAG_NAME = "FourLeggedFormForceLeap"

function FourLeggedForm.Activate(character, data)
	local aliveData = character:FindFirstChild("AliveData")
	if not aliveData then return "No AliveData" end

	-- A second [E] press lands here while the first rush is still SkillActive.
	-- Set the force-leap flag and return — do NOT fall through into a second
	-- rush. If the flag isn't there yet (pressed before the rush loop reaches
	-- its setup below) or Paul is busy for any other reason, this is Busy.
	if aliveData.SkillActive.Value then
		local flag = character:FindFirstChild(FORCE_LEAP_FLAG_NAME)
		if flag then
			flag.Value = true
			return "Leap Forced"
		end
		return "Busy"
	end

	-- Activation gate. Refuse without mutating anything — a refusal must never
	-- leave collisions disabled or a state flag set.
	if aliveData.Cutscene.Value
		or aliveData.Ragdoll.Value
		or aliveData.Stun.Value
		or aliveData.Dazed.Value
		or aliveData.Dying.Value
	then
		return "Busy"
	end

	local humanoid = character:FindFirstChild("Humanoid")
	local hrp = character:FindFirstChild("HumanoidRootPart")
	if not humanoid or not hrp then return "No rig" end

	-- ==================== state ====================
	-- `caught` starts false and the whiff branch fires whenever it is still false
	-- at the end of the rush. Catch is the exception, never the assumption — see
	-- design D2. A denied grab-lock simply leaves this false and falls through to
	-- the same whiff path as "nobody was in range".
	local caught = false
	local acquired = nil
	-- Set ONLY after TryGrabLock succeeds. cleanup() keys the entire grab teardown
	-- off this being non-nil, so it must never be assigned optimistically.
	local grabbed = nil
	local grabWeld : WeldConstraint? = nil
	-- Loaded onto the victim's Animator only once the spin stage is entered with
	-- the lock held; cleanup() stops and destroys it on every terminal path.
	local targetSpinTrack : AnimationTrack? = nil
	local finished = false
	local originalWalkSpeed = humanoid.WalkSpeed
	local bodyVelocity : BodyVelocity? = nil
	local connections = {}

	local animator = humanoid:FindFirstChildOfClass("Animator")
	if not animator then return "No Animator" end

	local rushTrack : AnimationTrack = animator:LoadAnimation(InstigatorAnimation)
	local slashTrack : AnimationTrack = animator:LoadAnimation(InstigatorFallbackSlash)
	local leapAttackTrack : AnimationTrack = animator:LoadAnimation(InstigatorLeapAnimation)

	-- Parented AFTER the busy-gate above so a press that lands before this line
	-- correctly falls through to "Busy" rather than silently forcing a leap that
	-- has no rush to attach to yet.
	local forceLeapFlag = Instance.new("BoolValue")
	forceLeapFlag.Name = FORCE_LEAP_FLAG_NAME
	forceLeapFlag.Value = false
	forceLeapFlag.Parent = character

	-- ==================== cleanup ====================
	-- One idempotent teardown that every terminal path calls (design D8). Soul
	-- Piercer inlines its teardown separately per branch, which is four places to
	-- get right; a single missed clear there strands a player in Cutscene with no
	-- recovery but a respawn. Keeping it in one function is the whole point.
	local function cleanup(reason)
		if finished then return end
		finished = true

		for _, c in ipairs(connections) do
			if c.Connected then c:Disconnect() end
		end
		table.clear(connections)

		if bodyVelocity then
			bodyVelocity:Destroy()
			bodyVelocity = nil
		end

		-- Stop both tracks unconditionally. An interrupted ability (death, leave)
		-- must not leave Paul stuck in a rush pose after control returns.
		pcall(function() rushTrack:Stop(0.15) end)
		pcall(function() slashTrack:Stop(0.15) end)
		pcall(function() leapAttackTrack:Stop(0.15) end)
		-- Stop the victim's spin track too. An interrupted spin-cut (Paul dies,
		-- target leaves) must not leave them frozen in the spin pose after the
		-- weld drops and control returns.
		if targetSpinTrack then
			pcall(function() targetSpinTrack:Stop(0.15) end)
			pcall(function() targetSpinTrack:Destroy() end)
			targetSpinTrack = nil
		end

		-- Restore collisions unconditionally. Cheap when already restored, and
		-- skipping it on an unexpected path leaves the player permanently
		-- non-colliding with other entities.
		pcall(GripCarryRagdollManager.SetCharacterCollisions, character, true)

		-- ===== grab release =====
		-- Everything below is keyed off `grabbed` being non-nil, which only happens
		-- after TryGrabLock SUCCEEDED. A denied lock never reaches here with state
		-- to undo. Order matters: drop the weld first so the pair separates, then
		-- clear cutscene flags, then release the lock last -- releasing the lock
		-- while they are still welded would let a second attacker grab a target
		-- who is physically still attached to Paul.
		if grabWeld then
			if grabWeld.Parent then grabWeld:Destroy() end
			grabWeld = nil
		end

		if grabbed then
			pcall(GripCarryRagdollManager.SetCharacterCollisions, grabbed, true)

			local targetAlive = grabbed:FindFirstChild("AliveData")
			if targetAlive and targetAlive.Parent then
				targetAlive.Cutscene.Value = false
			end

			local targetHrp = grabbed:FindFirstChild("HumanoidRootPart")
			if targetHrp then targetHrp.Anchored = false end

			-- Restore the victim's AutoRotate — killed at spin start so the
			-- cinematic pose isn't fought by the Humanoid turning the rig.
			local targetHum = grabbed:FindFirstChild("Humanoid")
			if targetHum then targetHum.AutoRotate = true end

			-- Release BOTH sides of the lock. Passing the target here is what lets
			-- them be grabbed again immediately rather than waiting out
			-- TryGrabLock's 6s safety net.
			pcall(CombatManager.UnlockPlayers, character, grabbed)
			grabbed = nil
		else
			-- No grab was ever taken, but Paul may still be sitting in the technique
			-- queue from a denied attempt. Clearing his side is harmless when he was
			-- never queued and necessary when he was.
			pcall(CombatManager.UnlockPlayers, character, nil)
		end

		if aliveData and aliveData.Parent then
			aliveData.Cutscene.Value = false
		end
		hrp.Anchored = false
		if humanoid and humanoid.Parent then humanoid.AutoRotate = true end

		-- Destroy the force-leap flag on every terminal path. Leaving it parented
		-- past this rush would let a stray late press from THIS activation bleed
		-- into the next one and force-commit a rush the player never intended to
		-- skip.
		if forceLeapFlag and forceLeapFlag.Parent then
			forceLeapFlag:Destroy()
		end

		if humanoid and humanoid.Parent then
			humanoid.WalkSpeed = originalWalkSpeed
		end

		if aliveData and aliveData.Parent then
			aliveData.SkillActive.Value = false
			aliveData.ForceAction.Value = false
			aliveData.Dash.Value = false
		end

		print("[Four Legged Form] cleanup:", reason)
	end

	-- A mid-rush death or a character being removed must not leave physics or
	-- state behind. Bound here so they cover every stage that follows.
	--
	-- Death is signalled by AliveData.Dying, NOT Humanoid.Died. This game runs a
	-- custom downed/ragdoll system: setting Health to 0 sets Dying = true and
	-- leaves the character parented, so Humanoid.Died never fires and a binding
	-- to it is dead code. Verified live in both directions -- with the old
	-- Humanoid.Died binding, killing Paul mid-spin left the beat loop running and
	-- it kept damaging the target for two more beats after he was dead.
	local dyingValue = aliveData:FindFirstChild("Dying")
	if dyingValue then
		table.insert(connections, dyingValue.Changed:Connect(function(isDying)
			if isDying then cleanup("instigator died") end
		end))
	end
	table.insert(connections, character.AncestryChanged:Connect(function(_, parent)
		if not parent then cleanup("instigator removed") end
	end))

	-- ==================== stage transitions ====================
	-- Single funnel for stage changes. Animation is deferred, so this is driven
	-- by elapsed time for now; when real tracks land, only the CALLERS of advance
	-- change (marker signals instead of the rush loop), never the stage bodies.
	local function advance(stage)
		if finished then return end

		if stage == "leap" then
			-- Committed lunge at the acquired target.
			hbTypes.replicateToClient(character, properties, true, 2)

			-- Play the leap track from the START of the lunge so the jump animation
			-- covers the travel toward the target. It is 2.03s — far longer than the
			-- LEAP_DURATION travel window and longer than a close/fast catch's whole
			-- leap->connect->grab path — so it is deliberately left running into the
			-- spin: Paul's leap/land/recover motion overlaps the first ~1.5s of the
			-- victim's TargetSpin. Only the whiff branch and cleanup() Stop it; a
			-- fast catch would otherwise skip the leap entirely (measured live: the
			-- leap stage can be shorter than the track's own 0.1s fade-in).
			rushTrack:Stop(0.15)
			leapAttackTrack:Play(0.1)

			local leapStart = tick()
			while not finished and (tick() - leapStart) < LEAP_DURATION do
				if not acquired.Parent or not acquired:FindFirstChild("HumanoidRootPart") then
					break
				end
				-- Home on the target rather than a fixed heading, so a moving target
				-- is still reachable but a hard dodge can still break the lunge.
				local toTarget = (acquired.HumanoidRootPart.Position - hrp.Position)

				-- STOP ON ARRIVAL. Without this the leap runs its full duration at
				-- LEAP_SPEED regardless, so a lunge that STARTS close (a force-press
				-- at point blank, or a target that walked in) rockets straight past
				-- and ends ~50 studs beyond -- the arrival check below then fails and
				-- a clean connect resolves as a whiff. Measured before this guard:
				-- 4.4 studs at the press, 53.7 by the end of the window.
				if toTarget.Magnitude <= LEAP_CONNECT_RANGE then
					break
				end

				if toTarget.Magnitude > 0.1 and bodyVelocity then
					bodyVelocity.Velocity = toTarget.Unit * LEAP_SPEED
				end
				task.wait()
			end

			if finished then return end

			if bodyVelocity then
				bodyVelocity:Destroy()
				bodyVelocity = nil
			end

			-- Did the lunge actually arrive? A target that dodged out is a miss, and
			-- a miss is a whiff -- not a free grab.
			local stillThere = acquired.Parent
				and acquired:FindFirstChild("HumanoidRootPart")
				and acquired:FindFirstChild("Humanoid")
				and acquired.Humanoid.Health > 0
			local inReach = stillThere
				and (acquired.HumanoidRootPart.Position - hrp.Position).Magnitude <= LEAP_CONNECT_RANGE

			if not inReach then
				advance("whiff")
				return
			end

			-- Resolve the connect as a NORMAL attack (design D11). The report is
			-- checked before any grab is attempted: a parried, countered, blocked,
			-- dodged or i-framed leap must never become an unblockable execution.
			-- Note handleMeleeTaggedTarget returns nil on i-frame and friendly-fire,
			-- so nil is treated as "did not land", never as success.
			local report = CombatManager.handleMeleeTaggedTarget(character, acquired, properties)

			local defended = report == nil
				or report == "Parry"
				or report == "Counter"
				or report == "Block"
				or report == "Dodged"
				or report == "ForceDazed"

			print("[Four Legged Form] leap report:", tostring(report), "defended:", defended)

			if defended then
				-- Defended: Paul eats the recovery. No lock, no cutscene.
				advance("whiff")
				return
			end

			-- Landed clean. Try to take the grab lock BEFORE touching any cutscene
			-- state (design D4) -- this ordering is the single most important line in
			-- the file. Setting Cutscene first is what produces "player frozen
			-- forever" when two attackers converge on one target: the loser has
			-- already frozen someone they never won the right to hold.
			--
			-- Nothing has been mutated at this point, so a denial falls straight
			-- through to whiff -- the same already-exercised path as "nobody in
			-- range" (design D2).
			if not CombatManager.TryGrabLock(character, acquired, GRAB_LOCK_TIMEOUT) then
				print("[Four Legged Form] grab lock DENIED on", acquired.Name, "-- falling through to whiff")
				advance("whiff")
				return
			end

			caught = true
			grabbed = acquired
			print("[Four Legged Form] grab lock ACQUIRED on", acquired.Name)

			-- The existing Died/AncestryChanged bindings cover PAUL only. The target
			-- dying or leaving mid-spin is the mirror-image strand: Paul would finish
			-- his beats against a corpse while the target's own teardown never fires.
			-- Bound only now, because before the lock there is no target to release.
			local targetHumanoid = grabbed:FindFirstChild("Humanoid")
			if targetHumanoid then
				table.insert(connections, targetHumanoid.Died:Connect(function()
					-- NOT a cleanup: a lethal spin is the intended outcome and must be
					-- allowed to reach its finisher branch. Only a target dying with
					-- beats still to run is an interruption, and the spin loop's own
					-- Health check already breaks on that.
					print("[Four Legged Form] target died mid-sequence")
				end))
			end
			table.insert(connections, grabbed.AncestryChanged:Connect(function(_, parent)
				if not parent then cleanup("target removed mid-sequence") end
			end))

			advance("spin")
			return
		end

		if stage == "spin" then
			-- Only reachable with the grab lock already held (see the leap branch).
			local targetHrp = grabbed:FindFirstChild("HumanoidRootPart")
			local targetHumanoid = grabbed:FindFirstChild("Humanoid")
			if not targetHrp or not targetHumanoid then
				cleanup("target lost before spin")
				return
			end

			-- NOW it is safe to enter cutscene state on both -- the lock is held.
			aliveData.Cutscene.Value = true
			local targetAlive = grabbed:FindFirstChild("AliveData")
			if targetAlive then
				targetAlive.Cutscene.Value = true
			end

			-- Pin the target in front of Paul, then weld so the pair moves as one
			-- unit for the spin. Collisions off for both, matching Soul Piercer --
			-- two welded rigs colliding with each other jitter violently.
			if bodyVelocity then
				bodyVelocity:Destroy()
				bodyVelocity = nil
			end
			humanoid.WalkSpeed = 0
			-- Pin the victim SPIN_HOLD_OFFSET in front of Paul AND rotate them to
			-- face him (the extra 180) so the two cinematic tracks line up — they
			-- were authored face-to-face. Beat Down turns its target the same way.
			targetHrp.CFrame = hrp.CFrame * SPIN_HOLD_OFFSET * CFrame.Angles(0, math.pi, 0)

			pcall(GripCarryRagdollManager.SetCharacterCollisions, character, false, "NonCollideEntity")
			pcall(GripCarryRagdollManager.SetCharacterCollisions, grabbed, false, "NonCollideEntity")

			grabWeld = Instance.new("WeldConstraint")
			grabWeld.Name = "FourLeggedForm-TargetWeld"
			grabWeld.Part0 = hrp
			grabWeld.Part1 = targetHrp
			grabWeld.Parent = targetHrp

			-- Cinematic lock. The spin-cut tracks move both rigs a lot and neither
			-- player has control, so pin the pair in place: anchor Paul's HRP (the
			-- weld carries the target with it) and kill AutoRotate on both Humanoids
			-- so the animation's rotation isn't fought by the Humanoid re-facing.
			-- Same idiom as Beat Down / Back Step Stab. cleanup() reverses all of
			-- this on every terminal path (Anchored = false + AutoRotate = true on
			-- both). Anchor AFTER the weld and the CFrame pin above so physics
			-- can't replicate a stale mid-leap CFrame over the snap.
			hrp.Anchored = true
			humanoid.AutoRotate = false
			targetHumanoid.AutoRotate = false

			rushTrack:Stop(0.15)
			-- leapAttackTrack is NOT stopped here — it is left to play out under the
			-- victim's spin (see the leap branch). cleanup() stops it on release.

			-- Spin-cut animation plays on the VICTIM's own Animator (matching Beat
			-- Down's script.Target idiom), not Paul's — Paul holds his rush end pose.
			-- Loaded here rather than at grab time so a denied lock never loads a
			-- track that then needs tearing down.
			local targetAnimator = targetHumanoid:FindFirstChildOfClass("Animator")
			if targetAnimator then
				targetSpinTrack = targetAnimator:LoadAnimation(TargetSpinAnimation)
				targetSpinTrack:Play(0.1)
			end

			hbTypes.replicateToClient(character, properties, true, 3)

			-- Per-beat damage (design D5) rather than one lump sum, so the damage
			-- stays visible hit-by-hit and a mid-spin interrupt has already dealt
			-- exactly the beats that actually landed.
			local beatProps = table.clone(properties)
			beatProps.damage = SPIN_BEAT_DAMAGE

			-- Wind-up: hold before the first beat so the damage lands on the spin,
			-- not on the grab. Bail if the sequence is torn down during the wait.
			task.wait(SPIN_WINDUP)
			if finished then return end
			if not grabbed.Parent or targetHumanoid.Health <= 0 then
				cleanup("target lost during spin wind-up")
				return
			end

			for beat = 1, SPIN_BEATS do
				task.wait(SPIN_BEAT_INTERVAL)
				if finished then return end
				if not grabbed.Parent or targetHumanoid.Health <= 0 then break end

				-- Paul dying mid-spin must stop the cutting immediately. cleanup()
				-- sets `finished` and the check above catches it, but only on the
				-- NEXT iteration -- so re-check the instigator here too rather than
				-- landing one more beat from a corpse.
				if not character.Parent or humanoid.Health <= 0 or aliveData.Dying.Value then
					break
				end

				CombatManager.handleMeleeTaggedTarget(character, grabbed, beatProps)
			end

			if finished then return end

			-- Lethal branch (design D6). Decapitation is PRESENTATION ONLY: dispatch
			-- it to clients and let the target continue through the normal death and
			-- respawn pipeline untouched. Nothing here severs anything server-side --
			-- server-side VFX violates the project rule, and touching the death path
			-- would mean a bug in the finisher's visuals could break respawning.
			local lethal = targetHumanoid.Health <= 0
			if lethal then
				local finisherProps = table.clone(properties)
				finisherProps.character = character
				finisherProps.target = grabbed
				hbTypes.replicateToClient(character, finisherProps, true, 5)
				print("[Four Legged Form] LETHAL -- decapitation presentation dispatched for", grabbed.Name)
			end

			cleanup(lethal and "spin ended (lethal)" or "spin ended")
			return
		end

		if stage == "whiff" then
			-- Recovery slash. Deliberately punishable: Paul is locked in
			-- ForceAction with no i-frames for the recovery window.
			if bodyVelocity then
				bodyVelocity:Destroy()
				bodyVelocity = nil
			end
			humanoid.WalkSpeed = 0

			-- Cross-fade out of the rush gait / leap track so the slash reads as a
			-- follow-through rather than a hard pose snap.
			rushTrack:Stop(0.15)
			leapAttackTrack:Stop(0.15)
			slashTrack:Play(0.1)
			hbTypes.replicateToClient(character, properties, true, 4)

			-- The slash connects on the swing, not on activation.
			task.wait(SLASH_HIT_AT)
			if finished then return end

			local targets = hbTypes.magnitudeCheck(character, {
				range = SLASH_RANGE,
				angle = SLASH_ANGLE,
				targetUser = false,
			}, "AOE")

			if targets and #targets > 0 then
				-- handleMeleeTaggedAOE resolves block/parry/counter/i-frames itself,
				-- so a slash into a blocking opponent is correctly punished rather
				-- than silently connecting.
				CombatManager.handleMeleeTaggedAOE(character, targets, properties)
			end

			task.wait(WHIFF_RECOVERY - SLASH_HIT_AT)
			cleanup("whiff recovery ended")
		end
	end

	-- ==================== rush ====================
	aliveData.SkillActive.Value = true
	aliveData.ForceAction.Value = true
	aliveData.Dash.Value = true

	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
	humanoid.WalkSpeed = RUSH_WALKSPEED
	rushTrack:Play(0.1)
	hbTypes.replicateToClient(character, properties, true, 1)

	bodyVelocity = Instance.new("BodyVelocity")
	bodyVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
	bodyVelocity.Velocity = hrp.CFrame.LookVector * RUSH_SPEED
	bodyVelocity.Parent = hrp

	local startTime = tick()
	while not finished and (tick() - startTime) < RUSH_DURATION do
		if not character.Parent or humanoid.Health <= 0 then
			cleanup("character lost mid-rush")
			return "Interrupted"
		end

		-- Steer with the character's current facing so the rush tracks where the
		-- player is aiming, rather than committing to the activation heading.
		if bodyVelocity then
			bodyVelocity.Velocity = hrp.CFrame.LookVector * RUSH_SPEED
		end

		-- Acquisition is gated behind a minimum rush (design D10) so the gait
		-- always reads before any leap can fire.
		if (tick() - startTime) >= MIN_RUSH_BEFORE_LEAP then
			-- Polled acquisition rather than a welded .Touched hitbox (design D3): at
			-- rush speed a Touched part can tunnel past a target between frames.
			-- "Target" returns the CLOSEST match and already skips anyone in Cutscene.
			local target = hbTypes.magnitudeCheck(character, {
				range = ACQUIRE_RANGE,
				angle = ACQUIRE_ANGLE,
				targetUser = false,
			}, "Target")

			if target then
				acquired = target
				break
			end
		end

		-- Player-forced commit: a second [E] press sets this flag from a SEPARATE
		-- Activate call (see the SkillActive branch above). Re-check the cone
		-- right now rather than trusting `acquired`, since a force-press can land
		-- before MIN_RUSH_BEFORE_LEAP has elapsed or before auto-acquire has run
		-- this frame. If nothing is there, the press is a deliberate no-op: the
		-- rush continues rather than leaping at empty air, per the chosen design
		-- (auto-catch stays live; force-press only ever commits to a REAL target).
		if forceLeapFlag.Value and not acquired then
			local target = hbTypes.magnitudeCheck(character, {
				range = ACQUIRE_RANGE,
				angle = ACQUIRE_ANGLE,
				targetUser = false,
			}, "Target")

			if target then
				acquired = target
			else
				forceLeapFlag.Value = false -- consumed as a no-op; allow another press to try again
			end
		end

		if acquired then break end

		task.wait()
	end

	if finished then return "Interrupted" end

	if acquired then
		advance("leap")
	else
		advance("whiff")
	end
	return "Success"
end

return FourLeggedForm
