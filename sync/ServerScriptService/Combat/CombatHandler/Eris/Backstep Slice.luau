local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorAnimation = script.Instigator

local hbPart = Instance.new("Part")
hbPart.Name = "BackstepSliceHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(6, 8, 8)

local dashDuration = .25

local BackstepSlice = {}

local properties = {
	action = "Backstep Slice",
	category = "MeleeDefaults",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	damage = 30
}

function BackstepSlice.Activate(character)
	character.AliveData.SkillActive.Value = true
	
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	
	local hb = hbPart:Clone()
	local weld = Instance.new("WeldConstraint")
	
	InstigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function(value)
		if character.AliveData.Stun.Value then InstigatorTrack:Stop() return end
		
		weld.Part0 = character.HumanoidRootPart
		weld.Part1 = hb
		weld.Name = "BackstepSliceWeld"
		
		hb.Parent = workspace.FX
		hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -6)
		weld.Parent = character.HumanoidRootPart
		
		local targets = hbTypes.hbCheck(character, hb, properties)
		print("TARGETS: ", targets)
		if targets then
			CombatManager.handleMeleeTaggedAOE(character, targets, properties)
		end
		
		local bodyVelocity = Instance.new("BodyVelocity")
		bodyVelocity.MaxForce = Vector3.new(math.huge, 0, math.huge)
		local startTime = tick()
		local elapsed = 0
		bodyVelocity.Parent = character.HumanoidRootPart
		GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
		while elapsed < dashDuration do
			elapsed = tick() - startTime
			local t = elapsed / dashDuration

			-- Exponential acceleration curve
			local speed = 25 + (150 - 25) * (t ^ 1.5)
			bodyVelocity.Velocity = -character.HumanoidRootPart.CFrame.LookVector * speed

			task.wait()
		end
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		bodyVelocity:Destroy()
	end)
	
	InstigatorTrack.Stopped:Connect(function()
		hb:Destroy()
		weld:Destroy()
		InstigatorTrack:Destroy()
		character.AliveData.SkillActive.Value = false
	end)
	
	InstigatorTrack:Play()
end

return BackstepSlice
