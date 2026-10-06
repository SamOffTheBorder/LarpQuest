local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local Arrow = RS.Assets.Archery.Default.Arrow
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local InstigatorAnimation = script.Instigator

local properties = {
	action = "Backflip Shot",
	category = "ArcheryDefaults",
	ModuleName = "Bow",
	FunctionName = "BackflipShot",
	blockBreaker = false,
	parriable = true,
	nullParry = true,
	damage = 10
}

local ARROW_SPEED = 150  -- Studs per second
local ARROW_SPREAD = 5  -- Maximum radius of the arrow spread
local NUM_ARROWS = 20    -- Number of arrows to spawn
local DOWNWARD_ANGLE = -.8

local BackflipShot = {}

function BackflipShot.Activate(character, data)
	if not data then return end
	character.AliveData.SkillActive.Value = true
	
	hbTypes.replicateToClient(character, properties)

	local instigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	instigatorTrack:Play()
	
	-- Backflip movement
	--if character.HumanoidRootPart:FindFirstChild("BodyVelocity") then print("YASSSS"); character.HumanoidRootPart:FindFirstChild("BodyVelocity"):Destroy() end
	local bodyVelocity = Instance.new("BodyVelocity")
	bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
	bodyVelocity.Parent = character.HumanoidRootPart
	--print(bodyVelocity)
	--task.wait(6)
	local lookVector = character.HumanoidRootPart.CFrame.LookVector
	local startTime = tick()
	local elapsed = 0

	-- Backflip movement
	while elapsed < 0.5 do
		elapsed = tick() - startTime
		local t = elapsed / 0.5  -- Normalized time

		-- Exponential decay curve (starts fast, slows down quickly)
		local speed = 150 * math.exp(-1 * t)

		-- Apply velocity (50% backward, 75% upward)
		bodyVelocity.Velocity = (-lookVector * speed * 0.5) + Vector3.new(0, speed * 0.75, 0)

		task.wait()
	end

	-- Clean up
	bodyVelocity:Destroy()
	
		-- Calculate base direction towards mouse position (ignoring Y level)
	local targetPos = data.mouseCFrame.Position
	local baseDirection = Vector3.new(targetPos.X, 0, targetPos.Z) - Vector3.new(character.HumanoidRootPart.Position.X, 0, character.HumanoidRootPart.Position.Z)
	baseDirection = baseDirection.Unit

	-- Add downward angle
	local shootDirection = (baseDirection + Vector3.new(0, DOWNWARD_ANGLE, 0)).Unit

	-- Spawn arrows with random spread within radius
	for i = 1, NUM_ARROWS do
		-- Random point within circle
		local angle = math.random() * math.pi * 2
		local distance = math.random() * ARROW_SPREAD
		local spreadOffset = Vector3.new(math.cos(angle) * distance, 0, math.sin(angle) * distance)

		-- Create arrow and position it properly
		local arrowClone = Arrow:Clone()

		-- Calculate proper CFrame for arrow (position and rotation)
		local spawnPos = character.HumanoidRootPart.Position 
			+ Vector3.new(0, 1.5, 0)  -- Slightly above character
			+ (character.HumanoidRootPart.CFrame.RightVector * spreadOffset.X)
			+ (character.HumanoidRootPart.CFrame.LookVector * spreadOffset.Z)

		-- Calculate rotation to face downward in shoot direction
		local finalDirection = (shootDirection + spreadOffset * 0.1).Unit
		local arrowCFrame = CFrame.new(spawnPos, spawnPos + finalDirection) * CFrame.Angles(math.rad(180), 0, 0)

		arrowClone.CFrame = arrowCFrame
		arrowClone.Parent = workspace.FX
		
		-- Hit detection
		arrowClone.Touched:Connect(function(part)
			local target = hbTypes.findTargetInPart(part)
			if target and target ~= character then
				CombatManager.handleMeleeTaggedTarget(character, target, properties)
				arrowClone:Destroy()
			end
		end)

		-- Calculate final direction with random spread
		local finalDirection = (shootDirection + spreadOffset * 0.1).Unit

		-- Apply velocity to arrow
		local arrowBodyVelocity = Instance.new("BodyVelocity")
		arrowBodyVelocity.Velocity = finalDirection * ARROW_SPEED
		arrowBodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		arrowBodyVelocity.Parent = arrowClone

		-- Clean up after 3 seconds if arrow doesn't hit anything
		Debris:AddItem(arrowClone, 5)
	end
	
	character.AliveData.SkillActive.Value = false
end

return BackflipShot