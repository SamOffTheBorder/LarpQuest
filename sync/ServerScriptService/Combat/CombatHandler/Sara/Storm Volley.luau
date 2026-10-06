local PhysicsService = game:GetService("PhysicsService")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local InstigatorAnimation = script.Instigator

local hbPart = Instance.new("Part")
hbPart.Name = "StormVolleyHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(10, 40, 10)
hbPart.Anchored = true

local MAX_DIST = 80

local properties = {
	action = "Storm Volley",
	category = "ArcheryDefaults",
	ModuleName = "Bow",
	FunctionName = "StormVolley",
	blockBreaker = false,
	parriable = true,
	nullParry = true,
	damage = 2.5
}

local StormVolley = {}

local function rapid(character, hb)
	local hitTargets = hbTypes.hbCheck(character, hb, properties)
	if #hitTargets > 0 then CombatManager.handleMeleeTaggedAOE(character, hitTargets, properties) end
end

local function findGroundPosition(position)
	-- Raycast downward to find ground position
	local rayOrigin = position + Vector3.new(0, 100, 0)  -- Start above the position
	local rayDirection = Vector3.new(0, -200, 0)  -- Cast downward

	local raycastParams = RaycastParams.new()
	raycastParams.IgnoreWater = false

	-- Only detect parts in the Ground collision group
	raycastParams.CollisionGroup = "Ground"

	local raycastResult = workspace:Raycast(rayOrigin, rayDirection, raycastParams)

	if raycastResult and raycastResult.Instance then
		-- Verify the hit part is actually in the Ground collision group
		if PhysicsService:GetCollisionGroupName(raycastResult.Instance.CollisionGroupId) == "Ground" then
			return raycastResult.Position + Vector3.new(0, hbPart.Size.Y/4, 0)
		end
	end

	-- Fallback: Find lowest position below player (but above void)
	local fallbackPos = position
	local fallbackRay = workspace:Raycast(position + Vector3.new(0, 5, 0), Vector3.new(0, -1000, 0), raycastParams)
	if fallbackRay then
		fallbackPos = fallbackRay.Position + Vector3.new(0, hbPart.Size.Y/4, 0)
	end

	return fallbackPos
end

function StormVolley.Activate(character, data)
	if not data then return end
	character.AliveData.SkillActive.Value = true
	hbTypes.replicateToClient(character, properties, true)
	local track : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	track:Play()

	local mousePos = data.mouseCFrame.Position
	local charPos = character.HumanoidRootPart.Position
	local direction = Vector3.new(mousePos.X, 0, mousePos.Z) - Vector3.new(charPos.X, 0, charPos.Z)
	direction = direction.Unit
	local distance = math.min((mousePos - charPos).Magnitude, MAX_DIST)
	local targetPos = charPos + (direction * distance)

	-- Find ground position at target
	local groundPos = findGroundPosition(targetPos)

	-- Create and position hitbox at ground level
	local hb = hbPart:Clone()
	hb.Parent = workspace.FX
	hb.CFrame = CFrame.new(groundPos)
	
	character.Humanoid.AutoRotate = false
	character.HumanoidRootPart.Anchored = true
	
	if character.AliveData.Stun.Value then character.AliveData.SkillActive.Value = false return end
	track.Ended:Connect(function()
		local newProperties = properties
		newProperties.targetPosition = targetPos
		newProperties.hbPart = hb
		hbTypes.replicateToClient(character, newProperties, false)
		character.AliveData.SkillActive.Value = false
		character.Humanoid.AutoRotate = true
		character.HumanoidRootPart.Anchored = false
		
		local i = 30
		repeat
			rapid(character, hb)
			i -= 1
			task.wait(.1)
		until i < 1
		
		track:Destroy()
		hb:Destroy()
	end)
end

return StormVolley
