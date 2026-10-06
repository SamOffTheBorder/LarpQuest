local StatusEffects = {}

StatusEffects.Index = {
	["Burn"] = {Effect = "Damage", EffectType = "Constant", Damage = 2, SplashLife = 10, LingerTime = 3, TickTime = .5, EffectCancelation = {"Freeze", "Water"}, Color = Color3.fromRGB(255, 120, 40)},
	["Freeze"] = {Effect = "Speed", EffectType = "Fade", Reduction = .3, EffectCancelation = {"Burn"}, Color = Color3.fromRGB(120, 210, 255)}, --Reduction is in percent
	["Bleed"] = {Effect = "Damage", EffectType = "Percentage", Damage = .05, EffectCancelation = {"Null"}, Color = Color3.fromRGB(200, 30, 30)}, --Damage is in percent
	--["Confusion"] = {Effect = "Damage", EffectType = "Constant", Damage = 5, EffectCancelation = "Antidote"},
	--["Blindness"] = {Effect = "Damage", EffectType = "Constant", Damage = 5, EffectCancelation = "Antidote"},
	--["Broken Bones"] = {Effect = "Damage", EffectCancelation = "Water"},
	["Poison"] = {Effect = "Damage", EffectType = "Percentage", Damage = .02, EffectCancelation = {"Detoxification"}, Color = Color3.fromRGB(150, 50, 200)}, --Damage is in percent
	["Zapped"] = {Effect = "Stun", EffectType = "Fade", Damage = .02, EffectCancelation = {""}, Color = Color3.fromRGB(255, 220, 40)}, --Damage is in percent
}

return StatusEffects
