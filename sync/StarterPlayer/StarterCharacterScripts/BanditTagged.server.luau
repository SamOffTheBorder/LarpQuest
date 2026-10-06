--//Services
local SS = game:GetService("ServerStorage")
local SSS = game:GetService("ServerScriptService")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local DebrisService = game:GetService("Debris")
--//Modules
local forbidden = RS:WaitForChild("Forbidden")
local ai = require(forbidden:WaitForChild("AI"))
local BanditController = require(SS.Module.Entities.Bandit)
--local QuestManager = require(SSS.PlayerData.QuestHandler.QuestManager)
--//Events
local MeleeServerBindable = SS.Requests.MeleeServerBindable

local AnimationDefinitions = {
	["idle"] = "rbxassetid://16728068404",
	["walk"] = "rbxassetid://16728077926",
	["run"] = "rbxassetid://16759568078",
	["crouch"] = "rbxassetid://18116506909",
	["crouchWalk"] = "rbxassetid://18114715689",
	["dashW"] = "rbxassetid://140238075772318",
	["dashA"] = "rbxassetid://15303983087", --Dash left
	["dashD"] = "rbxassetid://18114685011", --Dash right
	["dashS"] = "rbxassetid://18114678113",
	["Block"] = "rbxassetid://15303985966"
}

local AnimationObjects = {}
for name, id in pairs(AnimationDefinitions) do
	local anim = Instance.new("Animation")
	anim.AnimationId = id
	AnimationObjects[name] = anim
end

local Attacks = {
	"Heavy",
	"M1",
	"M2",
	"M2",
}

local Actions = {
	"Block",
	"Dash"
}

local TriggerRadius = 60
local ChaseRadius = 20
local WanderRadius = 100

local EntitiesFolder = workspace:WaitForChild("Entities")

local HelperFuncs = {
	stopOtherAnimations = function(animations, excludeList)
		local exclude = {}
		for _, name in ipairs(excludeList) do exclude[name] = true end

		for name, animTrack in pairs(animations) do
			if not exclude[name] then
				animTrack:Stop()
			end
		end
	end,

	calculateMovementParameters = function(NPCHumanoid, aliveData, movementStates)
		local Speed = 10
		local JumpPower = 50

		if aliveData:FindFirstChild("Cutscene") or aliveData:FindFirstChild("BlockBroken") then
			return 0, 0
		elseif aliveData:FindFirstChild("Stun") then
			return 3, 20
		elseif movementStates.crouching then
			return 6, 30
		elseif movementStates.running then
			return 20, 45
		end

		--return Speed, JumpPower
		NPCHumanoid.WalkSpeed, NPCHumanoid.JumpPower = Speed, JumpPower
	end,
	
	requestPath = function(npcTable, targetPosition)
		if npcTable.currentPathfinding then return end
		npcTable.currentPathfinding = true

		local path = game:GetService("PathfindingService"):CreatePath({
			AgentRadius = 2,
			AgentHeight = 5,
			AgentCanJump = true
		})

		path:ComputeAsync(npcTable.hrp.Position, targetPosition)

		if path.Status == Enum.PathStatus.Success then
			local waypoints = path:GetWaypoints()
			for _, waypoint in ipairs(waypoints) do
				npcTable.humanoid:MoveTo(waypoint.Position)
				npcTable.humanoid.MoveToFinished:Wait()
			end
		end

		npcTable.currentPathfinding = false
	end,
	
	manageConnections = {
		-- Stores all active connections
		connections = {},

		-- Add a new connection
		add = function(self, name, event, callback)
			-- Disconnect existing connection if it exists
			if self.connections[name] then
				self.connections[name]:Disconnect()
			end
			-- Create and store new connection
			self.connections[name] = event:Connect(callback)
		end,

		-- Remove a specific connection
		remove = function(self, name)
			if self.connections[name] then
				self.connections[name]:Disconnect()
				self.connections[name] = nil
			end
		end,

		-- Clean up all connections
		cleanup = function(self)
			for name, connection in pairs(self.connections) do
				connection:Disconnect()
				self.connections[name] = nil
			end
		end,

		-- Pause all connections (store callbacks temporarily)
		pause = function(self)
			self.pausedCallbacks = {}
			for name, connection in pairs(self.connections) do
				self.pausedCallbacks[name] = connection.callback
				connection:Disconnect()
			end
		end,

		-- Resume paused connections
		resume = function(self)
			if not self.pausedCallbacks then return end

			for name, callback in pairs(self.pausedCallbacks) do
				local event = self.connections[name].event
				self:add(name, event, callback)
			end
			self.pausedCallbacks = nil
		end
	},
	
	createBodyGyro = function(hrp, targetPosition)
		local bodyGyro = hrp:FindFirstChild("BodyGyro") or Instance.new("BodyGyro")
		bodyGyro.Parent = hrp
		bodyGyro.D = 500
		bodyGyro.MaxTorque = Vector3.new(0, 400000, 0)
		bodyGyro.P = 3000
		bodyGyro.CFrame = CFrame.lookAt(hrp.Position, targetPosition)
		return bodyGyro
	end,

	calculateStrafePosition = function(hrp, targetPosition, distance)
		local backwardVector = -hrp.CFrame.LookVector * distance
		local rightVector = hrp.CFrame.RightVector * (math.random(-5, 5))
		return hrp.Position + backwardVector + rightVector
	end
}

