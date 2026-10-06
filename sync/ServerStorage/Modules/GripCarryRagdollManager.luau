-- Ragdoll Module
-- Made by Dev1n @ADRENALXNE
-- Edited and make 100X better by ME

local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")
local Debris = game:GetService("Debris")
local PhysicsService = game:GetService("PhysicsService")
local RunService = game:GetService("RunService")

local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local ItemsIndex = require(RS.Modules.Index.Items)
local HbTypes = require(game.ServerScriptService.Combat.hbTypes)

local Assets = RS:WaitForChild("Assets")
local ItemsFolder = RS:WaitForChild("Items")
local Events = RS:WaitForChild("Events")
local CarryEvent = Events:WaitForChild("Carry")
local GripEvent = Events:WaitForChild("Grip")
local CharacterHandlerEventBindable = Events.CharacterHandlerBindable
--local FinishedLoadingEvent : RemoteEvent = Events.FinishedLoading

local mapSpawnPoints = workspace.Map.SpawnPoints:GetChildren()

local stateType = Enum.HumanoidStateType

local RAGDOLL_NAME = 'RagdollConstraint'
local NOCOLLIDE_NAME = 'RagdollNoCollide'

-- Bump this whenever the file changes and check Output on server start — if this
-- line doesn't appear (or shows an old stamp), the Studio copy is stale and
-- whatever bug you're testing was never actually running the new code
print("[GripCarryRagdollManager] build 2026-07-12b loaded")

local noCollisionMap = {
	R15 = {
		Head = {'LeftUpperArm', 'LeftUpperLeg', 'LowerTorso', 'RightUpperArm', 'RightUpperLeg'},
		LeftFoot = {'LowerTorso', 'UpperTorso'},
		LeftHand = {'LowerTorso', 'UpperTorso'},
		RightFoot = {'LowerTorso', 'UpperTorso'},
		RightHand = {'LowerTorso', 'UpperTorso'},
		LeftLowerArm = {'LowerTorso', 'UpperTorso'},
		LeftLowerLeg = {'LowerTorso', 'UpperTorso'},
		LeftUpperArm = {'LeftUpperLeg', 'LowerTorso', 'UpperTorso', 'RightUpperArm', 'RightUpperLeg'},
		LeftUpperLeg = {'LowerTorso', 'UpperTorso', 'RightUpperLeg'},
		RightLowerArm = {'LowerTorso', 'UpperTorso'},
		RightLowerLeg = {'LowerTorso', 'UpperTorso'},
		RightUpperArm = {'RightUpperLeg', 'LowerTorso', 'UpperTorso', 'LeftUpperLeg'},
		RightUpperLeg = {'LowerTorso', 'UpperTorso'},
	},

	R6 = {
		Head = {'Left Arm', 'Left Leg', 'Torso', 'Right Arm', 'Right Leg'},
	}
}

local settings = {
	gripDistance = 8,
	carryDistance = 8,
	carryAnimation = "rbxassetid://120048922660293",
	unKnock = .15
}

local CarryAnim = script.CarryAnim
local CarryTarget = script.CarryTarget
local CarryInstigator = script.CarryInstigator

