local MagicSpells = {}

MagicSpells.Magic = {
	["Fireball"] = {School = "Fire", Rank = "Elementary", FireType = "Projectile", ManaCost = 10, CoolDownTime = 30, CoolDown = false, Speed = 175, Range = 100, Radius = 8, Description = "Launches a spherule of fire.", Incantation = "Let the great protection of fire be on the place thou seekest. I call the bold heat of a torch here and now. Fireball!", Concatenate = {"great protection of fire", "bold heat", "here and now"}, AbilityType = "Magic", Requirements = {Intelligence = 3}}, --30
	["Purple Fireball"] = {School = "Fire", Rank = "Elementary", FireType = "Projectile", ManaCost = 10, CoolDownTime = 40, CoolDown = false, Speed = 275, Range = 150, Radius = 8, Description = "Launches a spherule of fire.", Incantation = "Let the great protection of fire be on the place thou seekest. I call the bold heat of a torch here and now. Fireball!", Concatenate = {"great protection of fire", "bold heat", "here and now"}, AbilityType = "Magic", Requirements = {Intelligence = 3}}, --50
	--Water--
	-- Chant sections are spoken as forced chat bubbles (Chat:Chat, the same
	-- call CombatHandler.server.luau fires for ability-slot Magic casts).
	-- M1Chant is the truncated two-section version for the spammable M1;
	-- ChantSections is the full Incantation split for the Critical, whose
	-- longer charge window has room for it. Both are said section-by-section
	-- across the charge rather than as one message.
	--
	-- CONVENTION — the LAST entry of ChantSections is the spell's *release
	-- line*: the line said when the shot actually fires, not an ordinary
	-- scheduled beat. A Critical schedules only entries 1 .. n-1 across the
	-- charge window and always says the last one at launch, exactly once,
	-- however early the charge was released. So an early release cuts the
	-- incantation short but still names the spell, instead of falling silent
	-- mid-chant. Author the last entry accordingly (usually just the spell's
	-- name). This is general to any Critical with a sectioned chant — the
	-- entry is read positionally, never string-matched — so a new spell gets
	-- the behavior for free just by having ChantSections. Implemented in
	-- Combat/CombatHandler/Roxy/Waterball.luau (today's only consumer).
	["Waterball"] = {School = "Water", Rank = "Elementary", SpellType = "Projectile", ManaCost = 10, Description = "Launches a spherule of water.",
		Incantation = "Let the vast and blessed waters converge where thou wilt and issue forth a single pure stream thereof - Waterball",
		M1Chant = {"vast and blessed waters,", "converge - Waterball"},
		ChantSections = {
			"Let the vast and blessed waters",
			"converge where thou wilt",
			"and issue forth a single pure stream thereof",
			"Waterball",
		},
		AbilityType = "Magic", Requirements = {Intelligence = 3}},
	
	["Icicle Break"] = {School = "Water", Rank = "Elementary", SpellType = "Projectile", ManaCost = 10, Description = "Launches a barrage ice bolts to a target.",
		Incantation = "Let the vast and blessed waters converge where thou wilt and issue forth a single pure stream thereof - Waterball",
		M1Chant = {"vast and blessed waters,", "converge - Waterball"},
		ChantSections = {
			"Magnificent spirits of the water,",
			"Oh imperial thunder prince in heaven!",
			"Strike down them with your majestic sword of ice!",
			"Icicle Break!",
		},
		AbilityType = "Magic", Requirements = {Intelligence = 3}},
	
	["Ice Pillar"] = {Rank = "Intermediate", SpellType = "AOE", FireType = "Placement", ManaCost = 25, Description = "Manifests a pillar of ice.", AbilityType = "Magic", Requirements = {Intelligence = 8}},
	["Frost Nova"] = {Rank = "King", SpellType = "AOE", FireType = "Instant", Cost = {Mana = 20, Stamina = 0}, Description = "Frosty.", AbilityType = "Magic", Requirements = {Intelligence = 8}, CoolDownTime = 48, CoolDown = false},
	["Lightning"] = {Rank = "King", SpellType = "AOE", FireType = "Placement", MagicCircleSize = 25, CastDistance = 300, Cost = {Mana = 20, Stamina = 0}, Description = "Zap.", AbilityType = "Magic", Requirements = {Intelligence = 8}, CoolDownTime = 70, CoolDown = false},
	--Wind--
	["Blast"] = {Rank = "Elementary", SpellType = "Projectile", ManaCost = 10, Description = "Create a shockwave in the air.", AbilityType = "Magic",},
	--Earth--
	["Stone Bullet"] = {School = "Earth", Rank = "Elementary", SpellType = "Projectile",  ManaCost = 10, Description = "Materializes a bullet size rock to hit a target.", AbilityType = "Magic",},
	["Earth Lance"] = {School = "Earth", Rank = "Intermediate", SpellType = "AOE", FireType = "Placement", MagicCircleSize = 10, CastDistance = 100, ManaCost = 20, Description = "Materializes a lance to pierce the heavens.", AbilityType = "Magic", CoolDownTime = 30, CoolDown = false},
	-- LineThreshold: opt-in for the line-shaped placement preview
	-- (MagicLineModel) instead of the default circle (MagicCircleModel).
	-- Below this cast distance the circle preview shows (matches Earth
	-- Fortress.luau's own DOME_THRESHOLD, since that's the same distance the
	-- server switches from a dome to a wall); at or beyond it, the line
	-- preview shows instead. Techniques without LineThreshold always use the
	-- circle, unaffected by this.
	["Earth Fortress"] = {School = "Earth", Rank = "Advanced", SpellType = "AOE", FireType = "Placement", MagicCircleSize = 10, MagicLineSize = 6, LineThreshold = 6, CastDistance = 100, ManaCost = 20, Description = "Raises a wall of stone -- a dome underfoot, or a wall further out.",
		ChantSections = { --Have a alternative one for when its not self casts and makes a wall
			"Envelop me in",
			"the earth’s magnificent armor.",
			"Earth Fortress!",
		},
		AbilityType = "Magic", CoolDownTime = 5, CoolDown = false}, --30

	--Healing--
	["Heal"] = {Rank = "Elementary", SpellType = "Selected", ManaCost = 10, Description = "Capable of healing minor cuts.", "Divine power is rich and nourishing. It offers the strength to rise again to those who have lost their strength. Healing.", AbilityType = "Magic", Requirements = {Intelligence = 3}},
	--Detoxification--
	--Divine--
	["Exorcist Light"] = {Rank = "Elementary", SpellType = "Projectile", ManaCost = 10, Description = "Creates a bolt of while light that harms spirits.", AbilityType = "Magic",},

	----Sword Skills--
	--["Initial Strike"] = {Rank = "Elementary", StaminaCost = 10, Style = "Sword God", Description = "Create a shockwave in the air", AbilityType = "Sword",},
	--["Longsword Of Silence"] = {Rank = "Advanced", StaminaCost = 30, Style = "Sword God", Description = "Create a shockwave in the air", AbilityType = "Sword",},

	----Misc----
	["Void Spear"] = {Rank = "God", StaminaCost = 100, Style = "Dragon", Description = "An attack that leaves nothing behind.", AbilityType = "Misc"},
	["Eye of Foresight"] = {School = "Null", Rank = "Null", FireType = "Instant", ManaCost = 10, CoolDownTime = 30, CoolDown = false, Description = "", Incantation = "", Concatenate = {""}, AbilityType = "Magic", Requirements = {Intelligence = 3}},
	
}

return MagicSpells
