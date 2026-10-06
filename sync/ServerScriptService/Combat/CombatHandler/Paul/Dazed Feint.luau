local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local InstigatorAnimation = script.Instigator
local InstigatorChargeAnimation = script.InstigatorCharge

local hbPart = Instance.new("Part")
hbPart.Name = "DazedFeintHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = .75
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(8, 8, 10)

local DazedFeint = {}

local properties = {
	action = "Dazed Feint",
	category = "MeleeDefaults",
	ModuleName = "North God",
	FunctionName = "DazedFeint",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
	forceDaze = false,
	damage = 20,
	damageDelay = .5
}

-- Same replication target, different FunctionName: routes to
-- NorthGodModule.DazedFeintWarning instead of .DazedFeint, so it doesn't
-- collide with the existing sleep-pose replication above.
local warningProperties = {
	ModuleName = "North God",
	FunctionName = "DazedFeintWarning",
}

function DazedFeint.Activate(character, data)
	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true

	CombatManager.FlashFeintHighlight(character)
	hbTypes.replicateToClient(character, warningProperties, true)
	CombatManager.counterState[character] = true
	
	local InstigatorChargeTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorChargeAnimation)
	local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	
	local hb = hbPart:Clone()
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = character.HumanoidRootPart
	weld.Part1 = hb
	weld.Name = "DazedFeintWeld"
	
	local hitFlag = false
	hbTypes.replicateToClient(character, properties, true)
	local CounterConnection
	CounterConnection = character.AliveData.Counter.Changed:Connect(function()
		print("CombatManager.counterstate[character]: ", CombatManager.counterState[character])
		CounterConnection:Disconnect()
		GripCarryRagdollManager.SetCharacterCollisions(character, false, "NonCollideEntity")
		hitFlag = true
		InstigatorChargeTrack:Stop()
		InstigatorTrack:Play()
		hb.Parent = workspace.FX
		hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -4)
		weld.Parent = character.HumanoidRootPart
	end)
	
	InstigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function() --If this is playing we already know they were hit
		
		local targets = hbTypes.hbCheck(character, hb, properties)
		
		if targets then
			CombatManager.handleMeleeTaggedAOE(character, targets, properties)
			CombatManager.counterState[character] = nil
		end
		
	end)
	
	InstigatorChargeTrack.Ended:Connect(function()
		if hitFlag then --Counter is active
			character.AliveData.M1.Value = true
		else
			character.AliveData.SkillActive.Value = false
			character.AliveData.M1.Value = false
			hb:Destroy()
			weld:Destroy()
			InstigatorTrack:Destroy()
			InstigatorChargeTrack:Destroy()
			CounterConnection:Disconnect()
			CombatManager.counterState[character] = nil
			--table.remove(CombatManager.counterState, index)
		end
	end)
	
	InstigatorTrack.Ended:Connect(function()
		GripCarryRagdollManager.SetCharacterCollisions(character, true)
		character.AliveData.SkillActive.Value = false
		character.AliveData.M1.Value = false
		hb:Destroy()
		weld:Destroy()
		InstigatorTrack:Destroy()
		InstigatorChargeTrack:Destroy()
		CounterConnection:Disconnect()
	end)
	
	InstigatorChargeTrack:Play()
end

return DazedFeint
