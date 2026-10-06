local CollectionService = game:GetService("CollectionService")
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")

local Assets = RS.Assets
local MagicAssets = Assets.Magic
local EarthAssets = MagicAssets.Earth

local VFX = {
	pillar = EarthAssets.EarthLance,
	ClusterSpike = EarthAssets.ClusterSpike,
	Spike = EarthAssets.Spike,
}

local properties = {
	action = "EarthLance",
	category = "Earth",
	ModuleName = "Earth",
	FunctionName = "EarthLance",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	damage = 30,
	attackType = "AOE",
}

local MAX_DIST = 100
local LIFT_RADIUS = 8 -- Distance to check if character should be lifted
local minRadius = 6
local maxRadius = 12

local EarthLance = {}

local function spawnLanceEffects(character)
	
end

function EarthLance.Activate(character, data)
	character.AliveData.SkillActive.Value = true

	--Animations
	
	-- Compute base position from mouse
	local mousePos = data.mouseCFrame
	local charPos = character.HumanoidRootPart.Position
	local direction = Vector3.new(mousePos.X, 0, mousePos.Z) - Vector3.new(charPos.X, 0, charPos.Z)
	direction = direction.Unit
	local distance = math.min((mousePos - charPos).Magnitude, MAX_DIST)
	local targetPos = charPos + (direction * distance)

	-- Raycast to ground
	local rayOrigin = targetPos + Vector3.new(0, 50, 0) -- start above
	local rayDirection = Vector3.new(0, -500, 0) -- cast downward

	local raycastParams = RaycastParams.new()
	raycastParams.FilterType = Enum.RaycastFilterType.Exclude
	raycastParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}

	local raycastResult = workspace:Raycast(rayOrigin, rayDirection, raycastParams)
	if raycastResult then
		targetPos = raycastResult.Position
		print("RAYCAST RESULT")
	end
	
	local tabs = table.clone(properties)
	tabs.position = targetPos
	hbTypes.replicateToClient(character, tabs, true, 0)
	
	task.wait(.4)
	
	-- Check if character is within lift radius
	local horizontalDistance = (Vector3.new(charPos.X, 0, charPos.Z) - Vector3.new(targetPos.X, 0, targetPos.Z)).Magnitude
	local shouldLiftCharacter = horizontalDistance <= LIFT_RADIUS
	
	local EarthLanceClone = VFX.pillar:Clone()
	EarthLanceClone.Name = character.Name .. "_EarthLancePillarVFX"
	EarthLanceClone.Parent = workspace.FX
	
	EarthLanceClone.CFrame = CFrame.new(targetPos) * CFrame.new(0, -30, 0)
	
	-- Weld character to platform if within range
	
	local weld = nil
	if shouldLiftCharacter and EarthLanceClone:FindFirstChild("Platform") then
		print("Welding character to platform")
		-- Disable character controls during lift
		character.AliveData.Cutscene.Value = true
		character.AliveData.ForceAction.Value = true
		
		-- Create weld
		weld = Instance.new("Weld")
		weld.Name = "EarthLanceLiftWeld"
		weld.Part0 = EarthLanceClone.Platform
		weld.Part1 = character.HumanoidRootPart
		weld.C0 = CFrame.new(-2.25, 0, 0) * CFrame.Angles(0, 0, math.rad(90)) -- Move up 3 studs and rotate 90 degrees
		weld.Parent = character.HumanoidRootPart
		
		---- Position character on top of platform
		--local platformTop = EarthLanceClone.Platform.Position.Y + (EarthLanceClone.Platform.Size.Y / 2)
		--local characterBottom = character.HumanoidRootPart.Position.Y - (character.HumanoidRootPart.Size.Y / 2)
		--local yOffset = platformTop - characterBottom -- Small offset to sit on top

		--character.HumanoidRootPart.CFrame = CFrame.new(
		--	EarthLanceClone.Platform.Position.X,
		--	character.HumanoidRootPart.Position.Y + yOffset,
		--	EarthLanceClone.Platform.Position.Z
		--)
	end
	
	local tabs = table.clone(properties)
	tabs.position = targetPos
	hbTypes.replicateToClient(character, tabs, true)
	
	-- Create tween to move up by 24 studs
	local tweenInfo = TweenInfo.new(
		2, -- Duration (1.5 seconds)
		Enum.EasingStyle.Quint, -- Easing style
		Enum.EasingDirection.Out, -- Easing direction
		0, -- Repeat count
		false, -- Reverses
		0 -- Delay
	)
	print("EARTH LANCE: ", EarthLanceClone)
	-- Calculate target position (24 studs higher)
	local targetCFrame = CFrame.new(targetPos) * CFrame.new(0, 10, 0) -- -30 + 24 = -6

	-- Create and play the tween
	local riseTween = TS:Create(EarthLanceClone, tweenInfo, {CFrame = targetCFrame})
	riseTween:Play()
	
	-- Spawn cluster spikes and spikes around the target area
	
	task.spawn(function()
		task.wait(.125)
		local spikeCount = math.random(25, 35) -- Random number of spikes

		for i = 1, spikeCount do
			-- Random angle and distance
			local angle = math.random() * math.pi * 2
			local distance = math.random(minRadius * 100, maxRadius * 100) / 100

			-- Calculate spawn position
			local offset = Vector3.new(
				math.cos(angle) * distance,
				0,
				math.sin(angle) * distance
			)
			local spikePos = targetPos + offset

			-- Raycast to find ground for spike
			local spikeRayOrigin = spikePos + Vector3.new(0, 20, 0)
			local spikeRayDirection = Vector3.new(0, -50, 0)
			local spikeRayParams = RaycastParams.new()
			spikeRayParams.FilterType = Enum.RaycastFilterType.Exclude
			spikeRayParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}

			local spikeRayResult = workspace:Raycast(spikeRayOrigin, spikeRayDirection, spikeRayParams)
			if spikeRayResult then
				spikePos = spikeRayResult.Position + Vector3.new(0, math.random(2,5), 0)

				-- Randomly choose between ClusterSpike and Spike (70% Spike, 30% ClusterSpike)
				local spikeVFX = math.random() > 0.3 and VFX.Spike:Clone() or VFX.ClusterSpike:Clone()

				-- Random scale for variety
				local scale = math.random(80, 160) / 100
				spikeVFX.Size = spikeVFX.Size * scale

				-- Position underground initially
				spikeVFX.CFrame = CFrame.new(spikePos) * CFrame.new(0, -spikeVFX.Size.Y, 0) * CFrame.Angles(0, math.rad(math.random(0, 360)), 0)
				spikeVFX.Parent = workspace.FX

				-- Delayed spawn for wave effect
				task.wait(math.random(0, 2) / 100)

				-- Rise up animation - quick spike up
				local spikeRiseTween = TS:Create(
					spikeVFX,
					TweenInfo.new(math.random(2.5, 5) / 100, Enum.EasingStyle.Linear, Enum.EasingDirection.Out),
					{CFrame = CFrame.new(spikePos) * CFrame.Angles(0, math.rad(math.random(0, 360)), 0)}
				)
				spikeRiseTween:Play()

				-- Stay for 10 seconds then dissipate
				task.spawn(function()
					task.wait(math.random(14,16))
					hbTypes.replicateToClient(character, tabs, false, 1)
					-- Fade out by sinking back down
					local dissipate = TS:Create(
						spikeVFX,
						TweenInfo.new(math.random(1, 2), Enum.EasingStyle.Quad, Enum.EasingDirection.In),
						{CFrame = CFrame.new(spikePos) * CFrame.new(0, -spikeVFX.Size.Y, 0) * CFrame.Angles(0, math.rad(math.random(0, 360)), 0)}
					)
					dissipate:Play()
				end)

				-- Cleanup
				Debris:AddItem(spikeVFX, 20)
			end
		end
	end)
	
	-------------
	-- Check for targets in the spike area and apply knockback
	local targetsInArea = hbTypes.magnitudeCheck(
		character,
		{range = maxRadius, angle = 180, fullAOE = true},
		"AOE",
		targetPos
	)

	-- Apply knockback to all targets except the caster
	for _, target in ipairs(targetsInArea) do
		if target ~= character and target:FindFirstChild("HumanoidRootPart") then
			-- Calculate knockback direction (away from center)
			local knockbackDirection = (target.HumanoidRootPart.Position - targetPos).Unit

			-- Create knockback force
			local bodyVelocity = Instance.new("BodyVelocity")
			bodyVelocity.Velocity = knockbackDirection * 125 + Vector3.new(0, 5, 0) -- Horizontal push + upward lift
			bodyVelocity.MaxForce = Vector3.new(40000, 40000, 40000)
			bodyVelocity.Parent = target.HumanoidRootPart

			Debris:AddItem(bodyVelocity, 0.25)

			print("Knocked back:", target.Name)
		end
	end

	-- Apply damage using CombatManager
	local damageTargets = {}
	for _, target in ipairs(targetsInArea) do
		if target ~= character then
			table.insert(damageTargets, target)
		end
	end

	if #damageTargets > 0 then
		CombatManager.handleMeleeTaggedAOE(character, damageTargets, properties)
	end
	
	-- Wait for tween to complete
	riseTween.Completed:Connect(function()
		print("EarthLance fully risen!")
		if character.HumanoidRootPart:FindFirstChild("EarthLanceLiftWeld") then character.HumanoidRootPart:FindFirstChild("EarthLanceLiftWeld"):Destroy(); character.AliveData.Cutscene.Value = false end
		-- Add any additional effects here
		character.AliveData.SkillActive.Value = false
		character.AliveData.ForceAction.Value = false
		-- Cleanup after some time
		task.wait(13)
		hbTypes.replicateToClient(character, tabs, false, 2)
		task.wait(2)
		hbTypes.replicateToClient(character, tabs, false, 3)
		-- Sink back down
		local sinkTween = TS:Create(
			EarthLanceClone,
			TweenInfo.new(3, Enum.EasingStyle.Quad, Enum.EasingDirection.In),
			{CFrame = CFrame.new(targetPos) * CFrame.new(0, -30, 0)}
		)
		sinkTween:Play()
		sinkTween.Completed:Connect(function()
			EarthLanceClone:Destroy()
		end)
	end)
end

return EarthLance
