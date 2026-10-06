local RunService = game:GetService("RunService")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
--local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local InstigatorAnimation = script.Instigator
local InstigatorChargeAnimation = script.InstigatorCharge

local MirrageDance = {}

local properties = {
	action = "Mirage Dance",
	category = "MeleeDefaults",
	ModuleName = "North God",
	FunctionName = "MirageDance",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	damage = 30,
	--status = 1,
}

local propertiesActive = {
	action = "Mirage Dance",
	category = "MeleeDefaults",
	ModuleName = "North God",
	FunctionName = "MirageDance",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	damage = 30,
}

local propertiesThrust = {
	action = "Mirage Dance",
	category = "MeleeDefaults",
	ModuleName = "North God",
	FunctionName = "MirageDance",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	damage = 10,
}

--local properties = {
--	action = "Mirage Dance",
--	category = "MeleeDefaults",
--	ModuleName = "North God",
--	FunctionName = "MirageDance",
--	blockBreaker = false,
--	parriable = false,
--	nullParry = false,
--	damage = 30,
--	active = true
--}

local dashDuration = .25
local dashSpeed = 175

function MirrageDance.Activate(character)
	character.AliveData.SkillActive.Value = true

	CombatManager.TechniqueQueueMod(character, true)

	local target = hbTypes.magnitudeCheck(character, {range = 35, angle = 75}, "Target")

	--if not target or type(target) == "table" then character.AliveData.SkillActive.Value = false return "No Target" end
	if not target then character.AliveData.SkillActive.Value = false
		CombatManager.UnlockPlayers(character, nil)
		character.AliveData.SkillActive.Value = false
		return "No Target"
	end
	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")

	local newProps = table.clone(properties)
	--newProps.weapon = InventoryManager.dataBase.equippedItem[character]
	newProps.weapon = ToolManager.dataBase.modelNames[character][1]
	newProps.target = target
	newProps.status = 1
	hbTypes.replicateToAllClients(character, newProps, true, 1)

	GripCarryRagdollManager.SetCharacterCollisions(character, true)

	local instigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorChargeAnimation)
	local instigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)

	character.AliveData.Speed.Value = 28 --36
	character.AliveData.DashSpeed.Value = 175
	character.AliveData.ForceSpeed.Value = true
	character.AliveData.ForceDashSpeed.Value = true

	task.wait(3.6)

	character.AliveData.ForceSpeed.Value = false
	character.AliveData.ForceDashSpeed.Value = false

	--InstigatorAnimation:GetMarkerReachedSignal("Attack"):Connect(function(obs)

	--end)

	--instigatorChargeTrack.Ended:Connect(function()

	--	instigatorTrack:Play()
	--end)

	instigatorChargeTrack:Play()

	task.spawn(function()
		local bodyVelocity = Instance.new("BodyVelocity")
		bodyVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
		bodyVelocity.Parent = character.HumanoidRootPart

		local startTime = tick()
		local elapsed = 0

		--character.HumanoidRootPart.Bottom.Dust:Emit(30)
		character.UpperTorso.Bottom.Dust:Emit(30)
		GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
		while elapsed < dashDuration do
			elapsed = tick() - startTime
			local t = elapsed / dashDuration
			local speed = dashSpeed * (1 - t) * (1 - t) + 5
			bodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * speed
			RunService.Heartbeat:Wait()
		end
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		bodyVelocity:Destroy()
	end)

	task.wait(.125)
	character.AliveData.ForceAction.Value = true
	repeat
		task.wait(.05)
		target = hbTypes.magnitudeCheck(character, {range = 20, angle = 90}, "Target")
	until not instigatorChargeTrack.IsPlaying or target or character.AliveData.Stun.Value
	--if not target or target == {} or character.AliveData.Stun.Value or not CombatManager.TryGrabLock(character, target) then character.AliveData.SkillActive.Value = false; character.AliveData.ForceAction.Value = false return end

	if not target or target == {} or character.AliveData.Stun.Value or character.AliveData.Parried.Value then 
		CombatManager.UnlockPlayers(character, nil)
		character.AliveData.SkillActive.Value = false; 
		character.AliveData.ForceAction.Value = false;
		return 
	end

	if not CombatManager.TryGrabLock(character, target) then 
		CombatManager.UnlockPlayers(character, nil)
		character.AliveData.SkillActive.Value = false
		character.AliveData.ForceAction.Value = false 
		return 
	end

	CombatManager.handleMeleeTaggedTarget(character, target, propertiesActive)

	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then 
		CombatManager.UnlockPlayers(character, target)
		character.AliveData.SkillActive.Value = false
		character.AliveData.ForceAction.Value = false 
		return 
	end

	--CombatManager.TechniqueQueueMod(character, false)

	--Damages if possible
	local aProps = table.clone(properties)
	aProps.target = target
	hbTypes.replicateToClient(character, aProps, true, 2)
	local weaponModel = ToolManager.GetWeapon(character, 1)
	-- ToolManager.ClearWeapons runs during SuperdWarriorMode's spear throw and
	-- the weapon only comes back once the spear pins something — if Mirage
	-- Dance (Slot 4) is pressed while the spear is still in flight, there's
	-- genuinely no weapon registered yet. Bail out instead of indexing nil.
	if not weaponModel then
		CombatManager.UnlockPlayers(character, target)
		character.AliveData.SkillActive.Value = false
		character.AliveData.ForceAction.Value = false
		return
	end

	character.AliveData.Cutscene.Value, target.AliveData.Cutscene.Value = true, true
	character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = false, false
	character.HumanoidRootPart.Anchored, target.HumanoidRootPart.Anchored = true, false

	GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity"); GripCarryRagdollManager.SetCharacterCollisions(target, false, "NonCollideEntity"); 

	instigatorTrack.Ended:Connect(function()
		GripCarryRagdollManager.SetCharacterCollisions(character, true); GripCarryRagdollManager.SetCharacterCollisions(target, true);
		GripCarryRagdollManager.setUpRagdollTrue(target)
		character.AliveData.Cutscene.Value = false -- target.AliveData.Cutscene.Value = false, false
		character.Humanoid.AutoRotate, target.Humanoid.AutoRotate = true, true
		character.HumanoidRootPart.Anchored, target.HumanoidRootPart.Anchored = false, false
		weaponModel[weaponModel.Name .. "MirrageDanceWeld"]:Destroy()
		character.AliveData.SkillActive.Value = false
		instigatorTrack:Stop()

		character.AliveData.ForceAction.Value = false

		task.wait(2)
		target.AliveData.Cutscene.Value = false
		GripCarryRagdollManager.setUpRagdollFalse(target)

		CombatManager.UnlockPlayers(character, target)
	end)

	local weld = Instance.new("Weld")
	weld.Name = weaponModel.Name .. "MirrageDanceWeld"
	weld.Part0 = weaponModel
	weld.Part1 = target.HumanoidRootPart
	weld.C1 = CFrame.new(0, 0, -3) * CFrame.Angles(math.rad(90), 0, 0)
	weld.Parent = weaponModel

	instigatorTrack:Play(); --Target too
end

return MirrageDance
