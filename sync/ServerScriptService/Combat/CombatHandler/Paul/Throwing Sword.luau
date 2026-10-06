local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")

local NobelsSword = RS.Items["Nobels Short Sword"]
local NobelsMagicSword = RS.Items["Nobels Magic Sword"]

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)

local InstigatorAnimation = script.Instigator

local SWORD_SPEED = 125  -- Studs per second
local SPIN_SPEED = 5    -- Rotations per second

local ThrowingSword = {}

local properties = {
	action = "Throwing Sword",
	category = "MeleeDefaults",
	ModuleName = "North God",
	FunctionName = "ThrowingSword",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	forceDaze = false,
	damage = 30
}

local SFX = {
	PullOut = "rbxassetid://80590120539142",
	Wind = "rbxassetid://125684148278704",
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 1
SoundTemplate.RollOffMaxDistance = 300

function ThrowingSword.Activate(character, data)
	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true
	
	local sound1 = SoundTemplate:Clone()
	sound1.Parent = character.HumanoidRootPart
	sound1.SoundId = SFX.PullOut
	sound1:Play()
	
	Debris:AddItem(sound1, 3)
	
	local sound2 = SoundTemplate:Clone()
	sound2.SoundId = SFX.Wind
	sound2.Looped = true
	
	local instigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)
	instigatorTrack:Play()
	
	instigatorTrack:GetMarkerReachedSignal("Attack"):Connect(function()
		if Players:GetPlayerFromCharacter(character) then
			if Players:GetPlayerFromCharacter(character).PlayerData.PlayerInfo.Mode.Value then
				
			else
				character.AliveData.WeaponActive.Value = false
			end
		end
		
		-- Raw transparency toggling (old transChange) hid the sword mesh but
		-- never told the client to drop Animate out of its sword-equipped
		-- stance, so the caster kept playing sword idle/run animations while
		-- visibly empty-handed (the sword is airborne as its own clone).
		-- ToolManager.Unequip fires ForceUnequip to reset Animate to default,
		-- mirrored by Equip below once the thrown sword is cleaned up.
		ToolManager.Unequip(character, true, false)
		-- Create arrow
		--local swordClone
		--if character:FindFirstChild("Nobels Magic Sword") then
		--	swordClone = NobelsMagicSword:Clone()
		--else
		--	swordClone = NobelsSword:Clone()
		--end
		
		local swordClone = NobelsSword:Clone()
		swordClone.Parent = workspace.FX
		swordClone.CFrame = character.HumanoidRootPart.CFrame * CFrame.Angles(math.rad(0), math.rad(0), math.rad(90))
		
		swordClone.WeaponTrail.Enabled = true
		
		sound2.Parent = swordClone
		sound2:Play()
		
		character.AliveData.M1.Value = false
		local hitTargets = {}
		
		local connection
		connection = swordClone.HB.Touched:Connect(function(part)
			local target = part.Parent
			local targetHumanoidRootPart = target:FindFirstChild("HumanoidRootPart")

			if not targetHumanoidRootPart then return end
			
			if target ~= character and not hitTargets[target] then
				print(target)
				hitTargets[target] = target
				CombatManager.handleMeleeTaggedTarget(character, target, properties)
			elseif part.CollisionGroup == "Ground" then
				swordClone:Destroy()
			end
		end)
		
		local BodyVelocity = Instance.new("BodyVelocity")
		BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * SWORD_SPEED
		BodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
		BodyVelocity.Parent = swordClone

		-- Spinning movement
		local BodyAngularVelocity = Instance.new("BodyAngularVelocity")
		local localSpinVector = Vector3.new(0, math.rad(360 * SPIN_SPEED), 0)
		local worldSpinVector = swordClone.CFrame:VectorToWorldSpace(localSpinVector)
		BodyAngularVelocity.AngularVelocity = worldSpinVector
		BodyAngularVelocity.MaxTorque = Vector3.new(math.huge, math.huge, math.huge)
		BodyAngularVelocity.Parent = swordClone

		-- Clean up
		swordClone.Destroying:Connect(function()
			if connection then connection:Disconnect() end
			if BodyVelocity then BodyVelocity:Destroy() end
			if BodyAngularVelocity then BodyAngularVelocity:Destroy() end
			ToolManager.Equip(character, true, false)
			character.AliveData.SkillActive.Value = false
			character.AliveData.WeaponActive.Value = true
		end)
		
		Debris:AddItem(swordClone, 3)
		
		if character:FindFirstChild("Nobels Magic Sword") then
			character.AliveData.SkillActive.Value = false
		end
	end)
end

return ThrowingSword