local CollectionService = game:GetService("CollectionService")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorAnimation = script.Instigator

-- VFX References
local Assets = RS.Assets
local MagicAssets = Assets.Magic
local WaterAssets = MagicAssets.Water

local VFX = {
	SnowPart = WaterAssets.SnowPart,
	IcePart = WaterAssets.IcePart,
}

local properties = {
	action = "FrostNova",
	category = 	false,
	ModuleName = "Water",
	FunctionName = "FrostNova",
	blockBreaker = false,
	parriable = true,
	nullParry = true,
	damage = 30,
	attackType = "AOE",
}

local FrostNova = {}

-- Function to spawn ice and snow effects
local function spawnIceSnowEffects(character)
	local humanoidRootPart = character.HumanoidRootPart
	local lookVector = humanoidRootPart.CFrame.LookVector
	local rightVector = humanoidRootPart.CFrame.RightVector
	local position = humanoidRootPart.Position

	-- Configuration for spawning
	local maxRange = 75 -- Maximum distance to spawn parts
	local angleSpread = 90 -- Angle spread in degrees (matches your hbTypes.magnitudeCheck)
	local density = 2 -- Distance between spawned parts
	local maxPartsPerRow = math.floor(maxRange / density)

	-- Convert angle to radians
	local angleRad = math.rad(angleSpread / 2)

	-- Raycast parameters for ground detection
	local raycastParams = RaycastParams.new()
	raycastParams.FilterType = Enum.RaycastFilterType.Include
	raycastParams.FilterDescendantsInstances = {workspace.Map}

	-- Store spawned parts for scaling animation
	local spawnedParts = {}

	-- Function to spawn ice/snow at a position
	local function spawnIceSnow(spawnPosition, isSnow, distance)
		-- Raycast downward to find ground
		local raycastResult = workspace:Raycast(spawnPosition + Vector3.new(0, 10, 0), Vector3.new(0, -50, 0), raycastParams)

		if raycastResult then
			local groundPosition = raycastResult.Position
			local groundNormal = raycastResult.Normal

			-- Choose between snow and ice randomly or based on distance
			local partToSpawn
			if isSnow or math.random() > .975 then
				partToSpawn = VFX.SnowPart:Clone()
			else
				partToSpawn = VFX.IcePart:Clone()
			end

			-- Position the part on the ground
			local cf = CFrame.lookAt(groundPosition, groundPosition + groundNormal)
			partToSpawn.CFrame = cf * CFrame.Angles(math.rad(-90), 0, 0)
			partToSpawn.Parent = workspace.FX

			-- Add some random rotation for natural look
			partToSpawn.CFrame = partToSpawn.CFrame * CFrame.Angles(0, math.rad(math.random(0, 360)), 0)

			-- Scale parts randomly for variety (start big for front row effect)
			local baseScale = math.random(100, 200) / 100
			local bigScale = 5 -- Scale multiplier for "big" state

			partToSpawn.Size = Vector3.new(
				partToSpawn.Size.X * baseScale,
				partToSpawn.Size.Y * baseScale * bigScale, -- Start big
				partToSpawn.Size.Z * baseScale
			)

			-- Store the part with its original size for scaling
			table.insert(spawnedParts, {
				part = partToSpawn,
				originalSize = Vector3.new(
					partToSpawn.Size.X, -- Remove the big scale to get original
					partToSpawn.Size.Y / 2.5,
					partToSpawn.Size.Z
				),
				baseScale = baseScale
			})

			-- Optional: Add the part to debris for cleanup
			Debris:AddItem(partToSpawn, 120) -- Remove after 120 seconds

			return partToSpawn
		end
	end

	-- Spawn parts in waves outward from player
	task.spawn(function()
		local currentRowParts = {} -- Track parts in current row
		local previousRowParts = {} -- Track parts from previous row
		local rowIndex = 0

		for distance = density, maxRange, density do
			rowIndex = rowIndex + 1
			local isLastRow = distance + density > maxRange

			-- Shrink previous row parts (except if it was the first row)
			if #previousRowParts > 0 and rowIndex > 2 then
				for _, partData in pairs(previousRowParts) do
					if partData.part and partData.part.Parent then
						-- Tween to normal size
						TS:Create(partData.part, TweenInfo.new(0.3), {
							Size = partData.originalSize
						}):Play()
					end
				end
			end

			-- Clear current row and move it to previous
			previousRowParts = currentRowParts
			currentRowParts = {}

			local numPartsAtDistance = math.floor(distance * 2 * math.tan(angleRad) / density)
			numPartsAtDistance = math.min(numPartsAtDistance, 20) -- Limit to prevent lag

			for i = 1, numPartsAtDistance do
				-- Calculate angle for this part
				local t = (i - 1) / math.max(numPartsAtDistance - 1, 1) -- Normalize to 0-1
				local angle = -angleRad + (t * angleRad * 2) -- Spread across the angle

				-- Calculate direction vector
				local direction = lookVector * math.cos(angle) + rightVector * math.sin(angle)
				direction = direction.Unit

				-- Calculate spawn position
				local spawnPos = position + direction * distance

				-- Spawn ice/snow (more snow at edges, more ice in center)
				local isSnow = math.abs(angle) > angleRad * .6
				local part = spawnIceSnow(spawnPos, isSnow, distance)

				-- Add to current row tracking
				if part and #spawnedParts > 0 then
					table.insert(currentRowParts, spawnedParts[#spawnedParts])
				end
			end

			-- Don't shrink the last row - let it stay big
			if isLastRow then
				break
			end

			-- Delay between distance rings
			if distance % 3 > 1 then
				task.wait()
			end
		end
	end)
end

function FrostNova.Activate(character, data)
	character.AliveData.SkillActive.Value = true
	character.AliveData.Cutscene.Value = true
	character.AliveData.M1.Value = true
	
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	InstigatorTrack:Play()

	-- Start the visual effect (storm)
	hbTypes.replicateToClient(character, properties, false)
	task.wait(2.5)

	-- Spawn the ice and snow effects on the server
	spawnIceSnowEffects(character)

	-- Apply damage/effects to targets
	--hbTypes.replicateToAllClients(character, properties, true, 1)

	task.wait(.25)

	local targets = hbTypes.magnitudeCheckWithYConstraint(
		character, 
		{
			range = 75,
			angle = 50, 
			maxYDistance = 25,
			fullAOE = false,
			debug = true -- Remove this in production
		}, 
		"AOE"
	)

	print("Frost Nova Targets: ", targets)

	if #targets > 0 then
		-- Apply damage to each target
		for index, target in pairs(targets) do
			--if target.AliveData.Parry then table.remove(targets, index) continue end
			target.AliveData.Cutscene.Value = true
			target.AliveData.Dazed.Value = true
			task.spawn(function()
				task.wait(5)
				target.AliveData.Cutscene.Value = false
				target.AliveData.Dazed.Value = false
			end)
			print("Applying frost effect to:", target.Name)
		end
	end

	local newProps = table.clone(properties) -- Use table.clone instead of direct assignment
	newProps.hitTargets = targets
	CombatManager.handleMeleeTaggedAOE(character, targets, properties)
	hbTypes.replicateToAllClients(character, newProps, true, 2)
	character.AliveData.SkillActive.Value = false
	character.AliveData.Cutscene.Value = false
	character.AliveData.M1.Value = false
end

return FrostNova