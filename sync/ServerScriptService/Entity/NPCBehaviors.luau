--[[
	Per-NPC-type behavior configuration, keyed by CollectionService tag.
	NPCController.luau reads this instead of hardcoding per-type values
	(see openspec/changes/npc-combat-ai/design.md, Decision 4).

	"Skill" is intentionally absent from every AttackPool below: there is
	no non-player execution path for techniques yet (no CombatDummyServer
	equivalent — see design.md Decision 3). Do not add "Skill" to a pool
	until that entry point exists.
]]

local NPCBehaviors = {}

NPCBehaviors.Default = {
	ActivationRadius = 400,   -- a player must be this close to a sleeping NPC's spawn point to wake it
	WanderRadius = 100,       -- studs from spawn point while idle
	TriggerRadius = 60,       -- studs at which a target is acquired
	ChaseRadius = 20,         -- inside this range, stop closing distance and attack/evade instead
	MinEngageDistance = 4,    -- never close nearer than this to the target — stops the NPC walking/pushing into them
	WeaponItem = nil,         -- must name a real entry in ReplicatedStorage/Modules/Index/Items; nil disables attacking
	WeaponBodyPart = "RightHand",
	AttackPool = { "M1", "M1", "Heavy" },
	EvasivePool = { "Block", "Dash" },
	MinBlockResource = 10,    -- below this AliveData.BlockVolume, evasive choice is forced to Dash
	-- (combo reset is not configured: it's SwingSpeed * 3 since the last swing,
	-- matching GeneralTool.local.luau's MeleeM1 — see NPCController's tryAttack)
	EvasiveChance = 0.25,     -- chance per decision to evade instead of attack when target recently attacked
	EvasiveCooldown = 0.75,
	AttackCooldown = 0.4,     -- NPC-only extra pause after a Heavy/full combo, on top of the player-matched recovery
	HeavyWindupTime = 0.6,    -- matches GeneralTool.local.luau's HeavySettings.windupTime — telegraph before a Heavy actually fires
	HeavyCooldown = 5,        -- matches GeneralTool.local.luau's HeavySettings.cooldown
	DashCooldown = 2,         -- matches Animate's Timing.dashCD (full canDash lockout is derived from this, see dashAway)
	DashHitChance = 0.35,     -- chance a Dash rolls into a follow-up M1 (see NPCController's dashAway)
	DistanceKeepDuration = 2, -- seconds spent backing off after a Heavy attack
	QuestObjective = nil,     -- {QuestLine, Objective, Action, Target} or nil; see NPCController death handling
	RespawnTemplate = nil,    -- ServerStorage path segments (e.g. {"Assets", "Training Dummy"}) to clone on death, or nil to not respawn
	RespawnDelay = 5,         -- seconds after death before the replacement is spawned
}

NPCBehaviors.Types = {
	-- Milestone 1's "AI Combat Dummies": a sparring partner, not a hostile
	-- mob — smaller radii, no Heavy, favors dashing away over blocking (see
	-- EvasivePool). Matches the weapon used by CharacterManager.luau's
	-- existing `dataType == "Dummy"` branch (see design.md Finding).
	TrainingDummy = {
		ActivationRadius = 80,
		WanderRadius = 12,
		TriggerRadius = 25,
		ChaseRadius = 12,
		MinEngageDistance = 3, -- at least 2 studs from the target — stop shoving into the player
		WeaponItem = "Single Edge Falchion", -- swapped from "Nobels Short Sword" for now
		WeaponBodyPart = "RightHand",
		AttackPool = { "M1", "M1" },
		EvasivePool = { "Dash", "Dash", "Dash", "Block" }, -- was 2/3 Dash, 1/3 Block — still blocked too often; now mostly Dash
		MinBlockResource = 10,
		EvasiveChance = 0.25, -- lowered from 0.6: was evading almost as often as attacking, too passive for a sparring partner
		EvasiveCooldown = 0.6,
		AttackCooldown = 0.8, -- lowered from 1.2: dummy was too passive, now attacks more often while still giving a punish window
		DashHitChance = 0.2, -- sparring partner: less likely to punish out of a dodge
		DistanceKeepDuration = 1,
		QuestObjective = nil,
		RespawnTemplate = { "Assets", "Training Dummy" }, -- ServerStorage/Assets/Training Dummy
		RespawnDelay = 5,
	},
	
	TrainingDummy2 = {
		ActivationRadius = 80,
		WanderRadius = 12,
		TriggerRadius = 25,
		ChaseRadius = 12,
		MinEngageDistance = 3, -- at least 2 studs from the target — stop shoving into the player
		WeaponItem = "Superdia Spear", -- swapped from "Nobels Short Sword" for now
		WeaponBodyPart = "RightHand",
		AttackPool = { "M1", "M1" },
		EvasivePool = { "Dash", "Dash", "Dash", "Block" }, -- was 2/3 Dash, 1/3 Block — still blocked too often; now mostly Dash
		MinBlockResource = 10,
		EvasiveChance = 0.25, -- lowered from 0.6: was evading almost as often as attacking, too passive for a sparring partner
		EvasiveCooldown = 0.6,
		AttackCooldown = 0.95, -- lowered from 1.2: dummy was too passive, now attacks more often while still giving a punish window
		DashHitChance = 0.2, -- sparring partner: less likely to punish out of a dodge
		DistanceKeepDuration = 1,
		QuestObjective = nil,
		RespawnTemplate = { "Assets", "Training Dummy" }, -- ServerStorage/Assets/Training Dummy
		RespawnDelay = 5,
	},
}

-- Returns a config table for `tag`, merged over NPCBehaviors.Default, or
-- nil if `tag` has no entry (caller must handle the "missing config falls
-- back safely" requirement — skip init, don't error).
function NPCBehaviors.Get(tag)
	local typeConfig = NPCBehaviors.Types[tag]
	if not typeConfig then
		return nil
	end

	local merged = table.clone(NPCBehaviors.Default)
	for key, value in pairs(typeConfig) do
		merged[key] = value
	end
	return merged
end

return NPCBehaviors
