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
	action = "PurpleFireball",
	category = false,
	ModuleName = "Fire",
	FunctionName = "PurpleFireball",
	effectName = "Burn",
	splashEffectRadius = 20,
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	damage = 60
}

local hbPartSphere = Instance.new("Part")
hbPartSphere.Shape = Enum.PartType.Ball
hbPartSphere.Name = "PurpleFireballBallHB"
hbPartSphere.CollisionGroup = "Entity"
hbPartSphere.CanCollide = false
hbPartSphere.CanQuery = true
hbPartSphere.Transparency = 1
hbPartSphere.Anchored = true
hbPartSphere.Color = Color3.new(1,0,0)
hbPartSphere.Size = Vector3.new(20, 20, 20)

local MaxTime = 6
local Speed = 250 -- Increased speed since no gravity
local Gravity = 40
local Radius = 14
local InitialDamage = 25
local BurnDamage = 5
local BurnDuration = 8
local BurnTickTime = 1

local PurpleFireballServer = {}

function PurpleFireballServer.Activate(character, data)
	if not data then return end
	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true
	
	local targetPos = data.mouseCFrame
	local fireball = {Position = (character.HumanoidRootPart.CFrame).Position}
	
	local newProps = table.clone(properties)
	newProps.targetPosition = targetPos
	
	-- Tell clients to spawn charge-up fireball
	hbTypes.replicateToClient(character, newProps, false, 1, 2000)
	
	local varTime = 0
	repeat
		task.wait(.1)
		varTime += .1
	until varTime >= 2 or character.AliveData.Cutscene.Value
	

	if character.AliveData.Cutscene.Value == true then --Cancel Fireball
		character.AliveData.SkillActive.Value = false
		character.AliveData.M1.Value = false
		hbTypes.replicateToAllClients(character, newProps, false, 0)
		print("Cancelling Fireball Due to Cutscene Server")
		return
	end
	
	task.wait(1.75)
	newProps.targetPosition = CombatServer:InvokeClient(Players:GetPlayerFromCharacter(character), "Update Position")
	newProps.fireballPos = fireball.Position
	-- Tell clients to launch fireball
	hbTypes.replicateToClient(character, newProps, false, 2, 2000)
	
	--task.wait(1)
	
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

	local Vel = (fireball.Position - newProps.targetPosition).Unit * -Speed

	local startTime = time()
	local connection
	connection = RunService.Heartbeat:Connect(function(dt)
		if time() - startTime > MaxTime then
			connection:Disconnect()
			Debris:AddItem(hbSphere, .1)
			return
		end

		local result = workspace:Raycast(fireball.Position, Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt, params)
		if result then
			connection:Disconnect()
			hbSphere.Position = fireball.Position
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
			--fireball.Position += Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
			fireball.Position += Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
			Vel -= Vector3.new(0, Gravity, 0) * dt
			--debugSphere.Position += Vel * dt
			--Vel -= Vector3.new(0, Gravity, 0) * dt
		end
	end)
	
	character.AliveData.SkillActive.Value = false
	character.AliveData.M1.Value = false
	return
end


--[[
function FireballServer.Activate(character, data)
	if not data then return end
	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true
	
	local Params = RaycastParams.new()
	Params.FilterType = Enum.RaycastFilterType.Exclude
	Params.FilterDescendantsInstances = {character, workspace.FX}
	
	
	--local startPos = character.HumanoidRootPart.Position
	--local direction = (Vector3.new(data.MouseCFrame) - startPos).Unit
	
	--print("Server Direction: ", direction)
	
	--local fireball = {Position = startPos}
	local fireball = {Position = (character.HumanoidRootPart.CFrame * CFrame.new(1,0,0).Position)}
	print("Server Data: ", data)
	print(fireball.Position)
	print(data.mouseCFrame)
	local velocity = (fireball.Position - data.mouseCFrame).Unit * Speed
	print("Velocity: ", velocity)
	
	local connection
	--local velocity = direction * Speed
	local startTime = time()
	
	local newProps = table.clone(properties)
	newProps.targetPosition = data.mouseCFrame
	
	hbTypes.replicateToClient(character, newProps, false, 1)
	
	task.wait(2.5)
	
	hbTypes.replicateToClient(character, newProps, false, 2)
	
	local hbSphere = hbPartSphere:Clone()
	hbSphere.Parent = workspace.FX
	
	connection = RunService.Heartbeat:Connect(function(dt)
		if time() - startTime > MaxTime then
			connection:Disconnect()
			Debris:AddItem(hbSphere, .1)
			return
		end
		velocity = velocity - Vector3.new(0, Gravity, 0) * dt
		
		local nextPos = fireball.Position + velocity * dt
		local result = workspace:Raycast(fireball.Position, nextPos - fireball.Position, Params)
		if result then --Fireball has touched something
			print("Result Server: ", result)
			connection:Disconnect()
			--hbTypes.replicateToClient(character, properties, true, 2)
			
			hbSphere.Position = Vector3.new(fireball.Position)
			
			local hitTargetsImpact = hbTypes.hbCheck(character, hbSphere, properties)
			if #hitTargetsImpact > 0 then CombatManager.handleMeleeTaggedAOE(character, hitTargetsImpact, properties) end
			
			Debris:AddItem(hbSphere, .1)
		else
			fireball.Position = nextPos
		end
	end)
	
	character.AliveData.SkillActive.Value = false
	character.AliveData.M1.Value = false
end
]]
return PurpleFireballServer
