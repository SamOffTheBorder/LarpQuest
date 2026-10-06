local Items = {}

Items.Index = {
	--Consumables
	["Aphrodisiac"] = {Type = "Consumable", maxStackCount = nil, cost = nil, Image = "", Description = "Default", Enabled = false},
	--Food
	["Apple"] = {Type = "Food", Image = "", maxStackCount = nil, cost = nil, Food = 5, Affect = "None", Description = "Default", Enabled = false},
	--MeleeWeapons
	--["Fist"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.25, 2.75, 7.5), Range = 8.5}, Scaling = 2, Damage = 8, HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = .5, RotX = 0, RotY = 0, RotZ = 135}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 0}, Animations = {Idle = "rbxassetid://121045771051390"}, SpecialSkill = "None", Description = "Default", Enabled = false},
	--["Aged Sword"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 5, HBCasting = {Size = Vector3.new(2.5, 2.5, 6), Range = 7}, Scaling = 2, Damage = 10, HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = 0.5, RotX = 90, RotY = -135, RotZ = 0}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 0}, Animations = {Idle = "rbxassetid://13683803105"}, SpecialSkill = "None", Description = "Default", Enabled = false},
	["Nobels Short Sword"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 5, HBCasting = {Size = Vector3.new(2.5, 3.5, 6.5), Range = 7.5}, Scaling = 2, Damage = 7.5,
		HolsterPart = "LowerTorso", CFrameData = {PosX = -1.1, PosY = 0, PosZ = -.75, RotX = -135, RotY = 0, RotZ = 90}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 90},
		Animations = {Idle = "rbxassetid://13683803105", Run = "rbxassetid://132367158212716", Block = "rbxassetid://15303985966", PullOut = "rbxassetid://126831892238955", GripInstigator = "rbxassetid://107670000352438", GripTarget = "rbxassetid://72292316239016"},
		SpecialSkill = "None", CriticalKnockback = true, Description = "Default", Enabled = false},
	["Nobels Magic Sword"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(2.5, 3.5, 6.5), Range = 7.5}, Scaling = 2, Damage = 7.5,
		HolsterPart = "LowerTorso", CFrameData = {PosX = 1.1, PosY = .1, PosZ = -.3, RotX = 135, RotY = 0, RotZ = 0}, gripData = {PosX = 0, PosY = -.2, PosZ = 0, RotX = 90, RotY = 0, RotZ = 0},
		Animations = {Idle = "rbxassetid://130162886413078", Block = "rbxassetid://15303985966", Run = "rbxassetid://71626420804663", PullOut = "rbxassetid://126831892238955", GripInstigator = "rbxassetid://107670000352438", GripTarget = "rbxassetid://72292316239016"},
		SpecialSkill = "None", CriticalKnockback = true, Description = "Default", Enabled = false},
	--["Stranded Sword"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.5, 3, 8), Range = 9}, Scaling = 2, Damage = 8, HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = 0.5, RotX = 90, RotY = -45, RotZ = 0}, Animations = {Idle = "rbxassetid://18309275802"}, SpecialSkill = "None", Description = "Default", Enabled = false},
	["Single Edge Falchion"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.25, 3.75, 6.5), Range = 7.5}, Scaling = 2, Damage = 7.5,
		HolsterPart = "LowerTorso", CFrameData = {PosX = 2, PosY = 0, PosZ = .55, RotX = -90, RotY = 0, RotZ = 90}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 90, RotY = 0, RotZ = 0},
		Animations = {Idle = "rbxassetid://83383269638985", Run = "rbxassetid://88607004598039", PullOut = "rbxassetid://91548864613483"},
		SpecialSkill = "None", CriticalKnockback = false, Description = "Default", Enabled = false},
	["Phoenix Elegant Dragon Sword"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.25, 3.75, 7), Range = 8}, Scaling = 2, Damage = 7.25,
		HolsterPart = "LowerTorso", CFrameData = {PosX = 1.1, PosY = .25, PosZ = -1, RotX = 0, RotY = 90, RotZ = -145}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = -90, RotZ = 0},
		Animations = {Idle = "rbxassetid://81557544008296", Run = "rbxassetid://126419798544457", Block = "rbxassetid://15303985966", PullOut = "rbxassetid://126831892238955"},
		SpecialSkill = "None", CriticalKnockback = false, Description = "Default", Enabled = false},

	["Superdia Spear"] = {Type = "MeleeWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.25, 3.75, 8.25), Range = 9.25}, Scaling = 2, Damage = 6,
		HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = .5, RotX = 0, RotY = 0, RotZ = 135}, gripData = {PosX = 0, PosY = -1.5, PosZ = 0, RotX = 90, RotY = 0, RotZ = 90},
		Animations = {Idle = "rbxassetid://123409313093539", Block = "rbxassetid://122626626090339", Run = "rbxassetid://118813171469905", PullOut = "rbxassetid://136680881505843", GripInstigator = "rbxassetid://99700487496283", GripTarget = "rbxassetid://107832884694140"},
		SpecialSkill = "None", CriticalKnockback = false, Description = "Default", Enabled = false}, --ItemPullOut = "rbxassetid://136680881505843"
	--MagicStaffs
	-- Hand Cast deliberately has no aimGripData — it's excluded from the
	-- aim-grip swap in GeneralTool.local.luau's projectileManager() by
	-- request (that gating checks `equippedItem.aimGripData` before doing
	-- anything, so omitting the field here is a real no-op for this item,
	-- not just an equal-value one).
	["Hand Cast"] = {Type = "MagicWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.25, 3.75, 16.25), Range = 14.25}, Scaling = 2, Damage = 8.5, DefaultSpell = "Stone Bullet", Affinity = "Water",
		HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 0}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 180},
		Animations = {PullOut = "rbxassetid://91548864613483"}, CriticalKnockback = false, Description = "Default", Enabled = false},
	["Beginners Wand"] = {Type = "MagicWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 3, HBCasting = {Size = Vector3.new(3.25, 3.75, 18.25), Range = 18.25}, Scaling = 2, Damage = 7.5, DefaultSpell = "Waterball", Affinity = nil,
		HolsterPart = "RightUpperLeg", CFrameData = {PosX = 1.25, PosY = -1.25, PosZ = 0, RotX = 0, RotY = 0, RotZ = 180}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 0},
		-- Almost parallel to the arm while aiming (see GeneralTool.local.luau's
		-- projectileManager()) — the resting gripData has no correction at all
		-- (RotX=0,Y=0,Z=0), so during aim the wand needs to swing to align its
		-- length along the arm's own extension axis instead of sitting at its
		-- resting tilt.
		aimGripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 90, RotY = 0, RotZ = 0},
		Animations = {Idle = "rbxassetid://135723693262966"}, CriticalKnockback = false, Description = "Default", Enabled = false},
	["Aqua Heartia"] = {Type = "MagicWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(3.25, 3.75, 18.25), Range = 20.25}, Scaling = 2, Damage = 10, DefaultSpell = "Stone Bullet", Affinity = "Water",
		HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = 0.675, RotX = 0, RotY = 0, RotZ = 45}, gripData = {PosX = 0, PosY = -.5, PosZ = 0, RotX = 90, RotY = 0, RotZ = 0},
		-- Found by hand-tuning the equipped clone's Motor6D.C1 Orientation
		-- directly in Studio while aiming (30, -180, -180) — GeneralTool.local.luau
		-- now applies these via CFrame.fromOrientation (matching the Orientation
		-- property's own convention) rather than CFrame.Angles, which uses a
		-- different rotation composition and silently produced the wrong result
		-- even though the same numbers were being fed in.
		aimGripData = {PosX = 0, PosY = -.5, PosZ = 0, RotX = 10, RotY = -180, RotZ = -180},
		Animations = {Idle = "rbxassetid://98283975034358", PullOut = "rbxassetid://91548864613483"}, CriticalKnockback = false, Description = "Default", Enabled = false},
	["Mistral"] = {Type = "MagicWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 5, HBCasting = {Size = Vector3.new(3.25, 3.75, 18.25), Range = 18.25}, Scaling = 2, Damage = 7.5, DefaultSpell = "Waterball", Affinity = "Water",
		HolsterPart = "UpperTorso", CFrameData = {PosX = 0, PosY = 0, PosZ = 0.675, RotX = 0, RotY = 0, RotZ = 45}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 90, RotY = 0, RotZ = 0},
		aimGripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 90, RotY = 0, RotZ = 0},
		Animations = {Idle = "rbxassetid://98283975034358"}, CriticalKnockback = false, Description = "Default", Enabled = false}, --Idle = "rbxassetid://112890705676888"
	--BowWeapons
	["Huntress Bow"] = {Type = "ArcheryWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 8, HBCasting = {Size = Vector3.new(2.5, 4, 15.75), Range = 16.75}, Scaling = 2, Damage = 6.75,
		HolsterPart = "UpperTorso", CFrameData = {PosX = .25, PosY = -.25, PosZ = .6, RotX = 90, RotY = -45, RotZ = 0}, gripData = {PosX = 0, PosY = 0, PosZ = 0, RotX = 0, RotY = 0, RotZ = 90},
		Animations = {Idle = "rbxassetid://132583538792805", Run = "rbxassetid://106375724344685", GripInstigator = "rbxassetid://105743589562871", GripTarget = "rbxassetid://121667545524852"},
		SpecialSkill = "None", CriticalKnockback = false, Description = "Default", Enabled = false},
	["Wooden Bow"] = {Type = "BowWeapon", Image = "", maxStackCount = 1, cost = nil, Weight = 5, Scaling = 2, Damage = 5, CriticalKnockback = false, Description = "Default",  Enabled = false},
}

Items.Types = {
	-- VV Swings VV --
	["Weapon Default"] = {},
	["Fist"] = {},
	["Great Sword"] = {},
	["Short Sword"] = {SFXSwing = {"rbxassetid://111737201572213", "rbxassetid://112109864607858", "rbxassetid://110875658102412"}},
	["Falchion"] = {SFXSwing = {"rbxassetid://111737201572213", "rbxassetid://117114298446639"}},
	["Short Falchion"] = {SFXSwing = {"rbxassetid://111737201572213", "rbxassetid://117114298446639"}, SFXDamage = {}}, --SFXSwing = {"rbxassetid://17593055176", "rbxassetid://17593055698"}
	["Spear"] = {SFXSwing = {"rbxassetid://130239490237774", "rbxassetid://111737201572213", "rbxassetid://117114298446639"}, SFXDamage = {} }, --SFXSwing = {"rbxassetid://111737201572213", "rbxassetid://117114298446639"}
	["Dagger"] = {},
	-- ^^ Swings ^^ --
}

return Items
