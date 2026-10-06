local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")

local Arrow = RS.Assets.Archery.Default.Arrow
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local propertiesHeadShot = {
	action = "Decisive Shot",
	category = "ArcheryDefaults",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	trueDamage = true,
	damage = 40 --Base
}

local propertiesBodyShot = {
	action = "Decisive Shot",
	category = "ArcheryDefaults",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	trueDamage = true,
	damage = 25 --Base
}

local ARROW_SPEED = 225  -- Studs per second
local GRAVITY = 60  -- Roblox gravity (studs/sec²)
local MAX_LIFETIME = 5  -- Max arrow lifetime in seconds
local DURATION = 5    -- Duration of arrow flight physics

local DecisiveShotModule = {}

function DecisiveShotModule.Activate(character, data)
	if not data then return end
	character.AliveData.SkillActive.Value = true

	-- Calculate initial direction to mouse position
	local startPos = character.HumanoidRootPart.Position + Vector3.new(-2, 1, 0)
	local targetPos = data.mouseCFrame.Position
	local direction = (targetPos - startPos).Unit

	-- Create arrow
	local arrowClone = Arrow:Clone()
	arrowClone.CFrame = CFrame.new(startPos, startPos + direction) * CFrame.Angles(0, 0, 0)
	arrowClone.Parent = workspace.FX

	-- Physics components
	local arrowBodyVelocity = Instance.new("BodyVelocity")
	arrowBodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
	arrowBodyVelocity.Parent = arrowClone

	local fin = false
	arrowClone.Touched:Connect(function(part)
		if fin then return end

		local target, hitType = hbTypes.findTargetInPart(part)

		if target and target ~= character then
			fin = true
			if hitType == "HeadHB" then
				CombatManager.handleMeleeTaggedTarget(character, target, propertiesHeadShot)
			else
				CombatManager.handleMeleeTaggedTarget(character, target, propertiesBodyShot)
			end
			arrowClone:Destroy()
		elseif part.CollisionGroup == "Ground" then
			arrowClone:Destroy()
		end
	end)

	-- Arrow flight physics with gravity
	local startTime = tick()
	local elapsed = 0
	local initialVelocity = direction * ARROW_SPEED

	while elapsed < DURATION and not fin do
		elapsed = tick() - startTime
		local t = elapsed / DURATION

		-- Calculate current velocity with gravity
		local currentVelocity = Vector3.new(
			initialVelocity.X,
			initialVelocity.Y - (GRAVITY * elapsed),  -- Apply gravity to Y axis
			initialVelocity.Z
		)

		-- Apply velocity
		arrowBodyVelocity.Velocity = currentVelocity

		-- Update arrow rotation to face movement direction
		if currentVelocity.Magnitude > 0 then
			local lookCFrame = CFrame.new(arrowClone.Position, arrowClone.Position + currentVelocity)
			arrowClone.CFrame = lookCFrame * CFrame.Angles(math.rad(180), 0, 0)
		end

		RunService.Heartbeat:Wait()
	end

	-- Clean up
	if arrowClone.Parent then
		arrowBodyVelocity:Destroy()
	end
	Debris:AddItem(arrowClone, MAX_LIFETIME)

	character.AliveData.SkillActive.Value = false
end

return DecisiveShotModule