local function getMotors(character : Model) : {Motor6D}
	local t : {Motor6D} = {}
	local humanoid : Humanoid = character.Humanoid

	for _,part in character:GetChildren() do
		for _, descendant in part:GetChildren() do
			if descendant:IsA('Motor6D') then
				t[#t + 1] = descendant
			end
		end
	end

	return t
end

local function createNoCollisionConstraints(character, rigTypeName)
	if not noCollisionMap[rigTypeName] then return end

	for i, subMap in pairs(noCollisionMap[rigTypeName]) do
		for _, x in pairs(subMap) do
			local part0 = character:FindFirstChild(i)
			local part1 = character:FindFirstChild(x)

			-- Only create the constraint if BOTH parts still exist
			if part0 and part1 then
				local noCollision = Instance.new('NoCollisionConstraint')
				noCollision.Name = NOCOLLIDE_NAME
				noCollision.Part0 = part0
				noCollision.Part1 = part1
				noCollision.Parent = character
			end
		end
	end
end

-- Ragdoll Module
local Ragdoll = {}

Ragdoll.database = {
	mortorData = {},
	carryData = {},
	gripData = {},
	severdTorsoData = {},
	respawning = {}, -- characters mid-Respawn; blocks the HealthChanged recovery branch from hijacking the sequence
	ragdollStartedAt = {}, -- os.clock() a ragdoll began; lets the recovery branch enforce a minimum flop duration
}

local MIN_RAGDOLL_DURATION = 1.5 -- seconds a combat ragdoll must play before health-regen can auto-recover it

function Ragdoll.setUpRagdollTrue(Character : Model)
	if not Character or not Character:FindFirstChild("Humanoid") or not Character:FindFirstChild("AliveData") then return end
	if Ragdoll.database.mortorData[Character] then return end -- already ragdolled; a second pass would stack duplicate joints and orphan the first motor set
	print(Ragdoll.IsRagdolled(Character.Humanoid))
	print(Character.Name, " Is ragdolled")
	Ragdoll.database.ragdollStartedAt[Character] = os.clock()
	local motors = Ragdoll.CreateJoints(Character)
	Ragdoll.database.mortorData[Character] = motors
	Ragdoll.Ragdoll(Character)
	Ragdoll.SetMotorsEnabled(Character, motors, false)

	-- Failsafe tether: with its motors disabled the HumanoidRootPart can end up
	-- attached to nothing (especially when severed, where the root/waist joints
	-- are skipped). Being CanCollide false it then free-falls through the map and
	-- the engine silently deletes it at FallenPartsDestroyHeight — which is what
	-- was destroying corpses' roots and breaking respawn/equip. Weld it to the
	-- lower torso so it always follows the body; DestroyJoints cleans this up.
	local rootPart = Character:FindFirstChild("HumanoidRootPart")
	local tetherTo = Character:FindFirstChild("LowerTorso") or Character:FindFirstChild("UpperTorso") or Character:FindFirstChild("Torso")
	if rootPart and tetherTo then
		local tether = Instance.new("WeldConstraint")
		tether.Name = RAGDOLL_NAME
		tether.Part0 = rootPart
		tether.Part1 = tetherTo
		tether.Parent = rootPart
	end
	-- A severed character is MULTIPLE assemblies, and SetNetworkOwner only covers
	-- the assembly of the part it's called on. If the server owns one half while
	-- the victim's client still owns the other, the constraints spanning them are
	-- solved by neither peer properly — halves drag/rubber-band instead of
	-- flopping. Claim every assembly for the server (repeat calls on parts of the
	-- same assembly are harmless no-ops).
	if Players:GetPlayerFromCharacter(Character) then
		for _, part in ipairs(Character:GetChildren()) do
			if part:IsA("BasePart") and part:CanSetNetworkOwnership() then
				pcall(part.SetNetworkOwner, part, nil)
			end
		end
	end

	Character.AliveData:FindFirstChild("Ragdoll").Value = true
	CollectionService:AddTag(Character, "Ragdoll")
end

function Ragdoll.setUpRagdollFalse(Character : Model)
	if not Character or not Character:FindFirstChild("Humanoid") or not Character:FindFirstChild("AliveData") then return end
	if Character.Humanoid.Health <= 0 then return end

	local motors = Ragdoll.database.mortorData[Character]

	-- Prevent erroring if the character's motor data doesn't exist
	if not motors then 
		print(Character.Name, " has no motor data. Skipping un-ragdoll.")
		return 
	end

	print(Character.Name, " Is unRagdolled")
	Ragdoll.DestroyJoints(Character)
	Ragdoll.SetMotorsEnabled(Character, motors, true)
	Ragdoll.UnRagdoll(Character)
	Ragdoll.DestroyJoints(Character) -- Just a heads up, you call this twice in this function! You can probably delete this duplicate line.
	Ragdoll.database.mortorData[Character] = nil
	Ragdoll.database.ragdollStartedAt[Character] = nil
	Character.AliveData:FindFirstChild("Ragdoll").Value = false
	CollectionService:RemoveTag(Character, "Ragdoll")
	print(Ragdoll.database)
end
function Ragdoll.setUp(Character : Model)
	-- Guards against corpse clones: CollectionService tags survive :Clone(), so
	-- whatever tag-driven bootstrap calls this can re-fire on a stripped corpse
	-- that has no Humanoid/AliveData
	if Character:GetAttribute("IsCorpse") or not Character:FindFirstChild("Humanoid") or not Character:FindFirstChild("AliveData") then
		return
	end
	Character.Humanoid.RequiresNeck = false
	Character.Humanoid.BreakJointsOnDeath = false
	Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Dead, false)

	Character.Humanoid.HealthChanged:Connect(function()
		--if Character.Humanoid.Health <= 0 and not Ragdoll.database.mortorData[Character] then
		if Character.Humanoid.Health <= 0 then
			--Ragdoll.setUpRagdollTrue(Character)
			--task.wait(3)
			Ragdoll.Death(Character)
		elseif (Character.Humanoid.Health/Character.Humanoid.MaxHealth) >= .15 and Ragdoll.database.mortorData[Character] and not Ragdoll.database.respawning[Character] then
			-- FindFirstChild returns the BoolValue instance (always truthy), so the old
			-- "not FindFirstChild" check meant this recovery branch could never run.
			-- The respawning check stops this from un-ragdolling at the death spot the
			-- instant Respawn restores health, before it has reattached/teleported.
			-- A non-lethal hit (health stays well above 15%) used to get cancelled by
			-- this branch on the very next HealthChanged tick (e.g. passive regen),
			-- reverting the ragdoll before it ever visually played — "they just go
			-- back slightly" instead of a proper flop. Enforce a minimum flop time.
			local startedAt = Ragdoll.database.ragdollStartedAt[Character]
			local carried = Character.AliveData:FindFirstChild("Carried")
			if not (carried and carried.Value) and (not startedAt or os.clock() - startedAt >= MIN_RAGDOLL_DURATION) then
				Ragdoll.setUpRagdollFalse(Character)
			end
		end
	end)

	for _, part in ipairs(Character:GetDescendants()) do
		if part:IsA("BasePart") or part:IsA("MeshPart") then
			part.CollisionGroup = "Entity"
		end
	end

	print(Character.Name, " Has been Set Up")
end

--CollectionService:GetInstanceAddedSignal("HumanoidEntity"):Connect(Ragdoll.setUp)

--for _, Character in ipairs(CollectionService:GetTagged("HumanoidEntity")) do
--	Ragdoll.setUp(Character)
--end

-- Create joints for ragdoll
function Ragdoll.CreateJoints(character : Model) : {Motor6D}
	--if not character:IsA('Model') or not character:FindFirstChildOfClass('Humanoid') then
	--	return
	--end

	local rigType = character.Humanoid.RigType
	local motors = getMotors(character)

	createNoCollisionConstraints(character, rigType.Name)

	for _, motor in motors do
		print("Ragdoll.SeverdTorsoData: ", Ragdoll.database.severdTorsoData[character])
		if Ragdoll.database.severdTorsoData[character] == true then
			if not motor:IsA("Motor6D") or motor.Name == "RootJoint" or motor.Name == "Waist" then
				continue
			end
		end


		local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
		a0.Name, a1.Name = RAGDOLL_NAME, RAGDOLL_NAME
		a0.CFrame = motor.C0
		a1.CFrame = motor.C1
		a0.Parent = motor.Part0
		a1.Parent = motor.Part1

		local name = motor.Name:gsub('Right', '')
		name = name:gsub('Left', '')
		name = name:gsub('Joint', '')
		name = name:gsub(' ', '')

		local b = (script[rigType.Name]:FindFirstChild(name) or script[rigType.Name].Default):Clone()
		b.Name = RAGDOLL_NAME

		b.Attachment0 = a0
		b.Attachment1 = a1
		b.Parent = motor.Part1
	end

	return motors
end

-- Remove joints for ragdoll
function Ragdoll.DestroyJoints(character : Model)
	for _, descendant : Instance in character:GetDescendants() do
		-- Remove BallSockets and NoCollides, leave the additional Attachments
		if (descendant:IsA('Constraint') or descendant:IsA('WeldConstraint') or descendant:IsA('Attachment')) and descendant.Name == RAGDOLL_NAME
			or descendant:IsA("NoCollisionConstraint") and descendant.Name == NOCOLLIDE_NAME
		then
			descendant:Destroy()
		end
	end
end

