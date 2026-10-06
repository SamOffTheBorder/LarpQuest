local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local StatusEffectManager = require(game.ServerScriptService.Combat.StatusEffectManager)
--local StatusEffectManager = require(game.ServerScriptService.Combat.StatusEffectManager)

local Events = RS:WaitForChild("Events")
local CombatServer : RemoteFunction = Events.CombatServer

local properties = {
	action = "Fireball",
	category = false,
	ModuleName = "Fire",
	FunctionName = "Fireball",
	effectName = "Burn",
	splashEffectRadius = 12,
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	damage = 30
}

local hbPartSphere = Instance.new("Part")
hbPartSphere.Shape = Enum.PartType.Ball
hbPartSphere.Name = "FireballBallHB"
hbPartSphere.CollisionGroup = "Entity"
hbPartSphere.CanCollide = false
hbPartSphere.CanQuery = true
hbPartSphere.Transparency = 1
hbPartSphere.Anchored = true
hbPartSphere.Color = Color3.new(1,0,0)
hbPartSphere.Size = Vector3.new(18, 18, 18)

local MaxTime = 4
local Speed = 150
local Gravity = 40
local Radius = 8
local InitialDamage = 25
local BurnDamage = 5
local BurnDuration = 8
local BurnTickTime = 1

local FireballServer = {}

function FireballServer.Activate(character, data)
	if not data then return end
	
	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true

	local hrp = character:WaitForChild("HumanoidRootPart")

	-- Start a little in front of the HRP
	-- Ensure mouse target is Vector3
	local targetPos = data.mouseCFrame
	--if typeof(targetPos) == "CFrame" then
	--	targetPos = targetPos.Position
	--end

	-- Direction from start → target
	--local velocity = direction * Speed

	local fireball = {Position = (character.HumanoidRootPart.CFrame).Position}

	local newProps = table.clone(properties)
	newProps.targetPosition = targetPos

	-- Tell clients to spawn charge-up fireball
	hbTypes.replicateToAllClients(character, newProps, true)
	
	local varTime = 0
	repeat
		task.wait(.1)
		varTime += .1
	until varTime >= 1.5 or character.AliveData.Cutscene.Value
	
	if character.AliveData.Cutscene.Value == true then --Cancel Fireball
		character.AliveData.SkillActive.Value = false
		character.AliveData.M1.Value = false
		hbTypes.replicateToAllClients(character, newProps, false, 0)
		print("Cancelling Fireball Due to Cutscene Server")
		return
		
	end

	-- pcall guards against the client disconnecting/erroring/timing out mid-
	-- InvokeClient — without this, an error here throws out of Activate
	-- entirely, skipping the SkillActive/M1 clear at the bottom of this
	-- function and leaving the character permanently locked out of casting
	-- (matches the "fireball won't fire, arm gets stuck" report). Falls back
	-- to the position already captured at cast-start if the round trip fails.
	local ok, updatedPosition = pcall(function()
		return CombatServer:InvokeClient(Players:GetPlayerFromCharacter(character), "Update Position")
	end)
	if ok and typeof(updatedPosition) == "Vector3" then
		newProps.targetPosition = updatedPosition
	end
	newProps.fireballPos = fireball.Position
	-- Tell clients to launch fireball
	hbTypes.replicateToAllClients(character, newProps, false)

	local hbSphere = hbPartSphere:Clone()
	hbSphere.Parent = workspace.FX

	--Debug
	--[[
	local debugSphere = Instance.new("Part")
	debugSphere.Shape = Enum.PartType.Ball
	debugSphere.Size = Vector3.new(5, 5, 5)
	debugSphere.CanCollide = false
	debugSphere.Color = Color3.new(0.278431, 1, 0.568627)
	debugSphere.Transparency = .5
	debugSphere.Parent = workspace.FX
	]]

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = {character, workspace.FX}

	-- Soft aim-assist: nudges toward a nearby target already close to the raw
	-- aim line (see hbTypes.applyAimAssist) — most helpful under shift-lock,
	-- where the camera/aim ray is pinned behind the shoulder instead of free
	-- to track a moving target.
	local fireballDirection = hbTypes.applyAimAssist(character, fireball.Position, (fireball.Position - newProps.targetPosition).Unit * -1)
	local Vel = fireballDirection * Speed
	local startTime = time()
	local connection
	connection = RunService.Heartbeat:Connect(function(dt)
		if time() - startTime > MaxTime then
			connection:Disconnect()
			Debris:AddItem(hbSphere, .1)
			return
		end
		
		local step = Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
		local result = workspace:Raycast(fireball.Position, step, params)
		if result then
			connection:Disconnect()
			hbSphere.Position = result.Position
			--debugSphere.Anchored = true
			--debugSphere.Position = fireball.Position

			local hitTargetsImpact = hbTypes.hbCheck(character, hbSphere, properties)
			if #hitTargetsImpact > 0 then
				CombatManager.handleMeleeTaggedAOE(character, hitTargetsImpact, properties)
				
				StatusEffectManager.Imposed(hitTargetsImpact, properties)
			end
			StatusEffectManager.SplashArea(result.Position, properties, result.Normal)
			
			Debris:AddItem(hbSphere, .1)
		else
			fireball.Position += step
			Vel -= Vector3.new(0, Gravity, 0) * dt
		end
	end)

	character.AliveData.SkillActive.Value = false
	character.AliveData.M1.Value = false
	return
end

return FireballServer
