local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local GripCarryRagdollManager = require(game.ServerStorage.Modules.GripCarryRagdollManager)

local properties = {
	action = "Sword Kings Tempest",
	category = "MeleeDefaults",
	ModuleName = "Sword God",
	FunctionName = "SwordKingsTempest",
	blockBreaker = false,
	parriable = true,
	nullParry = true,
	damage = 3,
	angle = 180,
	fullAOE = true,
	range = 10,
	targetUser = false,
}

local SwordKingsTempest = {}

function SwordKingsTempest.Activate(character)
	--character.AliveData.SkillActive.Value = true
	
	local attacks = 0
	character.AliveData.Speed.Value = 30 --36
	character.AliveData.DashSpeed.Value = 175
	character.AliveData.ForceSpeed.Value = true
	character.AliveData.ForceDashSpeed.Value = true
	print("Turning On")
	hbTypes.replicateToAllClients(character, properties, true, 1)
	
	repeat
		local targets = hbTypes.magnitudeCheck(character, properties, "AOE")
		CombatManager.handleMeleeTaggedAOE(character, targets, properties)
		attacks += 1
		task.wait(.125)
		--if attacks > 10 then character.AliveData.SkillActive.Value = false end
	until attacks > 20 or character.AliveData.Stun.Value
	print("Turning Off")
	hbTypes.replicateToAllClients(character, properties, false, 1)
	
	character.AliveData.ForceSpeed.Value = false
	character.AliveData.ForceDashSpeed.Value = false
	--character.AliveData.SkillActive.Value = false
end

return SwordKingsTempest
