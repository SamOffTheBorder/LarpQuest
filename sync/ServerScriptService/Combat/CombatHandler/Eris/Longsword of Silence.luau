local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local FootSteps = require(RS.Modules.Index.Footsteps)

local FootPrints = RS.Assets.Footprints

local LongswordOfSilenceDashAnimation = script.InstigatorDash
local LongswordOfSilenceRunAnimation = script.InstigatorRun
local LongswordOfSilenceAbortAnimation = script.InstigatorAbort
local LongswordOfSilenceAnimation = script.Instigator
local LongswordOfSilenceTargetAnimation = script.Target
local LongswordOfSilenceChargeAnimation = script.InstigatorCharge

local hbPart = Instance.new("Part")
hbPart.Name = "LongswordOfSilenceHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(4, 6, 4)

local dashDuration = .5
local dashSpeed = 175

local properties = {
	action = "Longsword of Silence",
	category = false,
	ModuleName = "Sword God",
	FunctionName = "LongswordOfSilence",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	damage = 32.5
}

local propertiesCheck = {
	action = "Longsword of Silence",
	category = false,
	ModuleName = "Sword God",
	FunctionName = "LongswordOfSilence",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	damage = 0
}

local LongswordOfSilence = {}

function PlayFootstepSound(foot, material)
	if not foot then return end
	local sounds = FootSteps.sounds[material]
	if not sounds then print("No Sounds") return end
	local random = Random.new()
	local soundId = sounds[random:NextInteger(1, #sounds)]
	if soundId then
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

function OnFootStep(character, side)
	local foot = character:FindFirstChild(side)
	local floorMaterial = character.Humanoid.FloorMaterial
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

function LongswordOfSilence.Activate(character)
	character.AliveData.SkillActive.Value = true
	CombatManager.TechniqueQueueMod(character, true)

	local instigatorDashTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(LongswordOfSilenceDashAnimation)
	local instigatorRunTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(LongswordOfSilenceRunAnimation)
	local instigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(LongswordOfSilenceAnimation)
	local instigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(LongswordOfSilenceChargeAnimation)
	local characterPlayer = Players:GetPlayerFromCharacter(character)

	local bodyVelocity = Instance.new("BodyVelocity")
	local bodyVelocity2

	local function stopMovement()
		if bodyVelocity then
			bodyVelocity.MaxForce = Vector3.zero
			bodyVelocity:Destroy()
			bodyVelocity = nil
		end
		if bodyVelocity2 then
			bodyVelocity2.MaxForce = Vector3.zero
			bodyVelocity2:Destroy()
			bodyVelocity2 = nil
		end
		character.HumanoidRootPart.AssemblyLinearVelocity = Vector3.zero
	end

	instigatorRunTrack:GetMarkerReachedSignal("FootStep"):Connect(function(marker)
		OnFootStep(character, marker)
	end)

	local markerReached = Instance.new("BindableEvent")

	local connection
	connection = instigatorChargeTrack:GetMarkerReachedSignal("Attack"):Connect(function(marker)
		if marker == "Start" then
			--Continue
			markerReached:Fire()

			instigatorRunTrack:Play()
			instigatorDashTrack:Play()
			instigatorRunTrack:AdjustSpeed(1.6)
			connection:Disconnect()
		end
	end)

	character.AliveData.Cutscene.Value = true

	instigatorChargeTrack:Play()

	hbTypes.replicateToClient(character, properties, false, -1)

	markerReached.Event:Wait()
	markerReached:Destroy()

	character.AliveData.Cutscene.Value = false

	character.AliveData.ForceAction.Value = true

	--==========Charge State==========--

	--AttachHB
	--local newProps = propertiesFirstHit
	--newProps.status = 1
	hbTypes.replicateToClient(character, properties, false, 0)

	local hb = hbPart:Clone()
	hb.Parent = workspace.FX
	hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -2)

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = character.HumanoidRootPart
	weld.Part1 = hb
	weld.Name = "LongswordOfSilenceHBWeld"
	weld.Parent = character.HumanoidRootPart

	local hbDestroyed = false
	local targetHit = false

	local connection

	hb.Destroying:Connect(function()
		if connection then connection:Disconnect() end
		hbDestroyed = true
		--if ActionDone then return end
		CombatManager.TechniqueQueueMod(character, false)
		character.AliveData.SkillActive.Value = false
		character.AliveData.ForceAction.Value = false

		local instigatorAbortTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(LongswordOfSilenceAbortAnimation)
		instigatorAbortTrack:Play()

		Debris:AddItem(instigatorAbortTrack, 3)

		task.wait(.25)

		instigatorRunTrack:Stop(); instigatorDashTrack:Stop()
		Debris:AddItem(instigatorRunTrack, 2); Debris:AddItem(instigatorDashTrack, 2)
		hbTypes.replicateToClient(character, properties, true, 1)

		if targetHit then return end
		--========== v Abort v ==========--
		if bodyVelocity then
			bodyVelocity:Destroy()
		end

		local bodyVelocity3 = Instance.new("BodyVelocity")
		bodyVelocity3.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		bodyVelocity3.Parent = character.HumanoidRootPart

		local startTime = tick()
		local elapsed = 0

		while elapsed < .4 do
			elapsed = tick() - startTime
			local t = elapsed / dashDuration

			-- (1 - t)^4 creates a very fast initial slowdown that lingers slightly at the end
			local speed = math.pow(1 - t, 4) * dashSpeed

			bodyVelocity3.Velocity = character.HumanoidRootPart.CFrame.LookVector * speed
			task.wait()
		end

		bodyVelocity3:Destroy()

	end)

	local target
	local function onHit(potentialTarget)
		if targetHit then return end
		local targetHumanoidRootPart = potentialTarget:FindFirstChild("HumanoidRootPart")

		if not targetHumanoidRootPart then return end

		if not CombatManager.TryGrabLock(character, potentialTarget) then
			hb:Destroy()
			return -- CombatManager says no! One of these players was just grabbed.
		end

		targetHit = true
		connection:Disconnect()
		hb:Destroy()
		target = potentialTarget
		stopMovement()
		hbDestroyed = true -- Set this immediately!
		--if bodyVelocity2 then
		--	--bodyVelocity2.Velocity = 0
		--	bodyVelocity:Destroy()
		--	bodyVelocity2:Destroy()
		--	print("LSOS Body")
		--end
		if bodyVelocity then bodyVelocity:Destroy() end
		if bodyVelocity2 then bodyVelocity2:Destroy() end

		--character.HumanoidRootPart.Velocity = Vector3.zero

		hbDestroyed = true
		local report = CombatManager.handleMeleeTaggedTarget(character, target, propertiesCheck)
		if report ~= "Parry" and report ~= "Counter" and not character.AliveData.Stun.Value and not character.AliveData.Cutscene.Value then
			targetHit = true
			local targetTrack : AnimationTrack = target.Humanoid.Animator:LoadAnimation(LongswordOfSilenceTargetAnimation)

			target.AliveData.Stun.Value = true
			character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = true, true
			character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = false, false

			--GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity"); GripCarryRagdollManager.SetCharacterCollisions(target, false, "NonCollideEntity"); 

			--task.wait(.1)

			instigatorTrack:Play(); targetTrack:Play()

			GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity"); GripCarryRagdollManager.SetCharacterCollisions(target, false, "NonCollideEntity"); 

			--character.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame * CFrame.Angles(math.rad(0), math.rad(180), math.rad(0))
			--target.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, 4) * CFrame.Angles(math.rad(0), math.rad(0), math.rad(0))
			--character.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame
			--local weld = Instance.new("Weld")
			--weld.Parent = target.HumanoidRootPart
			--weld.Part0 = character.HumanoidRootPart; weld.Part1 = target.HumanoidRootPart;
			--weld:Destroy()

			--target.HumanoidRootPart.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -12.5) * CFrame.Angles(math.rad(0), math.rad(180), math.rad(0))

			local charLook = character.HumanoidRootPart.CFrame.LookVector
			local flatLookVector = Vector3.new(charLook.X, 0, charLook.Z).Unit 

			-- The direction the target should look (Opposite to you)
			local direction = -flatLookVector 

			local targetPosition = target.HumanoidRootPart.Position

			-- 2. Pivot the Target
			-- Create a CFrame at their position, looking in the flat direction
			local newTargetCFrame = CFrame.lookAt(targetPosition, targetPosition + direction)
			target:PivotTo(newTargetCFrame + Vector3.new(0, -1.75, 0))

			-- 3. Snap the Character
			-- Position relative to the target's corrected, upright CFrame
			local snapOffset = CFrame.new(0, -1.75, -4.75) * CFrame.Angles(0, math.rad(180), 0)
			character:PivotTo(newTargetCFrame * snapOffset)

			character.HumanoidRootPart.Anchored, target.HumanoidRootPart.Anchored = true, true

			local newProps = table.clone(properties)
			newProps.target = target

			local Sever
			if target.Humanoid.Health - properties.damage < 0 then
				Sever = true
				newProps.killed = true
			end

			hbTypes.replicateToClient(character, newProps, true, 2)

			weld:Destroy()

			instigatorTrack.Ended:Connect(function()

				if Sever then
					-- Flag the torso as severed BEFORE the killing damage lands, so the
					-- death ragdoll skips creating the Waist constraint that would
					-- otherwise hold the two halves together
					GripCarryRagdollManager.SeverTorso(target, false)
				end

				character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = true, true
				-- Unanchor BEFORE the killing damage lands: the death ragdoll it
				-- triggers can only take network ownership of an unanchored root,
				-- and without server ownership players never ragdoll/sever
				character.HumanoidRootPart.Anchored, target.HumanoidRootPart.Anchored = false, false

				CombatManager.handleMeleeTaggedTarget(character, target, properties)

				GripCarryRagdollManager.SetCharacterCollisions(character, true); GripCarryRagdollManager.SetCharacterCollisions(target, true);
				character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = false, false
				target.AliveData.Stun.Value = false

				--GripCarryRagdollManager.setUpRagdollTrue(target)


				-- (Sever flag is already set above, before the damage; on kills the death
				-- handler has already ragdolled the target and this call is a safe no-op)
				GripCarryRagdollManager.setUpRagdollTrue(target)

				-- The severed upper half becomes its own assembly whose ownership
				-- reverts to auto; the server must own BOTH halves or the fling
				-- velocities below never simulate on player victims
				pcall(function()
					target.UpperTorso:SetNetworkOwner(nil)
					target.LowerTorso:SetNetworkOwner(nil)
				end)

				hbTypes.replicateToClient(character, newProps, true, 3)

				local lookVector = character.HumanoidRootPart.CFrame.LookVector

				local bodyVelocity4 = Instance.new("BodyVelocity")
				bodyVelocity4.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
				bodyVelocity4.Parent = target.UpperTorso

				local bodyVelocity42 = Instance.new("BodyVelocity")
				bodyVelocity42.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
				bodyVelocity42.Parent = target.LowerTorso

				target.AliveData.WallBounce.Value = true

				local startTime = tick()
				local elapsed = 0

				GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
				task.spawn(function()
					while elapsed < .25 do
						elapsed = tick() - startTime
						local t = elapsed / 2
						local speed = 100 * (1 - t) * (1 - t) + 5
						bodyVelocity42.Velocity = Vector3.new(speed, speed, speed) * lookVector
						task.wait()
					end

					bodyVelocity42:Destroy()
				end)

				while elapsed < .5 do
					elapsed = tick() - startTime
					local t = elapsed / 2
					local speed = 100 * (1 - t) * (1 - t) + 5
					bodyVelocity4.Velocity = Vector3.new(speed, speed, speed) * lookVector
					task.wait()
				end

				GripCarryRagdollManager.SetCharacterCollisions(character, true)
				bodyVelocity4:Destroy()
				target.AliveData.WallBounce.Value = false

				task.wait(3)

				CombatManager.UnlockPlayers(character, target)
				if not Sever then
					GripCarryRagdollManager.setUpRagdollFalse(target)
				end

				instigatorTrack:Stop(); targetTrack:Stop()
				Debris:AddItem(instigatorTrack, 2); Debris:AddItem(targetTrack, 2)

				character.AliveData.SkillActive.Value = false
				character.AliveData.ForceAction.Value = false
			end)
		else
			hb:Destroy()
			CombatManager.TechniqueQueueMod(character, false)

			CombatManager.UnlockPlayers(character, potentialTarget)
		end
	end

	connection = hb.Touched:Connect(function(part)
		onHit(part.Parent)
	end)

	Debris:AddItem(hb, 5)

	--========== v Dash v ==========--
	character.AliveData.Dash.Value = true

	bodyVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
	bodyVelocity.Parent = character.HumanoidRootPart

	local startTime = tick()
	local elapsed = 0
	--instigatorRunTrack:Play()
	--instigatorDashTrack:Play()
	--instigatorRunTrack:AdjustSpeed(1.6)

	local rayParams = RaycastParams.new()
	rayParams.FilterType = Enum.RaycastFilterType.Exclude
	rayParams.FilterDescendantsInstances = {character, workspace.FX}

	--character.HumanoidRootPart.Bottom.Dust:Emit(30)
	character.UpperTorso.Bottom.Dust:Emit(30)
	while elapsed < dashDuration and bodyVelocity do
		elapsed = tick() - startTime
		local t = elapsed / dashDuration
		local speed = dashSpeed * (1 - t) * (1 - t) + 5

		local result = workspace:Raycast(character.HumanoidRootPart.Position, character.HumanoidRootPart.CFrame.LookVector * 6, rayParams)
		if result and result.Instance then 
			onHit(result.Instance.Parent) 
		end

		if targetHit then break end

		if bodyVelocity and bodyVelocity.Parent then
			bodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * speed
		end
		task.wait()
	end

	--Clean up
	if bodyVelocity then
		bodyVelocity:Destroy()
		bodyVelocity = nil -- This ensures the while loop stops
	end

	character.AliveData.Dash.Value = false

	--========== v ForceRun v ==========--
	character.Humanoid.WalkSpeed = 42

	bodyVelocity2 = Instance.new("BodyVelocity")
	bodyVelocity2.MaxForce = Vector3.new(math.huge, 0, math.huge)
	bodyVelocity2.Parent = character.HumanoidRootPart

	--repeat --Force Run
	--	if hbDestroyed then break end -- Exit immediately if hit or timed out
	--	task.wait()
	--	if bodyVelocity2 and bodyVelocity2.Parent then
	--		bodyVelocity2.Velocity = character.HumanoidRootPart.CFrame.LookVector * 42
	--	end
	--until hbDestroyed

	while not targetHit and not hbDestroyed do -- Force Run
		local result = workspace:Raycast(character.HumanoidRootPart.Position, character.HumanoidRootPart.CFrame.LookVector * 6, rayParams)
		if result and result.Instance then 
			onHit(result.Instance.Parent) 
		end

		if targetHit then break end

		if bodyVelocity2 and bodyVelocity2.Parent then
			bodyVelocity2.Velocity = character.HumanoidRootPart.CFrame.LookVector * 42
		end
		task.wait()
	end

	if bodyVelocity2 then
		bodyVelocity2:Destroy()
	end
	--bodyVelocity2:Destroy()
end

return LongswordOfSilence
