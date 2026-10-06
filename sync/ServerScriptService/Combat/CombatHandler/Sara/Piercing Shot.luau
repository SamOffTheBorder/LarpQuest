local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local Arrow = RS.Assets.Archery.Default.Arrow
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local properties = {
	action = "Decisive Shot",
	category = "ArcheryDefaults",
	blockBreaker = true,
	parriable = true,
	nullParry = true,
	damage = 25 --Base
}

local ARROW_SPEED = 250  -- Studs per second
local MAX_LIFETIME = 3  -- Max arrow lifetime in seconds

local PiercingModule = {}

function PiercingModule.Activate(character, data)
	if not data then return end
	character.AliveData.SkillActive.Value = true

	character.AliveData.SkillActive.Value = false
end

return PiercingModule