-- Setup properties for Ragdoll
function Ragdoll.Ragdoll(character : Model)

	local rootPart : BasePart? = character.PrimaryPart
	local humanoid : Humanoid = character.Humanoid

	humanoid.WalkSpeed = 0
	humanoid.AutoRotate = false

	-- THE key line for player victims. Humanoid state (ChangeState) only affects
	-- whichever machine SIMULATES the character — for players that's their own
	-- client, so the server's ChangeState(Physics) below does nothing to them by
	-- itself. PlatformStand is a replicated PROPERTY, not a state: it shuts off
	-- the humanoid's stand-upright balancing on whatever peer owns the physics,
	-- so the body flops even if the ownership transfer below fails. This is why
	-- ragdolls worked on server-owned dummies but never on players.
	humanoid.PlatformStand = true

	-- Players own their own character's physics; without taking server ownership
	-- the Physics state, ragdoll constraints and BodyVelocities never actually
	-- simulate on player characters (NPCs are already server-owned).
	-- Must happen BEFORE ChangeState: changing state while the client still owns
	-- the humanoid is a no-op, and the server-side humanoid then resumes standing
	-- and balancing instead of flopping
	if rootPart and Players:GetPlayerFromCharacter(character) then
		-- Don't silently swallow failures anymore — a hidden throw here (anchored
		-- root, anchored part elsewhere in the mechanism) was exactly why players
		-- never ragdolled while dummies did. Surface the reason in Output.
		local canSet, reason = rootPart:CanSetNetworkOwnership()
		if canSet then
			rootPart:SetNetworkOwner(nil)
		else
			warn("[Ragdoll] cannot take network ownership of", character.Name, "-", reason)
			for _, part in ipairs(character:GetDescendants()) do
				if part:IsA("BasePart") and part.Anchored then
					warn("[Ragdoll] anchored part inside", character.Name, ":", part:GetFullName())
				end
			end
		end
	end

	-- Without this the humanoid state machine is free to auto-transition out of
	-- Physics (GettingUp/balance) and stand straight back up — which read as
	-- "the target never ragdolled". Re-enabled in UnRagdoll.
	humanoid:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false)

	humanoid:ChangeState(Enum.HumanoidStateType.Physics)

	-- Ownership transfer isn't instantaneous; the ChangeState above can get
	-- stomped by the client's last replicated state. Re-assert once the server
	-- is actually simulating — ownership included, in case something (an anchor
	-- toggle, a weld/joint change splitting the assembly) reverted it to auto.
	task.delay(0.1, function()
		if Ragdoll.database.mortorData[character] and humanoid.Parent then
			if rootPart and Players:GetPlayerFromCharacter(character) and rootPart:CanSetNetworkOwnership() then
				pcall(function()
					rootPart:SetNetworkOwner(nil)
				end)
			end
			pcall(function()
				humanoid:ChangeState(Enum.HumanoidStateType.Physics)
			end)
			print("[Ragdoll]", character.Name, "owner:", rootPart and rootPart:GetNetworkOwner(), "state:", humanoid:GetState())
		end
	end)

	rootPart.CanCollide = false
	rootPart.Massless = true
	character.Head.CanCollide = true
end

-- Reset properties for ragdoll
function Ragdoll.UnRagdoll(character : Model)
	local humanoid : Humanoid = character:FindFirstChild("Humanoid")
	local rootPart = character.PrimaryPart
	local head = character:FindFirstChild("Head")

	-- Verify the essential parts exist before manipulating them
	if humanoid and humanoid.Health > 0 and rootPart and head then
		humanoid.WalkSpeed = 16
		humanoid.AutoRotate = true
		rootPart.CanCollide = true
		head.CanCollide = false
		rootPart.Massless = false
		rootPart.Anchored = false

		-- Ragdoll.Ragdoll set this so the owning client's humanoid stopped
		-- balancing; without resetting it the player stays limp after recovery
		humanoid.PlatformStand = false

		-- Ragdoll.Ragdoll disabled this so the humanoid couldn't auto-recover
		humanoid:SetStateEnabled(stateType.GettingUp, true)

		if not rootPart:GetNetworkOwner() then
			if humanoid:GetState() ~= stateType.GettingUp then
				humanoid:ChangeState(stateType.GettingUp)
			end
		end

		-- Hand physics back to the owning client (no-op for NPCs)
		pcall(function()
			rootPart:SetNetworkOwnershipAuto()
		end)
	end
end

-- Set motor-set enabled
-- Set motor-set enabled
function Ragdoll.SetMotorsEnabled(character, motors : {Motor6D}, enabled : boolean)
	local isSevered = Ragdoll.database.severdTorsoData[character] == true

	-- Guard clause to prevent iterating over a nil value
	if not motors then return end

	for _, motor in motors do
		if not motor or not motor.Parent then
			continue
		end

		-- If severed, keep Waist disabled or enabled intentionally
		if isSevered and motor.Name == "Waist" then
			continue
		end

		motor.Enabled = enabled
	end
end

-- Check whether a humanoid is ragdolled or not
function Ragdoll.IsRagdolled(humanoid : Humanoid) : boolean
	return humanoid:GetState() == stateType.Physics
end

local function findNearestRagdolled(instigator)
	local closestEntity = nil
	local closestDistance = settings.carryDistance
	for i, char in ipairs(CollectionService:GetTagged("Ragdoll")) do
		if char == instigator then continue end
		if (instigator.HumanoidRootPart.Position - char.HumanoidRootPart.Position).Magnitude <= closestDistance then
			closestEntity = char
			closestDistance = (instigator.HumanoidRootPart.Position - char.HumanoidRootPart.Position).Magnitude
		end
	end
	return closestEntity
end

function Ragdoll.SetCharacterCollisions(character: Model, enabled: boolean, CollisionGroup : string)
	if not character then return end
	print("SERVER COLLISION GROUPS: ", PhysicsService:GetRegisteredCollisionGroups())
	-- Set collision for all BaseParts
	for _, part in ipairs(character:GetDescendants()) do
		--if part:IsA("BasePart") or part:IsA("MeshPart") then
		if part.Name == "HumanoidRootPart" or part:IsA("MeshPart") then
			--part.CanCollide = enabled
			--part.Massless = not enabled  -- Massless helps prevent physics glitches
			if not enabled then
				print("RAGDOLL")
				part.CollisionGroup = CollisionGroup
			else
				print("DEFAULT")
				part.CollisionGroup = "Entity"
			end
		end
	end

	-- Special handling for HumanoidRootPart
	if character:FindFirstChild("HumanoidRootPart") then
		character.HumanoidRootPart.CanCollide = enabled
	end
end

--function Ragdoll.SeverTorso(character : Model, sever : boolean)
--	local upper = character:FindFirstChild("UpperTorso")
--	if not upper then return end

--	-- Track state
--	Ragdoll.database.severdTorsoData[character] = sever

--	if sever then
--		-- 1. Disable Waist motor if it exists
--		local waistMotor = upper:FindFirstChild("Waist")
--		if waistMotor then
--			waistMotor.Enabled = false
--		end

--		-- 2. DESTROY the ragdoll constraint holding the torso together
--		for _, v in ipairs(character:GetDescendants()) do
--			if v:IsA("Constraint") and v.Name == RAGDOLL_NAME then
--				local a0 = v.Attachment0
--				local a1 = v.Attachment1

--				if a0 and a1 then
--					local p0 = a0.Parent
--					local p1 = a1.Parent

--					-- Waist joint = UpperTorso <-> LowerTorso
--					if (p0.Name == "UpperTorso" and p1.Name == "LowerTorso")
--						or (p0.Name == "LowerTorso" and p1.Name == "UpperTorso") then
--						v:Destroy()
--					end
--				end
--			end
--		end
--	end
--end