local BanditFuncs = {
	movement = function(npcTable)
		if npcTable.aliveData:FindFirstChild("CutScene") or npcTable.aliveData:FindFirstChild("BlockBroken") then return end

		-- Velocity check (more efficient magnitude calculation)
		--local velocity = npcTable.hrp.AssemblyLinearVelocity
		--local velocityMagnitude = math.sqrt(velocity.X^2 + velocity.Z^2) -- Ignore Y axis
		
		-- Reset movement states
		--[[
		npcTable.movementStates.running = false
		npcTable.movementStates.walking = false
		npcTable.movementStates.idle = false

		if npcTable.hrp.AssemblyLinearVelocity.Magnitude < .05 then
			npcTable.movementStates.running = false
			npcTable.movementStates.walking = false

			if npcTable.movementStates.crouching then
				npcTable.movementStates.idle = false
				if not npcTable.animations.crouch.IsPlaying then
					npcTable.animations.crouch:Play()
					npcTable.animations.idle:Stop()
				end
			else
				npcTable.movementStates.idle = true
				if not npcTable.animations.idle.IsPlaying then
					npcTable.animations.idle:Play()
					npcTable.animations.crouch:Stop()
				end
			end
			npcTable.animations.walk:Stop()
			npcTable.animations.run:Stop()
			npcTable.animations.crouchWalk:Stop()
		elseif npcTable.movementStates.running then
			if not npcTable.animations.run.IsPlaying then
				npcTable.animations.run:Play()
				HelperFuncs.stopOtherAnimations(npcTable.animations, {"idle", "walk", "crouch", "crouchWalk"})
			end
		else
			npcTable.movementStates.walking = true
			if npcTable.movementStates.crouching then
				if not npcTable.animations.crouchWalk.IsPlaying then
					npcTable.animations.crouchWalk:Play()
				end
			else
				if not npcTable.animations.walk.IsPlaying then
					print("Starting walk animation")
					npcTable.animations.walk:Play()
				end
			end
			HelperFuncs.stopOtherAnimations(npcTable.animations, {"idle", "run", "crouch"})
		end
		]]
		
		if npcTable.hrp.AssemblyLinearVelocity.Magnitude < .05 then
			npcTable.movementStates.running = false
			npcTable.movementStates.walking = false
			if npcTable.movementStates.crouching then
				npcTable.movementStates.idle = false
				if not npcTable.animations.crouch.IsPlaying then
					npcTable.animations.crouch:Play()
				end
				npcTable.animations.idle:Stop()
			else
				npcTable.movementStates.idle = true
				if not npcTable.animations.idle.IsPlaying then
					npcTable.animations.idle:Play()
				end
				npcTable.animations.crouch:Stop()
			end
			npcTable.animations.walk:Stop()
			npcTable.animations.run:Stop()
			npcTable.animations.crouchWalk:Stop()
		elseif npcTable.movementStates.running then
			npcTable.movementStates.running = true
			if not npcTable.animations.run.IsPlaying then
				npcTable.animations.run:Play()
			end
			npcTable.animations.idle:Stop()
			npcTable.animations.walk:Stop()
			npcTable.animations.crouch:Stop()
			npcTable.animations.crouchWalk:Stop()
		else
			npcTable.movementStates.walking = true
			if npcTable.movementStates.crouching and not npcTable.animations.crouchWalk.IsPlaying then
				npcTable.animations.crouchWalk:Play()
			else
				if not npcTable.animations.walk.IsPlaying then
					npcTable.animations.walk:Play()
					--Animations.walk:AdjustSpeed(math.clamp(Vector3.new(NPCHRP.Velocity.X,0,NPCHRP.Velocity.Z).Magnitude/10,.6,2)) --Noah
				end
			end
			npcTable.animations.idle:Stop()
			npcTable.animations.run:Stop()
			npcTable.animations.crouch:Stop()
		end	
		-- Update movement parameters
		--HelperFuncs.calculateMovementParameters(npcTable.humanoid, npcTable.aliveData, npcTable.movementStates)
		
		--^Animations^
		if npcTable.aliveData:FindFirstChild("ActiveAction") or npcTable.aliveData:FindFirstChild("ActiveAction2") then return end
		local Speed = 10
		local JumpPower = 50
		if npcTable.aliveData:FindFirstChild("Cutscene") or npcTable.aliveData:FindFirstChild("BlockBroken") then
			Speed = 0
			JumpPower = 0
		elseif npcTable.aliveData:FindFirstChild("Stun") then
			Speed = 3
			JumpPower = 20
		elseif npcTable.movementStates.crouching then
			Speed = 6
			JumpPower = 30
		elseif npcTable.movementStates.running then
			Speed = 20
			JumpPower = 45
		end
		if npcTable.states.distance then Speed = 5 end
		npcTable.humanoid.WalkSpeed = Speed
		npcTable.humanoid.JumpPower = JumpPower
	end,
	
	isValidTarget = function(target : Object, NPC : Object)
		return target ~= NPC and 
			target:GetAttribute("EntityType") ~= "Bandit" and
			target:FindFirstChild("HumanoidRootPart") and
			target:FindFirstChild("Humanoid") and
			target.Humanoid.Health > 0
	end,
	
	attack = function(npcTable)
		if npcTable.combatSettings.MasterCD or npcTable.aliveData:FindFirstChild("Stun") then return end
		print("STARTINGATTACK")
		npcTable.combatSettings.MasterCD = true
				
		if time() - npcTable.combatSettings.lastHit > .75 then
			npcTable.combatSettings.combo = 1
		end
		npcTable.combatSettings.lastHit = time()
		
		local ChosenAttack = Attacks[math.random(1, #Attacks)]
		print(ChosenAttack)
		if ChosenAttack == "M1" then
			BanditController.M1(npcTable.instance, npcTable.combatSettings.combo, npcTable.weapon.Handle.Stats)
			task.wait(.1)

			if math.random(1, 3) == 1 then
				BanditController.Heavy(npcTable.instance, npcTable.weapon.Handle.Stats)
			end
		elseif ChosenAttack == "M2" then
			BanditController.M1(npcTable.instance, npcTable.combatSettings.combo, npcTable.weapon.Handle.Stats)
		elseif ChosenAttack == "Heavy" then
			BanditController.Heavy(npcTable.instance, npcTable.weapon.Handle.Stats)
			task.wait(npcTable.weapon.Handle.Stats.SwingSpeed.Value / .5 )
			npcTable.states.distance = true
			task.wait(2)
			npcTable.states.distance = false
		elseif not npcTable.combatSettings.Skill then --We already know that it can only be a skill
			npcTable.combatSettings.Skill = true
			local SkillsFolder = npcTable.instance.aliveData.Skills:GetChildren()
			local Skill = SkillsFolder[math.random(1, #SkillsFolder)]
			MeleeServerBindable:Invoke(npcTable.instance, Skill.Name, {CFrame = npcTable.hrp})
			task.wait(Skill.Value)
			npcTable.combatSettings.Skill = false
		else
			BanditController.M1(npcTable.instance, npcTable.combatSettings.combo, npcTable.weapon.Handle.Stats)
		end

		if ChosenAttack == "M1" or "M2" then
			if npcTable.combatSettings.combo == npcTable.weapon.Handle.Stats.Swings.Value then
				npcTable.combatSettings.combo = 1
				task.wait(npcTable.weapon.Handle.Stats.SwingSpeed.Value * 1.5)
			else
				npcTable.combatSettings.combo += 1
				task.wait(npcTable.weapon.Handle.Stats.SwingSpeed.Value)
			end
		end

		task.wait(npcTable.weapon.Handle.Stats.SwingSpeed.Value)
		npcTable.combatSettings.MasterCD = false
	end,

	evade = function(npcTable)
		if npcTable.combatSettings.EvasiveCoolDown or npcTable.aliveData:FindFirstChild("Stun") then return end
		npcTable.combatSettings.EvasiveCoolDown = true
		local ChooseEvasive = Actions[math.random(1, #Actions)]
		if npcTable.aliveData.Block.Value < 10 then ChooseEvasive = "Dash" end

		if ChooseEvasive == "Block" then
			HelperFuncs.stopOtherAnimations(npcTable.animations, {"Block"})
			
			if npcTable.aliveData:FindFirstChild("ActiveBlock") then
				npcTable.aliveData:FindFirstChild("ActiveBlock"):Destroy()
			else
				npcTable.animations.Block:Play()
				local ActiveBlock = Instance.new("BoolValue")
				ActiveBlock.Name = "ActiveBlock"
				ActiveBlock.Parent = npcTable.aliveData
				
				if math.random() < .33 then
					task.delay(math.random(1, 6), function()
						if ActiveBlock then
							ActiveBlock:Destroy()
							HelperFuncs.stopOtherAnimations(npcTable.animations, {})
						end
					end)
				end
			end
		elseif ChooseEvasive == "Dash" then
			--npcTable.hrp.Bottom.Dust:Emit(10)
			--npcTable.hrp.Bottom.Dust:Emit(10)

			npcTable.movementStates.dashing = true
			npcTable.animations.dashS:Play()
			local RollVelocity = Instance.new("BodyVelocity")
			RollVelocity.MaxForce = Vector3.new(math.huge,0,math.huge)
			RollVelocity.P = 9e9
			RollVelocity.Parent = npcTable.hrp

			local startTime = tick()
			local startSpeed = 40
			local endTime = startTime + .75
			local dashConnection
			dashConnection = RunService.Heartbeat:Connect(function()
				local now = tick()
				if now >= endTime then
					dashConnection:Disconnect()
					RollVelocity:Destroy()
					npcTable.movementStates.dashing = false
					return
				end

				local progress = (now - startTime) / 0.75
				local currentSpeed = startSpeed * (1 - progress)
				RollVelocity.Velocity = npcTable.hrp.CFrame.LookVector * -currentSpeed
			end)
			--repeat
			--	task.wait()
			--	local elapsed = tick() - startTime
			--	local alpha = math.min(elapsed / .75, 1) -- Smooth interpolation
			--	local currentSpeed = 40 * (1 - alpha) + 0 * alpha
			--	RollVelocity.Velocity = npcTable.hrp.CFrame.LookVector * (-1 * currentSpeed) + npcTable.hrp.CFrame.RightVector * (0 * currentSpeed)
			--until not npcTable.animations.dashS.IsPlaying or tick() - startTime >= .75

			--npcTable.movementStates.dashing = false
			--RollVelocity:Destroy()
		end
	end,
	
	statePathfinding = function(npcTable, target)
		if npcTable.currentPathfinding or (tick() - npcTable.combatSettings.strafeTime < 0.5) then 
			return 
		end

		npcTable.currentPathfinding = true

		if npcTable.states.distance and npcTable.target and npcTable.target:FindFirstChild("HumanoidRootPart") then
			-- Distance keeping behavior
			local bodyGyro = HelperFuncs.createBodyGyro(npcTable.hrp, npcTable.target.HumanoidRootPart.Position)
			npcTable.combatSettings.strafeTime = tick()

			local strafePosition = HelperFuncs.calculateStrafePosition(
				npcTable.hrp, 
				npcTable.target.HumanoidRootPart.Position, 
				5
			)

			npcTable.humanoid:MoveTo(strafePosition)

			local moveConnection
			moveConnection = npcTable.humanoid.MoveToFinished:Connect(function(reached)
				if moveConnection then
					moveConnection:Disconnect()
				end
				if bodyGyro then
					bodyGyro:Destroy()
				end
			end)

		elseif npcTable.states.combat and npcTable.target and npcTable.target:FindFirstChild("HumanoidRootPart") then
			-- Combat approach
			local bodyGyro = HelperFuncs.createBodyGyro(npcTable.hrp, npcTable.target.HumanoidRootPart.Position)
			npcTable.humanoid:MoveTo(npcTable.target.HumanoidRootPart.Position - 
				CFrame.new(npcTable.hrp.Position, target.HumanoidRootPart.Position).LookVector * 5)

			if bodyGyro then
				bodyGyro:Destroy()
			end

			--elseif npcTable.states.follow and npcTable.partyLeader then
			--	-- Party following behavior
			--	ai.SmartPathfind(
			--		npcTable.instance, 
			--		npcTable.partyLeader, 
			--		true, 
			--		{
			--			StandardPathfindSettings = {AgentCanJump = true}, 
			--			Visualize = false, 
			--			Tracking = true
			--		}
			--	)
		end

		npcTable.currentPathfinding = false
	end,
	addToParty = function(npcTable, char)
		
	end,
}

local behaviorFuncs = {
	--wanderBehavior = function(npcTable)
	--	if not npcTable.states.wander or npcTable.currentPathFinding then return end

	--	local wanderPos
	--	local moveConnection
	--	repeat
	--		wanderPos = npcTable.hrp.Position + Vector3.new(math.random(-WanderRadius, WanderRadius), 0, math.random(-WanderRadius, WanderRadius))
	--	until (wanderPos - npcTable.centerPoint).Magnitude <= WanderRadius
	--	npcTable.humanoid:MoveTo(wanderPos)

	--	local movementCancelled = false
	--	moveConnection = npcTable.humanoid.MoveToFinished:Connect(function(reached)
	--		movementCancelled = true
	--		if moveConnection then
	--			moveConnection:Disconnect()
	--		end
	--	end)
	--	while not movementCancelled do
	--		if not npcTable.states.wander then
	--			npcTable.humanoid:MoveTo(npcTable.hrp.Position) -- Cancel movement
	--		end
	--		BanditFuncs.movement(npcTable)
	--		task.wait(0.1)
	--	end
	--	-- Clean up after movement

	--	if npcTable.states.wander then
	--		task.wait(math.random(3, 8))
	--	end
	--end,
	wanderBehavior = function(npcTable)
		if not npcTable.states.wander or npcTable.currentPathFinding then return end

		-- Optimized position generation with fallback
		local maxAttempts = 10
		local attempts = 0
		local wanderPos

		-- Generate valid position (with safety checks)
		repeat
			wanderPos = npcTable.centerPoint + Vector3.new(
				math.random(-WanderRadius, WanderRadius),
				0,
				math.random(-WanderRadius, WanderRadius)
			)
			attempts = attempts + 1
			-- Fallback to current position if we can't find a valid spot
			if attempts >= maxAttempts then
				wanderPos = npcTable.hrp.Position
				break
			end
		until (wanderPos - npcTable.centerPoint).Magnitude <= WanderRadius
		--npcTable.movementStates.walking = true
		BanditFuncs.movement(npcTable)
		-- Start movement
		npcTable.humanoid:MoveTo(wanderPos)

		-- Optimized movement tracking
		local moveConnection
		local movementCheck = Instance.new("BindableEvent")

		moveConnection = npcTable.humanoid.MoveToFinished:Connect(function(reached)
			movementCheck:Fire(true)
			if moveConnection then
				moveConnection:Disconnect()
			end
		end)

		-- Create a cleanup function
		local function cleanup()
			if moveConnection then
				moveConnection:Disconnect()
				moveConnection = nil
			end
			movementCheck:Destroy()
		end

		-- Use a hybrid wait approach for better performance
		local startTime = os.clock()
		while os.clock() - startTime < 30 do -- 30 second timeout
			if not npcTable.states.wander then
				npcTable.humanoid:MoveTo(npcTable.hrp.Position)
				cleanup()
				return
			end

			-- Only update movement every 5 frames to reduce CPU load
			if math.random(5) == 1 then
				BanditFuncs.movement(npcTable)
			end

			-- Wait for either movement completion or 0.1 seconds
			local completed = movementCheck.Event:Wait(0.1)
			if completed then
				break
			end
		end

		cleanup()

		-- Only wait if still in wander state
		if npcTable.states.wander then
			task.wait(math.random(3, 8))
		end
	end,

	combatBehavior = function(npcTable, target : Object)
		if not target or not target.Parent or not target:FindFirstChild("HumanoidRootPart") then
			print("Target Is Dead")
			npcTable.states.combat = false
			target = nil
			return
		end
		local targetHRP = target.HumanoidRootPart
		local distance = (targetHRP.Position - npcTable.hrp.Position).Magnitude
		npcTable.movementStates.running = distance > ChaseRadius
		--npcTable.humanoid:MoveTo(targetHRP.Position)
		BanditFuncs.statePathfinding(npcTable, target)
		if distance < ChaseRadius then
			if target.AliveData:FindFirstChild("RecentAttack") and math.random(1, 10) > 4 then
				BanditFuncs.evade(npcTable)
			else
				BanditFuncs.attack(npcTable)
			end
		end
	end,
}

local function initializeNPC(NPC)
	local NPCTable = {
		connections = {
			list = {},
			add = function(self, name, event, callback)
				if self.list[name] then self.list[name]:Disconnect() end
				self.list[name] = event:Connect(callback)
			end,
			cleanup = function(self)
				for name, conn in pairs(self.list) do
					conn:Disconnect()
					self.list[name] = nil
				end
			end
		},
		instance = NPC,
		humanoid = NPC:WaitForChild("Humanoid"),
		hrp = NPC:WaitForChild("HumanoidRootPart"),
		aliveData = NPC:WaitForChild("AliveData"),
		centerPoint = NPC:WaitForChild("HumanoidRootPart").Position,
		detectionHB = NPC:WaitForChild("DetectionHB"),
		weapon = NPC:WaitForChild("MeleeTool") or NPC:WaitForChild("MagicTool"),
		active = false,
		dead = false,
		target = nil,
		combatSettings = {
			combo = 1,
			lastHit = 0,
			masterCD = false,
			M1 = false,
			heavy = false,
			skill = false,
			evasiveCoolDown = false,
			strafeTime = 0
		},
		movementStates = {
			idle = false,
			walking = false,
			running = false,
			crouching = false,
			dashing = false
		},
		states = {
			movement = 0,
			combat = false, --Pulls out weapon and starts to chase and attack, combat state
			defend = false, --Pulls out weapon and stays near the player and attacks if entity gets too close, Keep false until make own API, combat state
			run = false,
			follow = false,
			pathFind = false,
			wander = true,
			chase = false, --whenever member of her party goes to far or something she will go a grab them and bring them back
			distance = false, --Keeping distance/spacing from opponent, combat state
		},
		animations = {},
	}

	NPCTable.connections:add("died", NPCTable.humanoid.Died, function()
		NPCTable.connections.cleanup()
		NPCTable.instance.BreakJoints()
		DebrisService:AddItem(NPCTable.instance, 20)
	end)

	local function findPotentialTargets()
		for _, PotentialTarget in pairs(EntitiesFolder:GetChildren()) do
			if (PotentialTarget:FindFirstChild("HumanoidRootPart").Position - NPCTable.hrp.Position).Magnitude < TriggerRadius and BanditFuncs.isValidTarget(PotentialTarget, NPC) then
				if NPCTable.target == nil then
					NPCTable.target = PotentialTarget
					ai.Stop(NPC)
					NPCTable.states.combat = true
				end
			end
			task.wait()
		end
	end

	local function handleHeartbeat()
		local lastTargetCheck = 0
		local TARGET_CHECK_INTERVAL = 1
		NPCTable.connections:add("heartbeat", RunService.Heartbeat, function(dt: number)
			if not NPCTable.hrp or NPCTable.dead then NPCTable.connections.cleanup() return end
			local now = tick()
			if now - lastTargetCheck >= TARGET_CHECK_INTERVAL and not NPCTable.target then
				findPotentialTargets()
				lastTargetCheck = now
			end
			BanditFuncs.movement(NPCTable)
			--vv combat vv
			if NPCTable.target and NPCTable.states.combat then
				behaviorFuncs.combatBehavior(NPCTable, NPCTable.target)
			else
				NPCTable.target = nil
				NPCTable.states.combat = false
			end
			task.wait()
		end)
	end

	NPCTable.connections:add("touched", NPCTable.detectionHB.Touched, function(part : Object) --This is when the entity detectionHB is touched		
		if NPCTable.active == true then return end
		local character = part:FindFirstAncestorOfClass("Model")
		if not character then return end
		local isValidtarget = character:IsDescendantOf(EntitiesFolder) and 
			not character:IsDescendantOf(NPCTable.instance) and 
			character:GetAttribute("EntityType") ~= "Bandit"
		--if part:IsDescendantOf(EntitiesFolder) and not part:IsDescendantOf(NPCTable.instance) and part.Parent:GetAttribute("EntityType") ~= "Bandit" then
		--	print(part.Parent)
		--end
		--print(part.Parent, part.Parent:GetAttribute("EntityType") ~= "Bandit")
		if isValidtarget then
			NPCTable.active = true
			NPCTable.states.wander = false
			handleHeartbeat()
		end
	end)

	for name, animObject in pairs(AnimationObjects) do
		NPCTable.animations[name] = NPCTable.humanoid:LoadAnimation(animObject:Clone())
	end

	local Party = {}
	local PartyKeys = {}

	local function handleWander()
		while NPCTable.states.wander == true and not NPCTable.dead do
			behaviorFuncs.wanderBehavior(NPCTable)
			task.wait()
		end
	end
	task.spawn(handleWander)
end

for _, entity in ipairs(CollectionService:GetTagged("Bandit")) do
	initializeNPC(entity)
end

CollectionService:GetInstanceAddedSignal("Bandit"):Connect(initializeNPC)