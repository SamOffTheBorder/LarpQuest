local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

--local InstigatorAnimation = script.Instigator

local hbPart = Instance.new("Part")
hbPart.Name = "BackstepSliceHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(6, 8, 8)

local Template = {}

local properties = {
	action = "Backstep Stab",
	category = false,
	ModuleName = "Sword God",
	FunctionName = "BackstepStab",
	blockBreaker = false,
	parriable = true,
	nullParry = false,
	damage = 20
}

function Template.Activate(character)
	character.AliveData.SkillActive.Value = true

	--local InstigatorTrack : AnimationTrack = character.Humanoid.Animator:LoadAnimation(InstigatorAnimation)

	local hb = hbPart:Clone()

end

return Template