-- value = true reattaches the torso, value = false severs it
function Ragdoll.SeverTorso(character : Model, value : boolean)
	if not character then return end
	Ragdoll.database.severdTorsoData[character] = (not value) and true or nil
	-- Waist is a Motor6D INSIDE UpperTorso, not a direct child of the character —
	-- the old check looked for character.Waist and therefore never toggled the motor
	local upperTorso = character:FindFirstChild("UpperTorso")
	local waist = upperTorso and upperTorso:FindFirstChild("Waist")

	-- A disabled Motor6D is NOT the same as no joint at all — Roblox still holds
	-- Part0/Part1 rigidly at their last offset even with Enabled = false, which is
	-- the "weird connecting piece" still visibly linking the two halves. Destroying
	-- it is the only way to actually let them separate. Severed bodies are never
	-- repaired in place (they end up as a dissolving corpse clone, not a live
	-- character), so nothing ever needs the Waist motor back.
	if waist and not value then
		waist:Destroy()
	elseif waist then
		waist.Enabled = value
	end

	if not value then
		-- If the target was ALREADY ragdolled when severed (knocked down by an
		-- earlier hit), CreateJoints ran before the severed flag existed and a
		-- Waist BallSocket is holding the halves together — and the death's
		-- setUpRagdollTrue no-ops on the idempotence guard, so it never gets
		-- rebuilt. Destroy that leftover constraint or the body won't split.
		for _, v in ipairs(character:GetDescendants()) do
			if v:IsA("Constraint") and v.Name == RAGDOLL_NAME then
				local a0, a1 = v.Attachment0, v.Attachment1
				local p0 = a0 and a0.Parent
				local p1 = a1 and a1.Parent
				if p0 and p1
					and ((p0.Name == "UpperTorso" and p1.Name == "LowerTorso")
						or (p0.Name == "LowerTorso" and p1.Name == "UpperTorso")) then
					v:Destroy()
				end
			end
		end

		-- Destroying the Waist joint splits ONE server-owned assembly (the whole
		-- rig) into TWO. Network ownership is tracked per-assembly and is recomputed
		-- live on any structural change — it is NOT inherited from the assembly's
		-- prior state. On a player character, the newly-freed UpperTorso half
		-- reverts to automatic ownership resolution (typically back to that
		-- player's own client), so it never actually simulates as a ragdoll and
		-- just hangs rigid — this is exactly why severing looked fine on
		-- server-owned NPCs but broke specifically for players. Re-assert server
		-- ownership on the newly-split half explicitly.
		if upperTorso and Players:GetPlayerFromCharacter(character) then
			pcall(function()
				upperTorso:SetNetworkOwner(nil)
			end)
		end
	end
end

--[[
function Ragdoll.SeverTorso(character: Model)
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if not humanoid then return end

	local hrp = character:FindFirstChild("HumanoidRootPart")
	local upper = character:FindFirstChild("UpperTorso")
	local lower = character:FindFirstChild("LowerTorso")

	if not hrp or not upper or not lower then return end

	-- Cache joints
	local rootJoint = hrp:FindFirstChild("RootJoint")
	local waist = upper:FindFirstChild("Waist")

	Ragdoll.database.waistData[character] = {
		rootC0 = rootJoint and rootJoint.C0,
		rootC1 = rootJoint and rootJoint.C1,
		waistC0 = waist and waist.C0,
		waistC1 = waist and waist.C1,
	}

	-- DESTROY controlling joints
	if rootJoint then rootJoint:Destroy() end
	if waist then waist:Destroy() end

	-- Detach HRP completely
	hrp.Anchored = false
	hrp.Massless = true
	hrp.CanCollide = false

	-- Make sure torsos simulate independently
	upper.Massless = false
	lower.Massless = false

	-- Force physics state
	humanoid:ChangeState(Enum.HumanoidStateType.Physics)

	-- Add opposing impulses
	upper:ApplyImpulse(upper.CFrame.LookVector * 35 + Vector3.new(0, 25, 0))
	lower:ApplyImpulse(-upper.CFrame.LookVector * 55 + Vector3.new(0, 10, 0))
end
]]

--[[
function Ragdoll.ReattachTorso(character: Model)
	local data = Ragdoll.database.waistData[character]
	if not data then return end

	local hrp = character:FindFirstChild("HumanoidRootPart")
	local upper = character:FindFirstChild("UpperTorso")
	local lower = character:FindFirstChild("LowerTorso")

	if not hrp or not upper or not lower then return end

	-- Clean constraints
	for _, v in ipairs(character:GetDescendants()) do
		if v:IsA("Constraint") and v.Name == "Severed" then
			v:Destroy()
		end
	end

	-- Restore RootJoint
	local rootJoint = Instance.new("Motor6D")
	rootJoint.Name = "RootJoint"
	rootJoint.Part0 = hrp
	rootJoint.Part1 = lower
	rootJoint.C0 = data.rootC0
	rootJoint.C1 = data.rootC1
	rootJoint.Parent = hrp

	-- Restore Waist
	local waist = Instance.new("Motor6D")
	waist.Name = "Waist"
	waist.Part0 = lower
	waist.Part1 = upper
	waist.C0 = data.waistC0
	waist.C1 = data.waistC1
	waist.Parent = lower

	hrp.Massless = false
	hrp.CanCollide = true

	Ragdoll.database.waistData[character] = nil
end
]]
--====================^^^^^Ragdoll^^^^^====================--
--====================VVVVVCarry/Grip/Death/RespawnVVVVV====================--

function Ragdoll.Carry(instigator : Model)
	if not instigator:FindFirstChild("HumanoidRootPart") then return end
	if instigator.AliveData.Carrying.Value then
		for _, track in ipairs(instigator.Humanoid:GetPlayingAnimationTracks()) do
			track:Stop()
		end

		-- Drop logic
		local target = Ragdoll.database.carryData[instigator]
		if target and target:FindFirstChild("HumanoidRootPart") then
			-- Cleanup weld
			local weld = instigator.UpperTorso:FindFirstChild("CarryWeld")
			if weld then weld:Destroy() end

			target.HumanoidRootPart.Anchored = false
			--target.HumanoidRootPart:SetNetworkOwner(nil)
			Ragdoll.SetCharacterCollisions(target, true)

			-- Reset states
			instigator.AliveData.Carrying.Value = false
			target.AliveData.Carried.Value = false
			Ragdoll.database.carryData[instigator] = nil

			-- Reset network ownership
			target.Humanoid.PlatformStand = false
			target.HumanoidRootPart.Massless = false

			-- Stop animations
			for _, track in ipairs(target.Humanoid:GetPlayingAnimationTracks()) do
				track:Stop()
			end

			-- Re-ragdoll if needed
			if (target.Humanoid.Health/target.Humanoid.MaxHealth) < .15 and Ragdoll.database.mortorData[target] then
				Ragdoll.setUpRagdollTrue(target)
			else
				Ragdoll.setUpRagdollFalse(target)
			end
		end
	else
		-- Pickup logic
		local target = findNearestRagdolled(instigator)
		if target and target:FindFirstChild("HumanoidRootPart") then
			Ragdoll.SetCharacterCollisions(target, false, "NonCollideEntity")
			-- Set states
			instigator.AliveData.Carrying.Value = true
			target.AliveData.Carried.Value = true
			Ragdoll.database.carryData[instigator] = target
			--[[
			target.HumanoidRootPart.CFrame = instigator.HumanoidRootPart.CFrame
			target.HumanoidRootPart.CFrame = CFrame.lookAt(
				target.HumanoidRootPart.Position,
				instigator.HumanoidRootPart.Position
			) * CFrame.new(0, 0, 0) -- Offset behind/above
				* CFrame.Angles(math.rad(180), 0, 0) -- Upside down + rotated
			]]
			target.HumanoidRootPart.CFrame = instigator.HumanoidRootPart.CFrame * CFrame.new(1.5, 1.75, .5) * CFrame.Angles(math.rad(-90), math.rad(0), math.rad(180))
			-- Create constraint
			local weld = Instance.new("WeldConstraint")
			weld.Part0 = instigator.UpperTorso
			weld.Part1 = target.HumanoidRootPart
			weld.Name = "CarryWeld"
			weld.Parent = instigator.UpperTorso

			target.Humanoid.PlatformStand = true
			target.HumanoidRootPart.Massless = true

			-- Unragdoll
			if Ragdoll.database.mortorData[target] then
				Ragdoll.SetMotorsEnabled(target, Ragdoll.database.mortorData[target], true)
				--Ragdoll.DestroyJoints(target)
				--Ragdoll.UnRagdoll(target)
			end

			-- Play animations
			print("=============================================================")
			local carryTarget = target.Humanoid.Animator:LoadAnimation(CarryTarget)
			carryTarget:Play()
			local carryInstigator = instigator.Humanoid.Animator:LoadAnimation(CarryInstigator)
			carryInstigator:Play()
		end
	end
end

--====================^^^^^Carry^^^^^====================--
--====================VVVVVGrip/Death/RespawnVVVVV====================--

function Ragdoll.Grip(instigator : Model)
	if instigator.AliveData.Gripping.Value then
		--Cancel Gripping
		local target = Ragdoll.database.gripData[instigator]
		if target then
			instigator.AliveData.Gripping.Value = false
			target.AliveData.Gripped.Value = false
			instigator.Humanoid.AutoRotate = true
			target.Humanoid.AutoRotate = true
			instigator.HumanoidRootPart.Anchored = false
			target.HumanoidRootPart.Anchored = false
			Ragdoll.database.gripData[instigator] = nil

			for _, track in ipairs(target.Humanoid:GetPlayingAnimationTracks()) do
				track:Stop()
			end
			for _, track in ipairs(instigator.Humanoid:GetPlayingAnimationTracks()) do
				track:Stop()
			end

			if (target.Humanoid.Health/target.Humanoid.MaxHealth) < .15 and Ragdoll.database.mortorData[target] then
				Ragdoll.setUpRagdollTrue(target)
			else
				Ragdoll.setUpRagdollFalse(target)
			end
		end
	else
		local target = findNearestRagdolled(instigator)
		if target then
			instigator.AliveData.Gripping.Value = true
			target.AliveData.Gripped.Value = true
			Ragdoll.database.gripData[instigator] = target
			Ragdoll.UnRagdoll(instigator)
			--local flag
			--task.spawn(function()
			--	--Do Grip animation unless canceled/stopped
			--end)robl
			Ragdoll.DestroyJoints(target)
			-- Unragdoll
			if Ragdoll.database.mortorData[target] then
				Ragdoll.SetMotorsEnabled(target, Ragdoll.database.mortorData[target], true)
				--Ragdoll.DestroyJoints(target)
				--Ragdoll.UnRagdoll(target)
			end
			Ragdoll.DestroyJoints(target)

			instigator.Humanoid.AutoRotate = false
			target.Humanoid.AutoRotate = false
			instigator.HumanoidRootPart.Anchored = true
			target.HumanoidRootPart.Anchored = true

			--Positioning for animation

			local weapon = InventoryManager.dataBase.equippedItem[instigator]
			print(InventoryManager.dataBase)
			print(weapon)
			local weaponAnims = ItemsIndex.Index[weapon].Animations

			local InstigatorGrip
			local TargetGrip
			if weaponAnims.GripInstigator then
				InstigatorGrip = Instance.new("Animation")
				InstigatorGrip.AnimationId = weaponAnims.GripInstigator

				TargetGrip = Instance.new("Animation")
				TargetGrip.AnimationId = weaponAnims.GripTarget
			else
				InstigatorGrip = script.GripInstigator
				TargetGrip = script.GripTarget
			end
			-- Play animations
			local instigatorAnim = instigator.Humanoid.Animator:LoadAnimation(InstigatorGrip)
			local targetAnim = target.Humanoid.Animator:LoadAnimation(TargetGrip)
			--target.HumanoidRootPart.CFrame = instigator.HumanoidRootPart.CFrame * CFrame.new(0, -2.5, -4.5) * CFrame.Angles(math.rad(90), math.rad(0), math.rad(180))
			--target.HumanoidRootPart.CFrame = instigator.HumanoidRootPart.CFrame * CFrame.new(0, 0, -3)
			instigatorAnim:Play()
			targetAnim:Play()
			target.HumanoidRootPart.CFrame = instigator.HumanoidRootPart.CFrame * CFrame.new(0, 0, -6)
			--target.HumanoidRootPart.CFrame = instigator.HumanoidRootPart.CFrame * CFrame.new(0, 0, 0)

			--Wait for animations
			while instigatorAnim.IsPlaying do --Also check for if the instigator gets stunned at all
				task.wait()
				if not Ragdoll.database.gripData[instigator] then return end --Stop the grip
			end
			--target.HumanoidRootPart.MidpointVFX.BloodSplat:Emit(15)

			--Health Pack
			local healthPack = instigator.Humanoid.MaxHealth * .4
			instigator.Humanoid.Health += healthPack

			instigator.AliveData.Gripping.Value = false
			target.AliveData.Gripped.Value = false
			instigator.Humanoid.AutoRotate = true
			target.Humanoid.AutoRotate = true
			instigator.HumanoidRootPart.Anchored = false
			target.HumanoidRootPart.Anchored = false
			target.AliveData:FindFirstChild("Dying").Value = true
			Ragdoll.Death(target)

			InstigatorGrip:Destroy()
			TargetGrip:Destroy()
		end
	end
end

--====================^^^^^Grip^^^^^====================--
--====================VVVVVDeath/RespawnVVVVV====================--
--[[
function Ragdoll.spawn(player)
	print("Sspawn Manager for player: ", player)
	if player.PlayerData.PlayerInfo.SpawnLocation.Value == "" or player.PlayerData.PlayerInfo.SpawnLocation.Value == nil then player.PlayerData.PlayerInfo.SpawnLocation.Value = "Default"; Ragdoll.spawn(player) return end

	local locations = {}
	for i, v in ipairs(mapSpawnPoints) do
		if v.Name == player.PlayerData.PlayerInfo.SpawnLocation.Value then
			table.insert(locations, v)
		end
	end
	player.Character.HumanoidRootPart.CFrame = locations[math.random(1, #locations)].CFrame
end
]]

function Ragdoll.spawn(player)
	local targetCFrame = mapSpawnPoints[math.random(1, #mapSpawnPoints)].CFrame
	player:PivotTo(targetCFrame)
end

-- Force a character back to the same state a freshly spawned one has. Last line
-- of defense on respawn: even if un-ragdolling partially failed (lost motor
-- data, stale severed flag, leftover constraints or movers from whatever killed
-- them), the character must come back playable.
function Ragdoll.RestoreSpawnDefaults(character : Model)
	if not character then return end
	local humanoid = character:FindFirstChild("Humanoid")
	local rootPart = character:FindFirstChild("HumanoidRootPart")
	local head = character:FindFirstChild("Head")

	-- Stale ragdoll bookkeeping
	Ragdoll.database.mortorData[character] = nil
	Ragdoll.database.severdTorsoData[character] = nil
	CollectionService:RemoveTag(character, "Ragdoll")

	-- Every motor back on (covers motors missed when motor data was lost),
	-- leftover ragdoll constraints/attachments and movers destroyed,
	-- collision groups and transparency back to spawn state
	for _, descendant in ipairs(character:GetDescendants()) do
		if descendant:IsA("Motor6D") then
			descendant.Enabled = true
		elseif (descendant:IsA("Constraint") or descendant:IsA("WeldConstraint") or descendant:IsA("Attachment")) and descendant.Name == RAGDOLL_NAME
			or descendant:IsA("NoCollisionConstraint") and descendant.Name == NOCOLLIDE_NAME
			or descendant:IsA("BodyVelocity") or descendant:IsA("BodyGyro") then
			descendant:Destroy()
		elseif descendant:IsA("BasePart") then
			descendant.CollisionGroup = "Entity"
			if descendant:IsA("MeshPart") then
				descendant.Transparency = 0
			end
		end
	end

	-- Humanoid back to defaults
	if humanoid then
		humanoid.WalkSpeed = 16
		humanoid.AutoRotate = true
		humanoid.PlatformStand = false
		if humanoid.Health <= 0 then
			humanoid.Health = humanoid.MaxHealth
		end
	end

	-- Root part back to defaults
	if rootPart then
		rootPart.Anchored = false
		rootPart.CanCollide = true
		rootPart.Massless = false
	end
	if head then
		head.CanCollide = false
	end

	-- All AliveData flags back to a fresh spawn's (everything off)
	local aliveData = character:FindFirstChild("AliveData")
	if aliveData then
		for _, v in ipairs(aliveData:GetChildren()) do
			if v:IsA("BoolValue") then
				v.Value = false
			end
		end
	end
end

local function coolDeathStuff(entity : Model)
	task.spawn(function()
		for j = 1, 20 do
			for i, v in ipairs(entity:GetDescendants()) do
				if v:IsA("MeshPart") then
					v.Transparency += .05
				end
			end
			task.wait(.05)
		end
	end)

	-- Guarded: the stripped corpse clone may be missing the VFX by the time this runs
	local upperTorso = entity:FindFirstChild("UpperTorso")
	local midpoint = upperTorso and upperTorso:FindFirstChild("MidpointVFX")
	local dissolve = midpoint and midpoint:FindFirstChild("Dissolve")
	if dissolve then
		dissolve:Emit(30)
	end
end

-- Full respawn, exactly like joining the game. Repairing the dead ragdoll in
-- place (un-ragdoll, reattach halves, teleport, ownership handback) kept
-- producing stuck/detached bodies — the corpse stays behind as a stripped clone
-- instead, and the player gets a factory-fresh character from the same
-- CharacterAdded pipeline PlayerJoin runs at join time.
function Ragdoll.Respawn(character : Model)
	local playerObject = Players:GetPlayerFromCharacter(character)
	if not playerObject then return end

	playerObject.Character.AliveData.ForceAction.Value = true

	-- Corpse snapshot: no scripts, no AliveData, no leftover movers. Keeps the
	-- disabled Motor6Ds, ragdoll constraints and HRP tether, so it lies where
	-- the body fell.
	-- IMPORTANT: keep the Humanoid. Roblox ties classic Shirt/Pants texture
	-- rendering to the character having a live Humanoid — destroying it here
	-- was making every corpse's clothes disappear. It's harmless to keep: the
	-- clone already has Health 0, is already ragdolled (Physics state, GettingUp
	-- disabled), and every Script/LocalScript that could ever drive it is
	-- destroyed below, so nothing can reconnect to its events or move it.
	character.Archivable = true
	local ok, corpse = pcall(function()
		return character:Clone()
	end)
	if ok and corpse then
		for _, descendant in ipairs(corpse:GetDescendants()) do
			if descendant:IsA("Script") or descendant:IsA("LocalScript")
				or descendant:IsA("BodyVelocity") or descendant:IsA("BodyGyro")
				or descendant:IsA("Tool")
				or descendant.Name == "AliveData" then
				descendant:Destroy()
			end
		end

		-- CollectionService tags (and "HumanoidEntity"-style bootstrap hooks) survive
		-- :Clone(); strip them and mark the corpse so nothing that scans tagged/live
		-- entities (setUp, hbTypes, target/hitbox logic) touches it again
		for _, tag in ipairs(CollectionService:GetTags(corpse)) do
			CollectionService:RemoveTag(corpse, tag)
		end
		corpse:SetAttribute("IsCorpse", true)

		-- Keeping the Humanoid alive (above) wasn't enough on its own — the corpse
		-- still sometimes lost its Shirt/Pants. Belt-and-suspenders: explicitly clone
		-- fresh Shirt/Pants straight off the live character and force them onto the
		-- corpse, instead of trusting :Clone() to have carried working copies over.
		for _, className in ipairs({"Shirt", "Pants"}) do
			local liveClothing = character:FindFirstChildOfClass(className)
			if liveClothing then
				local corpseClothing = corpse:FindFirstChildOfClass(className)
				if corpseClothing then
					corpseClothing:Destroy()
				end
				local clonedClothing = liveClothing:Clone()
				clonedClothing.Parent = corpse
			end
		end

		-- hbTypes' magnitudeRangeCheck (combat hit/target detection) finds the corpse
		-- by physical proximity (GetPartBoundsInRadius-style spatial query), not by
		-- hierarchy or tags — parenting it outside Entities and detagging it didn't
		-- stop that. CanQuery = false is the Roblox flag that excludes a part from
		-- spatial queries entirely while it stays visible/collidable
		for _, part in ipairs(corpse:GetDescendants()) do
			if part:IsA("BasePart") then
				part.CanQuery = false
			end
		end

		-- Humanoid:SetStateEnabled(...) flags do NOT survive :Clone() — only real
		-- properties do. The live character had GettingUp/Dead disabled (Ragdoll.Ragdoll
		-- / Ragdoll.setUp) so it stays limp; the corpse clone silently resets to
		-- Roblox's defaults for those, and after a few seconds its own Humanoid state
		-- machine tries to recover/stand on its own — the "props up and spins" glitch.
		-- Re-apply the same lockdown directly on the clone's Humanoid.
		local corpseHumanoid = corpse:FindFirstChildOfClass("Humanoid")
		if corpseHumanoid then
			corpseHumanoid.PlatformStand = true
			corpseHumanoid:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false)
			corpseHumanoid:SetStateEnabled(Enum.HumanoidStateType.Dead, false)
			corpseHumanoid:ChangeState(Enum.HumanoidStateType.Physics)
		end

		-- Explicit SetNetworkOwner calls don't carry over to the clone's parts either
		-- (they're new Instances) — ownership would otherwise resolve automatically to
		-- whichever client is nearest, and an untended corpse with no script watching
		-- it can then desync/jitter under that client's simulation.
		for _, part in ipairs(corpse:GetDescendants()) do
			if part:IsA("BasePart") and part:CanSetNetworkOwnership() then
				pcall(part.SetNetworkOwner, part, nil)
			end
		end

		corpse.Name = character.Name .. "_Corpse"
		-- NOT Workspace.Entities: hitboxes and target scans must never see corpses
		corpse.Parent = workspace
		Debris:AddItem(corpse, 10)
		task.delay(9, coolDeathStuff, corpse) -- dissolve through its last second
	end

	-- Destroys the old ragdolled model and re-runs the whole PlayerJoin
	-- CharacterAdded pipeline (description, starter assets, Entities parenting,
	-- Defaults.SetUp) — the CharacterRemoving hook wipes the old model's
	-- entries from Ragdoll.database
	local loaded = pcall(function()
		playerObject:LoadCharacter()
	end)
	if not loaded then
		warn("LoadCharacter failed for", playerObject)
		return
	end

	local newCharacter = playerObject.Character or playerObject.CharacterAdded:Wait()

	-- PlayerJoin's onCharacterAdded calls Players:GetHumanoidDescriptionFromUserIdAsync
	-- and Humanoid:ApplyDescriptionAsync (both yielding) BEFORE parenting into
	-- Workspace.Entities and running Defaults.SetUp. LoadCharacter() can return
	-- before that tail finishes, so grabbing the character immediately here races
	-- it — if Defaults.SetUp sets any AliveData flags as part of its own spawn
	-- init, it can finish AFTER us and clobber whatever we set. Wait for the
	-- Entities parenting (the last thing before Defaults.SetUp runs) plus a short
	-- buffer so that pipeline has actually finished before we touch anything.
	local deadline = os.clock() + 5
	while newCharacter.Parent ~= workspace.Entities and os.clock() < deadline do
		RunService.Heartbeat:Wait()
	end
	for _ = 1, 3 do
		RunService.Heartbeat:Wait()
	end

	-- Don't trust whatever AliveData values happen to be baked into the
	-- StarterCharacter template (e.g. saved mid-cutscene with Cutscene/ForceAction/
	-- Stun stuck true) — a fresh character must start fully action-capable
	-- regardless of template state. Runs LAST, after the join pipeline's own
	-- Defaults.SetUp, so it authoritatively overrides anything left set there.
	Ragdoll.RestoreSpawnDefaults(newCharacter)

	-- Same loadout call FinishedLoading fires on join: gear, techniques, health,
	-- teleport to a map spawn point, re-equip (CharacterManager "Character" branch)
	local selected = playerObject.PlayerData.PlayerInfo.SelectedCharacter.Value
	if selected == nil or selected == "" or selected == " " then
		selected = "RedMonster"
	end

	print("Respawned Start: ", playerObject)
	--FinishedLoadingEvent:FireClient(playerObject, "Respawned")

	--task.wait(.1)

	CharacterHandlerEventBindable:Fire(playerObject, "Character", selected)

	playerObject.Character.AliveData.ForceAction.Value = false
	print("Respawned End")
end

--[[
function Ragdoll.Respawn(player : Model)
	local targetCFrame = mapSpawnPoints[math.random(1, #mapSpawnPoints)].CFrame
	player:PivotTo(targetCFrame)
	
	for _, track in ipairs(player.Humanoid:GetPlayingAnimationTracks()) do
		track:Stop()
	end
	
	Ragdoll.setUpRagdollFalse(player)
	
	player.Humanoid.Health = player.Humanoid.MaxHealth
	player.AliveData.Dying.Value = false
	
	for i, v in ipairs(player:GetDescendants()) do
		if v:IsA("MeshPart") then
			v.Transparency = 0
		end
	end
	
	--CharacterManager.Respawn(Players:GetPlayerFromCharacter(player))
	CharacterHandlerEventBindable:Fire(Players:GetPlayerFromCharacter(player), "Respawn")
	--[[
	for _, part in ipairs(player:GetChildren()) do
		if part:IsA("BasePart") then
			part.Velocity = Vector3.new()
			part.RotVelocity = Vector3.new()
		elseif part:IsA("MeshPart") then
			print("For Loop part: ", part)
			part.Transparency = 0
		end
	end
	]]
--end
--]]

local deathInProgress = {}

function Ragdoll.Death(entity : Model)
	print(entity)
	-- HealthChanged can fire repeatedly at <= 0; AliveData.Dying can't be the guard
	-- because CombatManager.calculateDmg pre-sets it BEFORE the damage even lands
	if deathInProgress[entity] then return end
	deathInProgress[entity] = true

	entity.AliveData.Dying.Value = true

	do
		local deadPlr = Players:GetPlayerFromCharacter(entity)
		local deadPlrInfo = deadPlr and deadPlr:FindFirstChild("PlayerData") and deadPlr.PlayerData:FindFirstChild("PlayerInfo")
		if deadPlrInfo and deadPlrInfo.SelectedCharacter.Value == "FallenNobel" then
			HbTypes.replicateToSingleClient(entity, {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Fallen_Nobel_Death"})
		end
	end

	-- Skills (Thrust Barrage, Skewering Impact, Beat Down, ...) hold
	-- SkillActive/ForceAction/Cutscene true and sometimes anchor the
	-- HumanoidRootPart for the length of their own windup/animation, and none
	-- of them watch for death mid-cast — a death landing inside that window
	-- previously left those flags/the anchor in place until the skill's own
	-- task.wait/marker chain happened to finish seconds later, fighting the
	-- ragdoll physics set below and reading as "still standing/mobile" for a
	-- few seconds before actually ragdolling. CharacterManager.Respawn already
	-- clears these on respawn; clearing them here too means death itself (not
	-- just the later respawn) releases any mid-skill lock immediately.
	entity.AliveData.SkillActive.Value = false
	entity.AliveData.ForceAction.Value = false
	entity.AliveData.Cutscene.Value = false
	if entity:FindFirstChild("HumanoidRootPart") then
		entity.HumanoidRootPart.Anchored = false
	end

	Ragdoll.setUpRagdollTrue(entity)

	local plr = Players:GetPlayerFromCharacter(entity)

	-- Mode previously only got cleared 5s later, inside Respawn's "Character" bindable
	-- fire — for that whole window a player who died mid-Mode kept the Mode UI
	-- (including the Slot4/5 ability buttons) fully visible. Clear it here instead, right
	-- at the moment of death. Setting Mode.Value = false is a real value change, so it
	-- fires ModeListener's existing mode.Changed connection, which tells the client
	-- to hide the UI via the same "End Mode" event Respawn would eventually send anyway.
	-- Only do any of this if they were ACTUALLY in Mode — this used to run
	-- unconditionally on every death, which wiped ModeBar's charge progress even
	-- for a death that had nothing to do with Mode (still just building toward
	-- activating it).
	if plr and plr:FindFirstChild("PlayerData") then
		local playerInfo = plr.PlayerData:FindFirstChild("PlayerInfo")
		if playerInfo and playerInfo.Mode.Value then
			playerInfo.Mode.Value = false
			playerInfo.ModeBar.Value = 0

			local techniques = plr.PlayerData:FindFirstChild("Techniques")
			if techniques then
				techniques.TechniqueSlot4.Value = "nil"
				techniques.TechniqueSlot5.Value = "nil"
			end
		end
	end

	-- Severed halves get extra time lying apart before dissolving; a plain
	-- (non-severed) ragdoll kill keeps the original quick dissolve. Also used
	-- below to push out the NPC's Debris cleanup so it can't destroy the model
	-- out from under a dissolve that hasn't even started playing yet
	local dissolveDelay = Ragdoll.database.severdTorsoData[entity] and 10 or 3

	-- NPCs dissolve where they fell. Player bodies stay visible: at the 5s mark
	-- Respawn snapshots them into a corpse clone that lingers ~10s and runs this
	-- same dissolve through its final second instead
	if plr == nil then
		task.spawn(function()
			task.wait(dissolveDelay)
			coolDeathStuff(entity)
		end)
	end

	if plr ~= nil then
		local dropCFrame = entity:FindFirstChild("HumanoidRootPart") and entity.HumanoidRootPart.CFrame
		task.spawn(function()
			-- ToolManager is keyed by Character everywhere else in the codebase
			-- (GetWeapon(character, 1), GetAllHoslteredWeapons(character), etc.) —
			-- this was passing `plr` (the Player), which never matches any entry,
			-- so GetAllWeapons silently returned nothing and no weapon ever dropped.
			local weapons = ToolManager.GetAllWeapons(entity)
			if not weapons or not dropCFrame then return end

			for _, weapon in ipairs(weapons) do
				-- GetAllWeapons may hand back names or Tool instances; normalize to a name
				-- so we can pull a fresh, ownerless copy out of Assets.Items to drop
				local weaponName = typeof(weapon) == "string" and weapon or weapon.Name
				local template = ItemsFolder:FindFirstChild(weaponName)
				if not template then continue end

				local drop = template:Clone()

				local ok = pcall(function()
					drop:PivotTo(dropCFrame)
				end)
				if not ok then
					local handle = drop:IsA("BasePart") and drop or drop:FindFirstChild("Handle")
					if handle then handle.CFrame = dropCFrame end
				end

				-- Only ONE part should actually collide with the ground. Every part of a
				-- rigidly-welded model reporting CanCollide = true makes them each resolve
				-- their own contact with the floor independently even though they're all
				-- locked together — the assembly fights itself and teeters/sways on
				-- whichever point touches first instead of settling flat. Leaving the rest
				-- CanCollide = false still lets them ride along visually via the weld.
				local collisionPart = drop:IsA("BasePart") and drop
					or drop.PrimaryPart
					or drop:FindFirstChild("Handle")

				for _, part in ipairs(drop:IsA("BasePart") and {drop} or drop:GetDescendants()) do
					if part:IsA("BasePart") then
						part.Anchored = false
						part.CanCollide = (part == collisionPart)
					end
				end

				-- Fallback: nothing named "Handle" and no PrimaryPart set — pick the
				-- largest part by volume so the drop still has some collision instead of
				-- silently phasing through the floor
				if not collisionPart and not drop:IsA("BasePart") then
					local largest, largestVolume = nil, -1
					for _, part in ipairs(drop:GetDescendants()) do
						if part:IsA("BasePart") then
							local volume = part.Size.X * part.Size.Y * part.Size.Z
							if volume > largestVolume then
								largest, largestVolume = part, volume
							end
						end
					end
					if largest then largest.CanCollide = true end
				end

				drop.Parent = workspace
				Debris:AddItem(drop, 45)
			end
		end)
		task.wait(5)
		local ok, err = pcall(Ragdoll.Respawn, entity)
		deathInProgress[entity] = nil
		if not ok then
			warn("Respawn failed for", entity, err)
		end
		return
	end
	--Handle NPC Death: clean up well after the dissolve (coolDeathStuff's fade
	-- loop takes ~1s) has had time to actually play, not at a flat 10s that a
	-- severed dummy's longer dissolveDelay could otherwise race
	Debris:AddItem(entity, dissolveDelay + 3)
	deathInProgress[entity] = nil
end

CarryEvent.OnServerEvent:Connect(function(player)
	Ragdoll.Carry(player.Character)
end)

GripEvent.OnServerEvent:Connect(function(player)
	Ragdoll.Grip(player.Character)
end)

return Ragdoll