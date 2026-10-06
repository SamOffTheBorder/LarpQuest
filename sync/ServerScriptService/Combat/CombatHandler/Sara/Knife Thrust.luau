local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local InstigatorAnimation = script.Instigator

local properties = {
	action = "Knife Thrust",
	category = "MeleeDefaults",
	ModuleName = "Dagger",
	FunctionName = "KnifeThrust",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	forceDaze = true,
	status = 1,
	damage = 30
}

local hbPart = Instance.new("Part")
hbPart.Name = "KnifeThrustHB"

hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(4, 6, 5)

local KnifeThrust = {}

local dashDuration = .25
local dashSpeed = 125

function KnifeThrust.Activate(character)
	character.AliveData.SkillActive.Value = true
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	
	local hb = hbPart:Clone()
	hb.Parent = workspace.FX
	hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -2)

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = character.HumanoidRootPart
	weld.Part1 = hb
	weld.Name = "LongswordOfSilenceHBWeld"
	weld.Parent = character.HumanoidRootPart
	
	local hitTargets = {}
	local connection
	
	connection = hb.Touched:Connect(function(part)
		--local target = hbTypes.findTargetInPart(part)

		local target = part.Parent
		local targetHumanoidRootPart = target:FindFirstChild("HumanoidRootPart")
		
		if not targetHumanoidRootPart then return end
		connection:Disconnect()
		print(target)
		local report = CombatManager.handleMeleeTaggedTarget(character, target, properties)
		if not hitTargets[target] and report ~= "Parry" and report ~= "Counter" then
			hitTargets[target] = true
			--local newProperties = properties
			--newProperties.status = 3
			hbTypes.replicateToClient(character, properties, false, 3)
		else
			hb:Destroy()
		end
	end)
	
	hb.Destroying:Connect(function()
		connection:Disconnect()
		task.wait(.5)
		InstigatorTrack:Stop()
		--local newProperties = properties
		--newProperties.status = 2
		hbTypes.replicateToClient(character, properties, false, 2)
		character.AliveData.SkillActive.Value = false
	end)
	
	InstigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function(marker)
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
			task.wait()
		end
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		bodyVelocity:Destroy()
		if hb then hb:Destroy() end
	end)
	
	InstigatorTrack.Stopped:Connect(function()
		if hb then hb:Destroy() end
	end)
	
	InstigatorTrack:Play()
	--local newProperties = properties
	--newProperties.status = 1
	hbTypes.replicateToClient(character, properties, true, 1)
end

return KnifeThrust