local SwordSkills = {}

SwordSkills.Melee = {
	--===== VV General/Misc VV =====--
	["Thrust Barrage"] = {Rank = "Advanced", weaponType = "Spear", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 30, CoolDown = false, Cancelable = true, MinCancelDelay = 1},
	["Skewering Impact"] = {Rank = "Advanced", weaponType = "Spear", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false}, --40
	["Beat Down"] = {Rank = "Intermidiate", weaponType = "Fist", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 50, CoolDown = false}, --50
	["Superds Curse"] = {Rank = "Intermidiate", weaponType = "Fist", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 70, CoolDown = false},
	--===== ^^ General/Misc ^^ =====--
	--===== VV Sword God VV =====--
	--["Initial Strike"] = {Rank = "Intermediate", attackType = "AOE", Cost = {Mana = 0, Stamina = 10}, CoolDownTime = 8, CoolDown = false},
	["Longsword of Silence"] = {Rank = "Advanced", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false}, --40
	["Longsword of Light"] = {Rank = "Saint", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 55, CoolDown = false}, --70
	["Sword Kings Tempest"] = {Rank = "Saint", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 60, CoolDown = false}, --70
	["Light Reversal"] = {Rank = "Saint", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 50, CoolDown = false},
	["Initial Strike"] = {Rank = "Advanced", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 10, CoolDown = false}, --10
	-- Paul's Mode [E] — replaces Initial Strike while Fallen Nobel Mode is active.
	-- CoolDownTime is provisional (18-25s band): strictly stronger than Initial
	-- Strike's 10s since it can execute, so it must cost more. Settle in playtest.
	["Four Legged Form"] = {Rank = "Advanced", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 20, CoolDown = false}, --20
	["Backstep Slice"] = {Rank = "Advanced", weaponType = "Sword", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 30, CoolDown = false}, --30
	["Backstep Stab"] = {Rank = "Intermediate", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 30, CoolDown = false},
	--["Long Sword of Light"] = {Rank = "Saint"},
	--["Light Reversal"] = {Rank = "King"},
	--===== ^^ Sword God ^^ =====--
	--===== VV Water God VV =====--
	--["b"] = {},
	--===== ^^ Water God ^^ =====--
	--===== VV North God VV =====--
	["Dazed Feint"] = {Rank = "Intermediate", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 10, CoolDown = false}, --40
	["Throwing Sword"] = {Rank = "Intermediate", weaponType = "Sword", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 30, CoolDown = false}, --30
	-- Paul's Mode [R] — replaces Throwing Sword while Fallen Nobel Mode is active.
	-- CoolDownTime declares the ONE-sword value (20s) on purpose. Throwing the
	-- second sword escalates this field to 30s from Dual Sword Toss.luau and
	-- restores it after; the client reads this value at press time. Declaring the
	-- weaker default means a bug in the escalation path fails toward the correct
	-- one-sword cooldown rather than silently granting the stronger outcome.
	["Dual Sword Toss"] = {Rank = "Advanced", weaponType = "Sword", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 20, CoolDown = false}, --20/30
	["Mirage Dance"] = {Rank = "Saint", weaponType = "Sword", attackType = "Target", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false},
	--===== ^^ North God ^^ =====--
	--===== VV Spear VV =====--
	["Soul Piercer"] = {Rank = "Saint", weaponType = "Sword", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false}, --40
}
SwordSkills.Archery = {
	["Backflip Shot"] = {Rank = "Intermidiate", weaponType = "Bow", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false},
	["Scatter Shot"] = {Rank = "Intermidiate", weaponType = "Bow", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false},
	["Storm Volley"] = {Rank = "Advanced", weaponType = "Bow", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 40, CoolDown = false},
	["Knife Thrust"] = {Rank = "Intermidiate", weaponType = "Dagger", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 30, CoolDown = false},
	["Decisive Shot"] = {Rank = "Advanced", weaponType = "Bow", attackType = "AOE", Cost = {Mana = 0, Stamina = 20}, CoolDownTime = 5, CoolDown = false},
}

return SwordSkills
