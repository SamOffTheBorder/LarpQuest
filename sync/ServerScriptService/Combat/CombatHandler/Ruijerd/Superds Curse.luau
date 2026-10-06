local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local properties = {
	action = "Superds Curse",
	category = false,
	ModuleName = "StatusEffects",
	FunctionName = "SuperdsCurse",
	blockBreaker = false,
	parriable = false,
	nullParry = false,
	status = 0,
	damage = 0,
}

local SuperdsCurseModule = {}

-- Tracks which cast most recently owns each character's Speed/ForceSpeed
-- (the caster's own buff AND every hit target's slow). Without this,
-- overlapping casts race: a target hit twice (or a caster re-casting before
-- their own buff finished) would have an EARLIER cast's cleanup timer clear
-- ForceSpeed while a LATER cast is still supposed to be active, ending the
-- effect early. Weak keys so entries don't leak once a Character is
-- destroyed (e.g. on the LoadCharacter-based respawn).
local activeCurseToken = setmetatable({}, {__mode = "k"})

function SuperdsCurseModule.Activate(character)
	character.AliveData.SkillActive.Value = true

	local hitTargets = hbTypes.magnitudeCheck(character, {range = 100, angle = 180, fullAOE = true}, "AOE")

	hbTypes.replicateToAllClients(character, properties, false, 1)

	local newProps = table.clone(properties)
	newProps.hitTargets = hitTargets

	hbTypes.replicateToTargets(character, newProps, true, 1)

	local myToken = {} -- unique per cast; only this cast's cleanup checks against it

	character.AliveData.Speed.Value = 42 --36
	character.AliveData.DashSpeed.Value = 240
	character.AliveData.ForceSpeed.Value = true
	character.AliveData.ForceDashSpeed.Value = true
	activeCurseToken[character] = myToken

	for i = 1, #hitTargets, 1 do
		local target = hitTargets[i]
		if target == character then continue end
		target.AliveData.Speed.Value = 10
		target.AliveData.ForceSpeed.Value = true
		-- Re-hitting an already-cursed target moves cleanup ownership to this
		-- newer cast, so their earlier curse's timer no longer clears them early
		activeCurseToken[target] = myToken
	end

	task.spawn(function()
		character.AliveData.SkillActive.Value = false

		task.wait(7)

		for i = 1, #hitTargets, 1 do
			local target = hitTargets[i]
			if target == character then continue end
			-- Only clear the slow if this cast is still the most recent one to
			-- have cursed them — a later, overlapping cast now owns cleanup
			if activeCurseToken[target] == myToken and target.AliveData and target.AliveData.ForceSpeed then
				target.AliveData.ForceSpeed.Value = false
				activeCurseToken[target] = nil
			end
		end

		hbTypes.replicateToTargets(character, newProps, true, 2)

		task.wait(8)

		-- Same protection for the caster's own speed buff, in case they
		-- re-cast before their previous cast's buff finished
		if activeCurseToken[character] == myToken then
			character.AliveData.ForceSpeed.Value = false
			character.AliveData.ForceDashSpeed.Value = false
			activeCurseToken[character] = nil
		end
	end)
end

return SuperdsCurseModule
