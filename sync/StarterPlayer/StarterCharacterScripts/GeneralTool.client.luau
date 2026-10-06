local RS = game:GetService("ReplicatedStorage")
local PhysicsService = game:GetService("PhysicsService")
local UIS = game:GetService("UserInputService")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")
local CAS = game:GetService("ContextActionService")

local player = game.Players.LocalPlayer
local character = player.Character
local Mouse = player:GetMouse()

local ArcheryCameraPart = character:WaitForChild("ArcherCameraPart")

local itemIndex = require(RS.Modules.Index.Items)
local TechniqueIndex = require(RS.Modules.Index.Techniques)
local MagicSpellIndex = require(RS.Modules.Index.MagicSpells)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local ShimeModule = require(RS.Modules.Shime)

local abilityIndex = {
	Melee = TechniqueIndex,
	Archery = TechniqueIndex,
	Magic = MagicSpellIndex,
}

-- PS+ "Infinite Cooldowns" host setting. Cooldowns live entirely on this side
-- (Techniques.luau/MagicSpells.luau's CoolDown flag), so the server can't
-- enforce this — it replicates the flag as a Humanoid attribute, set by
-- ServerSettings.applyAttributes alongside SpeedMultiplier.
--
-- Read fresh per call rather than cached: the host can flip it mid-match, and
-- the attribute is re-applied on respawn, so a cached copy would go stale in
-- both directions.
local function infiniteCooldownsActive(): boolean
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	return humanoid ~= nil and humanoid:GetAttribute("InfiniteCooldowns") == true
end

local assets = RS:WaitForChild("Assets")
local magicAssets = assets.Magic
local itemFolder = RS:WaitForChild("Items")
local meleeAnimationsFolder = RS:WaitForChild("Animations").Melee
local magicAnimationsFolder = RS:WaitForChild("Animations").Magic
local archeryAnimationsFolder = RS:WaitForChild("Animations").Archery

local Events = RS:WaitForChild("Events")
local CombatServer : RemoteFunction = Events.CombatServer
local Combat : RemoteEvent = Events.CombatClient
local ArcheryCombat : RemoteEvent = Events.ArcheryHandler
local ToolHandlerServer : RemoteFunction = Events.ToolHandlerServer
local ToolHandler : RemoteEvent = Events.ToolHandlerClient
local CharacterHandlerEvent = Events.CharacterHandler
local ReplicatorClient : RemoteEvent = Events.ReplicatorClient

-- Client-only signal (never replicates, so safe to lazily create) letting
-- StarterPlayerScripts/Replicator/Magic/Earth.luau tell this script "the
-- charged shot actually launched" — the arm-aim IK (projectileManager, see
-- MagicCritical) needs to keep tracking the mouse until that real fire
-- moment, not just until the charge-hold input resolves (a quick tap
-- resolves the hold almost instantly, well before the server's MIN_CAST_TIME
-- wait and the trip back to the launch dispatch).
local MagicProjectileLaunched = Events:FindFirstChild("MagicProjectileLaunched")
if not MagicProjectileLaunched then
	MagicProjectileLaunched = Instance.new("BindableEvent")
	MagicProjectileLaunched.Name = "MagicProjectileLaunched"
	MagicProjectileLaunched.Parent = Events
end

-- Same same-client, LocalScript-to-LocalScript pattern as MagicProjectileLaunched
-- above: lets executeFeint() (this script) tell Animate/init.local.luau's Dash()
-- loop "cancel now" without either script needing to reach into the other's
-- private closure state.
local DashCancelBindable = Events:FindFirstChild("DashCancelBindable")
if not DashCancelBindable then
	DashCancelBindable = Instance.new("BindableEvent")
	DashCancelBindable.Name = "DashCancelBindable"
	DashCancelBindable.Parent = Events
end

local animateScript = character:WaitForChild("Animate")
local AliveData = character:WaitForChild("AliveData")
local Animator = character.Humanoid.Animator
local RightShoulder = character:FindFirstChild("RightShoulder", true)
local UpperTorso = character:WaitForChild("UpperTorso")
local rightShoulder_C0 = RightShoulder.C0

-- WaitForChild, not direct indexing: on respawn this script's fresh clone runs
-- concurrently with PlayerGui re-cloning any ResetOnSpawn ScreenGuis — a direct
-- index that loses that race throws and kills this entire script, leaving the
-- character unable to attack/equip at all until rejoin.
local AbilitiesUI = player.PlayerGui:WaitForChild("AbilitiesUI")
local TechniquesUIFrame = AbilitiesUI:WaitForChild("Techniques")
local PlayerUI = player.PlayerGui:WaitForChild("PlayerUI")
local WarningFrame = PlayerUI:WaitForChild("Warning")

local weaponSettings = {
	weaponModel = nil,
	WeaponActive = AliveData.WeaponActive,
	toolType = nil,
	stats = nil,
	combo = 1,
	lastHit = 0,
	lastAbilityID = 0,
	soundIndex = 0,
	placementActive = nil,

	SFXSwordSwings = {script:WaitForChild("Swing1"), script:WaitForChild("Swing2")},
	SFXBowM1 = {script:WaitForChild("Drawback1"), script:WaitForChild("Drawback2")},
}

local animationFolders = {
	Melee = RS:WaitForChild("Animations").Melee,
	Magic = RS:WaitForChild("Animations").Magic,
	Archery = RS:WaitForChild("Animations").Archery
}

local hbPart = Instance.new("Part")
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.Massless = true
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)

local SFX = {
	MagicCircleCompletion = "rbxassetid://85503165737405"
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 1
SoundTemplate.RollOffMaxDistance = 75

local castingSettings = {
	HB = hbPart,
	Visualize = true,
	Duration = .5,
	Active = false,
	Live = false,
	MagicCircleActive = false, -- true while ANY placement preview is open, circle or line (name kept for the existing FireType == "Placement" or MagicCircleActive checks elsewhere)
	MagicCircleConnection = nil,
	MagicProjectileActive = false,
	MouseEndPos = nil,
	MagicCircleModel = magicAssets.General.MagicCircle:Clone(),
	MagicLineModel = magicAssets.General.MagicLine:Clone(),

	ProjectileBeam = nil,
	ProjectileAttach0 = nil,
	ProjectileAttach1 = nil,
	ProjectileConnection = nil,
}

castingSettings.MagicCircleModel.Sound.Playing = true
castingSettings.MagicLineModel.Sound.Playing = true

local States = {
	equipped = false,
	equip = AliveData.Equip,
	faint = false,
	block = false,
	isAiming = false,
	canShoot = false,
}

local QTEState = {
	Active = false,
	TargetID = nil,
	PressedID = nil,
	Resolved = false
}

local CD = {
	equip = false,
	block = AliveData.Block,
	m1 = AliveData.M1,
	m1ing = AliveData.M1ing,
	swing = false,
	stun = AliveData.Stun,
	parried = AliveData.Parried,
	dazed = AliveData.Dazed,
	Dash = AliveData.Dash,
	DashHitWindow = AliveData.DashHitWindow,
	debounce = false,
	debounceTimeSet = 0,
	debounceFlag = false,
	faint = false,
	faintWindow = false,
	skillActive = AliveData.SkillActive,
	cutscene = AliveData.Cutscene,
	forceEquipLock = false,
	skill = false,
	skillQueue = false,
	decisiveShot = false,
	heavy = false
}

local Timing = {
	faint = 2,
}

local HeavySettings = {
	windupTime = .6,        -- longer than a normal swing; the "telegraph" other players react to
	cooldown = 5,           -- seconds between heavy attacks
	recoveryTime = .5,      -- endlag after the hit lands (multiplied by SwingSpeed)
	lastHeavy = 0,          -- timestamp of last heavy (time())
}

-- Cross-attack-type debounce: switching between Magic M1 and Magic Critical
-- shouldn't be instant in either direction (e.g. was letting a Critical charge
-- release straight into an M1 combo, or vice versa, with no cooldown between
-- the two attack types). Each function stamps its own "last used" time on
-- exit; the other checks it on entry.
local MAGIC_ATTACK_SWITCH_DEBOUNCE = 1
local lastMagicM1Time = 0
local lastMagicCriticalTime = 0

-- Generic press-and-hold charge tracking, shared by any Magic Critical
-- ability that mirrors Stone Bullet.luau's server-side hold-timing pattern
-- (InvokeClient with an action name ending in " Charge"). Not specific to
-- any one spell — CombatServer.OnClientInvoke's " Charge" branch below reads
-- this to know when the key was pressed/released regardless of which
-- Magic weapon/spell triggered it.
local ChargeState = {
	Active = false,   -- true from key-down until the server-side InvokeClient resolves
	StartTime = 0,    -- tick() when the key went down
	Released = false, -- set true on key-up; the Charge branch polls this to end early
}

-- Generous ceiling above any real charge+travel window (max hold time plus
-- server processing and projectile travel) — a failsafe so MagicCritical's
-- arm-aim IK can't get stuck forever if the launch signal never arrives
-- (e.g. Activate returning early server-side with no equipped weapon).
local MAX_MAGIC_CHARGE_FAILSAFE = 10

local activeTweens = {}
local originalAnimations = {}
local weaponAnimations = {}

local function Equip()
	if not weaponSettings.WeaponActive.Value or CD.skillActive.Value then return end
	States.equipped = true

	-- Direct indexing here (animateScript[animName]) used to throw if any
	-- animName from itemIndex didn't exist as a child of THIS Animate script —
	-- which silently aborted the whole loop partway through, leaving whatever
	-- came after the failing key in iteration order never swapped. That
	-- partial failure is exactly what the stance watchdog kept detecting and
	-- retrying forever, since the same key always failed the same way.
	-- Unequip() already guarded with FindFirstChild; Equip() never did.
	for animName, animId in pairs(itemIndex.Index[weaponSettings.weaponModel.Name].Animations) do
		local animInstance = animateScript:FindFirstChild(animName)
		if animInstance then
			-- Only capture the baseline the FIRST time (Unequip clears the table):
			-- a second Equip() without an Unequip in between (server ForceEquip
			-- re-push after respawn, the old stance watchdog, etc.) would otherwise
			-- read the already-swapped weapon id and save THAT as "original",
			-- permanently corrupting the base idle/walk animations.
			if originalAnimations[animName] == nil then
				originalAnimations[animName] = animInstance.AnimationId
			end
			animInstance.AnimationId = animId
		end
	end

	task.wait(.05)
	States.equip.Value = true
	AbilitiesUI.Enabled = true
	--TechniquesUIFrame.Visible = true
	setHitboxActive(true)
end

local function Unequip()
	-- Reverting the Animate script's AnimationIds back to baseline must NEVER be
	-- gated behind WeaponActive/skillActive: if this ran only inside that guard,
	-- an Unequip that fires while a skill is still resolving (or after the weapon
	-- was already cleared server-side) would skip it entirely, leaving the base
	-- idle/walk/run animations stuck on the weapon-specific stance indefinitely —
	-- and since originalAnimations only got cleared in that same guarded block,
	-- the NEXT Equip() would then capture that stuck weapon pose as the new
	-- "original", permanently corrupting the baseline.
	for animName, animId in pairs(originalAnimations) do
		if animateScript:FindFirstChild(animName) then
			animateScript[animName].AnimationId = animId
		end
	end
	originalAnimations = {}

	if not weaponSettings.WeaponActive.Value or CD.skillActive.Value then return end

	States.equip.Value = false
	setHitboxActive(false)
	AbilitiesUI.Enabled = false
	--TechniquesUIFrame.Visible = false
	States.equipped = false
end

--[[ Disabled: this watchdog ended up interfering with normal manual
equip/unequip (via the Equip button) instead of only kicking in after a
genuinely stuck post-respawn stance — animations stopped resetting correctly
on unequip/re-equip. Needs a rework (likely: only run right after a respawn
signal, not on an indefinite timer) before turning back on.

local function isWeaponPhysicallyHeld()
	return weaponSettings.weaponModel ~= nil
		and character:FindFirstChild(weaponSettings.weaponModel.Name) ~= nil
end

local function isStanceApplied()
	if not weaponSettings.weaponModel then return true end
	local expectedAnimations = itemIndex.Index[weaponSettings.weaponModel.Name]
		and itemIndex.Index[weaponSettings.weaponModel.Name].Animations
	if not expectedAnimations then return true end

	for animName, expectedId in pairs(expectedAnimations) do
		local animInstance = animateScript:FindFirstChild(animName)
		if animInstance and animInstance.AnimationId ~= expectedId then
			return false
		end
	end
	return true
end

local staleStanceRetries = 0
local MAX_STANCE_RETRIES = 3

task.spawn(function()
	while character.Parent do
		task.wait(2)
		if isWeaponPhysicallyHeld() and not isStanceApplied() then
			if staleStanceRetries < MAX_STANCE_RETRIES then
				staleStanceRetries += 1
				warn("[GeneralTool] Weapon stance mismatch after equip — re-applying (attempt "
					.. staleStanceRetries .. "/" .. MAX_STANCE_RETRIES .. ")")
				Equip()
			end
		else
			staleStanceRetries = 0
		end
	end
end)
]]

ToolHandler.OnClientEvent:Connect(function(action, data) --This is the Initialization process
	if action == "NewWeapon" then
		--weaponSettings.weaponModel = weaponModel

		local weaponModel = RS.Items:FindFirstChild(data)

		print("Child Added: ", data)

		-- weaponSettings must be fully populated (and WeaponActive.Value set true)
		-- BEFORE the M1-combo animation loop below, not after: Animator:LoadAnimation
		-- yields on the animation asset, and "ForceEquip" arrives on this same
		-- RemoteEvent right behind "NewWeapon" on every respawn (ToolManager.Equip
		-- fires it straight after granting the weapon). Roblox runs each event's
		-- handler in its own thread, so that "ForceEquip" thread could reach
		-- Equip()'s `if not weaponSettings.WeaponActive.Value` guard WHILE this
		-- thread was still yielded loading M1 animations — seeing WeaponActive.Value
		-- still false, Equip() silently no-opped and the weapon's idle/run
		-- animations never got applied (the player could still attack once this
		-- handler finished, since that only needs weaponSettings.stats — matching
		-- the reported "works after a manual unequip/re-equip" symptom exactly).
		castingSettings.HB.Size = itemIndex.Index[weaponModel.Name].HBCasting.Size
		weaponSettings.weaponModel = weaponModel
		weaponSettings.toolType = weaponModel.ToolType.Value
		weaponSettings.stats = weaponModel.Stats
		weaponSettings.WeaponActive.Value = true

		--local simweaponAnimations = animationFolders[weaponModel.ToolType.Value][weaponModel.Stats.WeaponType.Value]
		--print(simweaponAnimations)
		weaponAnimations = {}
		for _, animObj in pairs(animationFolders[weaponModel.ToolType.Value][weaponModel.Stats.WeaponType.Value]:GetChildren()) do --Loads animations
			-- Key by name: "1".."4" stay numeric for combos, named ones ("Heavy") stay strings
			local track = Animator:LoadAnimation(animObj)
			weaponAnimations[tonumber(animObj.Name) or animObj.Name] = track
		end

		--Equip()
	elseif action == "ForceEquip" then
		print("ForceEquip")
		CD.forceEquipLock = data
		if data then
			task.delay(5, function()
				CD.forceEquipLock = false
			end)
		end
		Equip()
	elseif action == "ForceUnequip" then
		print("ForceUnequip")
		CD.forceEquipLock = data
		if data then
			task.delay(5, function()
				CD.forceEquipLock = false
			end)
		end
		Unequip()
	end
end)

--[[

UIS.InputBegan:Connect(function(input, GPE)
	if GPE or CD.equip or not weaponSettings.weaponModel or AliveData.Dying.Value or not weaponSettings.WeaponActive.Value or AliveData.Cutscene.Value then return end
	local keyCode = input.KeyCode
	local techniqueId = PlayerSettings.TechniqueLookup[keyCode]
	
	if keyCode == Enum.KeyCode.E then
		if  CD.skillActive.Value then return end
		CD.equip = true
		task.wait(.25)
		States.equipped = not States.equipped
		local flag = ToolHandlerServer:InvokeServer(States.equipped)
		print(flag)
		if flag then
			Equip()
		else --Unequip
			Unequip()
		end
		CD.equip = false
	end
	
	if not States.equipped or not States.equip.Value or CD.dazed.Value or CD.cutscene.Value then return end
	if input.UserInputType == Enum.UserInputType.MouseButton1 then
		if weaponSettings.toolType == "Melee" then
			MeleeM1()
		elseif weaponSettings.toolType == "Archery" then
			ArcheryM1()
		elseif weaponSettings.toolType == "Magic" then
			MagicM1()
		end
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 and weaponSettings.toolType == "Melee" then
		executeFeint()
	elseif keyCode == PlayerSettings.InputSettings.Block then
		States.block = true
		Combat:FireServer("Block", true)
		return
	elseif keyCode == PlayerSettings.InputSettings.Mode then
		CharacterHandlerEvent:FireServer("Mode", nil)
		return
	elseif techniqueId and not CD.skill then
		-- ... rest of technique handling remains the same
		local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..techniqueId]
		local techniqueName = techniqueFrameSlot.AbilityName.Text
		
		debounce(.1)
		if abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName].CoolDown then return end
		
		if weaponSettings.toolType == "Magic" then
			
			if MagicSpellIndex.Magic[techniqueName].FireType == "Placement" and techniqueId ~= weaponSettings.lastAbilityID then
				weaponSettings.lastAbilityID = techniqueId
				weaponSettings.placementActive = true
				placementManager()
			--elseif MagicSpellIndex.Magic[techniqueName].FireType == "Projectile" and techniqueId ~= weaponSettings.lastAbilityID and not castingSettings.MagicProjectileActive then
			--	weaponSettings.lastAbilityID = techniqueId
			--	castingSettings.MagicProjectileActive = true
			--	projectileManager()
			else --Actually doing skill
				if CD.skillQueue then return end
				
				if MagicSpellIndex.Magic[techniqueName].FireType == "Projectile" and techniqueId ~= weaponSettings.lastAbilityID and not castingSettings.MagicProjectileActive then
					weaponSettings.lastAbilityID = techniqueId
					castingSettings.MagicProjectileActive = true
					projectileManager()
				end
				
				weaponSettings.lastAbilityID = techniqueId
				CD.skillQueue = true
				CD.skill = true
				debounce(.1)
				if MagicSpellIndex.Magic[techniqueName].FireType == "Placement" or castingSettings.MagicCircleActive then
					placementManager()
				elseif MagicSpellIndex.Magic[techniqueName].FireType == "Projectile" or castingSettings.MagicProjectileActive then
					castingSettings.MagicProjectileActive = false
					projectileManager()
				end
				if techniqueName == "Null" then CD.skill = false return end
				if MagicSpellIndex.Magic[techniqueName].CoolDown then CD.skill = false return end
				task.spawn(function() --Start the Magic Spell Server
					ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MagicDefaults", FunctionName = "Cast", WeaponModelName = weaponSettings.weaponModel.Name}, true, 1, 300)
					report(techniqueId, CombatServer:InvokeServer(techniqueId, "Magic", {mouseCFrame = castingSettings.MouseEndPos}))
					castingSettings.MouseEndPos = nil
					
				end)
				task.wait(1)
				CD.skill = false
				return
			end
		else
			if CD.skillQueue then return end
			print("TECHNIQUEID: ", techniqueId)
			weaponSettings.lastAbilityID = techniqueId
			CD.skillQueue = true
			CD.skill = true
			local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..techniqueId]
			local techniqueName = techniqueFrameSlot.AbilityName.Text
			debounce(.1)
			if techniqueName == "Null" then CD.skill = false return end
			if abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName].CoolDown then CD.skill = false return end
			task.spawn(function()
				report(techniqueId, CombatServer:InvokeServer(techniqueId, weaponSettings.toolType, {mouseCFrame = player:GetMouse().Hit}))
			end)
			task.wait(1)
			CD.skill = false
			return
		end
	end
end)

UIS.InputEnded:Connect(function(input, GPE)
	if GPE or not weaponSettings.WeaponActive.Value or CD.dazed.Value or AliveData.Cutscene.Value then return end

	local keyCode = input.KeyCode
	if keyCode == PlayerSettings.InputSettings.Block then
		Combat:FireServer("Block", false)
		debounce(.3)
		States.block = false
	end
end)

]]

-- ==========================================
-- UNIFIED ACTION HANDLERS
-- ==========================================

local function handleEquip(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		if CD.equip or not weaponSettings.weaponModel or AliveData.Dying.Value or CD.skillActive.Value or AliveData.Cutscene.Value or AliveData.Ragdoll.Value or CD.forceEquipLock then return end
		CD.equip = true
		task.wait(.25)
		States.equipped = not States.equipped
		local flag = ToolHandlerServer:InvokeServer(States.equipped)
		if flag then Equip() else Unequip() end
		task.wait(1)
		CD.equip = false
	end

	return Enum.ContextActionResult.Pass
end

local function handleM1(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		if not States.equipped or not States.equip.Value or CD.dazed.Value or CD.cutscene.Value or AliveData.Ragdoll.Value or (CD.Dash.Value ~= CD.DashHitWindow.Value) then return end

		--if not States.equipped or not States.equip.Value or CD.dazed.Value or CD.cutscene.Value or AliveData.Ragdoll.Value or (CD.Dash.Value ~= CD.DashHitWindow.Value) then return end

		if weaponSettings.toolType == "Melee" then
			MeleeM1()
		elseif weaponSettings.toolType == "Archery" then
			ArcheryM1()
		elseif weaponSettings.toolType == "Magic" then
			MagicM1()
		end
	end

	return Enum.ContextActionResult.Pass
end

local function handleFeint(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		if AliveData.Ragdoll.Value then return end

		-- Dash-Cancel first, gated on NOTHING but "is a dash actually running".
		-- It shares the Feint input but is a movement action, so neither of
		-- Feint's own requirements applies to it:
		--   * toolType == "Melee" -- Feint interrupts a melee M1 swing. Gating the
		--     dash-cancel reroute on it meant right-click never reached
		--     executeFeint() on a Magic/Archery weapon, so dash-cancel silently
		--     did nothing for magic characters/Modes (reported for Quagmire).
		--   * being equipped -- Dash works unequipped, so cancelling it must too
		--     (Direct Request). executeFeint()'s own dash branch returns before
		--     any equip/weapon logic, so routing is all that's needed here.
		if CD.Dash.Value then
			executeFeint()
			return Enum.ContextActionResult.Pass
		end

		if weaponSettings.toolType == "Melee" then
			executeFeint()
		end
	end

	return Enum.ContextActionResult.Pass
end

local function handleBlock(actionName, inputState, inputObject)
	if not States.equipped or not States.equip.Value or CD.dazed.Value or CD.cutscene.Value or AliveData.Ragdoll.Value then return end

	if inputState == Enum.UserInputState.Begin then
		States.block = true
		Combat:FireServer("Block", true)
	elseif inputState == Enum.UserInputState.End then
		Combat:FireServer("Block", false)
		debounce(.3)
		States.block = false
	end

	return Enum.ContextActionResult.Pass
end

local function handleCritical(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		if not States.equipped or not States.equip.Value or CD.dazed.Value or CD.cutscene.Value or AliveData.Ragdoll.Value or (CD.Dash.Value ~= CD.DashHitWindow.Value) then return end

		if weaponSettings.toolType == "Melee" then
			MeleeCritical()
		elseif weaponSettings.toolType == "Magic" then
			MagicCritical()
		end
		-- Extend later: Archery heavy variant goes here
	elseif inputState == Enum.UserInputState.End then
		-- Only meaningful for a charge-hold ability (Magic) — Melee's
		-- MeleeCritical already resolves its own windup/recovery internally
		-- and ignores this. Marks the hold as released so the " Charge"
		-- branch in CombatServer.OnClientInvoke stops waiting immediately
		-- instead of sitting until the server's own max-charge-time elapses.
		if ChargeState.Active then
			ChargeState.Released = true
		end
	end

	return Enum.ContextActionResult.Pass
end

local function handleSkill(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		--vv Quick Time Event Check vv
		local slotNum = tonumber(string.match(actionName, "%d+"))
		if not slotNum then return Enum.ContextActionResult.Pass end

		-- [NEW] Intercept input if a QTE is currently active
		if QTEState.Active then
			QTEState.PressedID = slotNum
			QTEState.Resolved = true
			return Enum.ContextActionResult.Sink -- Sink the input so the skill doesn't actually fire
		end
		--^^ Quick Time Event Check ^^

		-- QTE-style cancel: pressing the SAME slot again while its skill is
		-- still running ends it early instead of being silently swallowed by
		-- the SkillActive guard below. Gated per-technique (Cancelable +
		-- MinCancelDelay in Techniques index — currently just Thrust Barrage)
		-- so this doesn't change behavior for every other skill; the actual
		-- 1s "can't cancel during windup" enforcement lives server-side in
		-- CombatManager.TryCancelSkill, this is just what lets the press reach it.
		if CD.skillActive.Value and slotNum == weaponSettings.lastAbilityID then
			local techniqueFrameSlot = TechniquesUIFrame:FindFirstChild("TechniqueSlot"..slotNum)
			local techniqueName = techniqueFrameSlot and techniqueFrameSlot.AbilityName.Text
			local toolAbilityIndex = techniqueName and weaponSettings.toolType and abilityIndex[weaponSettings.toolType]
			local technique = toolAbilityIndex and toolAbilityIndex[weaponSettings.toolType] and toolAbilityIndex[weaponSettings.toolType][techniqueName]
			if technique and technique.Cancelable then
				Combat:FireServer("Cancel Skill", technique.MinCancelDelay or 0)
				return Enum.ContextActionResult.Sink
			end
		end

		if not States.equipped or not States.equip.Value or CD.dazed.Value or CD.cutscene.Value or CD.skill or CD.skillActive.Value or AliveData.Ragdoll.Value then
			return Enum.ContextActionResult.Pass
		end

		local slotNum = tonumber(string.match(actionName, "%d+"))
		if not slotNum then return end

		local techniqueFrameSlot = TechniquesUIFrame:FindFirstChild("TechniqueSlot"..slotNum)
		if not techniqueFrameSlot then return end

		local techniqueName = techniqueFrameSlot.AbilityName.Text
		if techniqueName == "Null" then return end

		-- weaponSettings.toolType/the UI's technique label are both populated
		-- async (from the "NewWeapon" ToolHandler event and the PlayerData.Techniques
		-- .Changed replication respectively) — a skill press landing in the gap
		-- right after a character switch (before either has caught up) used to
		-- index straight into abilityIndex[...][...][techniqueName] and throw,
		-- which only ate that one press, but did so with a raw script error
		-- instead of a clean no-op. Guard each level explicitly instead.
		local toolAbilityIndex = weaponSettings.toolType and abilityIndex[weaponSettings.toolType]
		local technique = toolAbilityIndex and toolAbilityIndex[weaponSettings.toolType] and toolAbilityIndex[weaponSettings.toolType][techniqueName]
		if not technique then
			warn(("[GeneralTool] handleSkill: no technique data for %q under toolType %q (slot %d) — ignoring press."):format(tostring(techniqueName), tostring(weaponSettings.toolType), slotNum))
			return Enum.ContextActionResult.Pass
		end
		if technique.CoolDown then return end

		if weaponSettings.toolType == "Magic" then

			-- PLACEMENT: First press opens the circle
			if MagicSpellIndex.Magic[techniqueName].FireType == "Placement" and slotNum ~= weaponSettings.lastAbilityID then
				weaponSettings.lastAbilityID = slotNum  -- Assign AFTER the check
				weaponSettings.placementActive = true
				placementManager()
				return -- Exit early, wait for second press

					-- PROJECTILE: First press arms the projectile manager
			elseif MagicSpellIndex.Magic[techniqueName].FireType == "Projectile" and slotNum ~= weaponSettings.lastAbilityID and not castingSettings.MagicProjectileActive then
				weaponSettings.lastAbilityID = slotNum  -- Assign AFTER the check
				castingSettings.MagicProjectileActive = true
				projectileManager()
				return -- Exit early, wait for second press

			else
				-- SECOND PRESS: Actually fire the skill
				if CD.skillQueue then return end

				weaponSettings.lastAbilityID = slotNum
				CD.skillQueue = true
				CD.skill = true
				debounce(.1)

				-- Close placement circle or projectile manager if active
				if MagicSpellIndex.Magic[techniqueName].FireType == "Placement" or castingSettings.MagicCircleActive then
					placementManager()
				elseif MagicSpellIndex.Magic[techniqueName].FireType == "Projectile" or castingSettings.MagicProjectileActive then
					castingSettings.MagicProjectileActive = false
					projectileManager()
				end

				if MagicSpellIndex.Magic[techniqueName].CoolDown then CD.skill = false return end

				task.spawn(function()
					ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MagicDefaults", FunctionName = "Cast", WeaponModelName = weaponSettings.weaponModel.Name}, true, 1, 300)
					local mouseTarget = castingSettings.MouseEndPos or Mouse.Hit.Position
					report(slotNum, CombatServer:InvokeServer(slotNum, "Magic", {mouseCFrame = mouseTarget}))
					castingSettings.MouseEndPos = nil
				end)

				task.wait(1)
				CD.skill = false
				return
			end

		else
			-- MELEE / ARCHERY skills
			if CD.skillQueue then return end

			weaponSettings.lastAbilityID = slotNum
			CD.skillQueue = true
			CD.skill = true
			debounce(.1)

			task.spawn(function()
				local targetCFrame = (inputObject.UserInputType == Enum.UserInputType.Gamepad1)
					and (player.Character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -20))
					or player:GetMouse().Hit.Position  -- .Position so it's always a Vector3

				report(slotNum, CombatServer:InvokeServer(slotNum, weaponSettings.toolType, {mouseCFrame = targetCFrame}))
			end)

			task.wait(1)
			CD.skill = false
		end
	end

	return Enum.ContextActionResult.Pass
end

local function handleAwakening(actionName, inputState, inputObject)
	if inputState == Enum.UserInputState.Begin then
		CharacterHandlerEvent:FireServer("Mode", nil)
	end
	return Enum.ContextActionResult.Pass
end

function setHitboxActive(live)
	castingSettings.Live = live
	-- Dot-accessing HumanoidRootPart throws if the root is gone (e.g. mid-death),
	-- which killed the whole equip/unequip thread
	local characterRoot = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if live then
		if not characterRoot then return end
		castingSettings.HB.Parent = workspace.FX
		-- Position hitbox at weapon with proper orientation
		castingSettings.HB.CFrame = characterRoot.CFrame * CFrame.new(0, 0, -castingSettings.HB.Size.Z/2)

		local weld = Instance.new("WeldConstraint")
		weld.Part0 = castingSettings.HB
		weld.Part1 = characterRoot
		weld.Name = "HBWeld"
		weld.Parent = characterRoot
	else
		castingSettings.HB.Parent = nil
		if characterRoot and characterRoot:FindFirstChild("HBWeld") then
			characterRoot:FindFirstChild("HBWeld"):Destroy()
		end
	end
end

function debounce(timeSet)
	CD.debounceTimeSet = timeSet
	if not CD.debounceFlag then
		CD.debounceFlag = true
		CD.debounce = true
		--[[
		for i = CD.debounceTimeSet , 0, -.05 do
			task.wait(.05)
			print(i)
		end
		
		while CD.debounceTimeSet > 0 do
			CD.debounceTimeSet -= .05
			task.wait(.05)
		end
		]]
		repeat
			CD.debounceTimeSet -= .05
			task.wait(.05)
		until CD.debounceTimeSet > 0 or CD.faint

		CD.debounce = false
		CD.debounceFlag = false
	end
end

local overlapParams = OverlapParams.new()
overlapParams.FilterType = Enum.RaycastFilterType.Exclude
overlapParams.FilterDescendantsInstances = {player.Character}
overlapParams.CollisionGroup = "Entity"  -- Only detect parts in this group
overlapParams.RespectCanCollide = false  -- optional, recommended false

local function checkInitialHits()
	if castingSettings.Active then return end
	castingSettings.HB.Color = Color3.fromRGB(0, 153, 255)
	castingSettings.Active = true
	local hits = workspace:GetPartsInPart(castingSettings.HB, overlapParams)
	local hitTargets = {}
	for _, part in ipairs(hits) do
		local character = part:FindFirstAncestorOfClass("Model")
		if character and string.find(part.Name, "HB")  then
			if not table.find(hitTargets, character) then
				table.insert(hitTargets, character)

				-- Visual feedback
				--spawnHitEffect(part.Position)

			end
		end
	end

	if #hitTargets > 0 then
		--local a
		--a = math.random(1, 3)
		--ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "Damage", WeaponModelName = weaponSettings.weaponModel.Name, WeaponModelType = weaponSettings.weaponModel.Stats.WeaponType.Value, SFXDamage = a}, true, 1, 100)
		Combat:FireServer(weaponSettings.toolType .. " M1", hitTargets, weaponSettings.combo);
		if weaponSettings.toolType == "Magic" then
			weaponAnimations[1]:Stop(); weaponAnimations[2]:Play()
		end
	else
		if weaponSettings.toolType == "Magic" then
			weaponAnimations[1]:Stop();
			Combat:FireServer("MagicM1NullFire", hitTargets, weaponSettings.combo);
		end
	end
	castingSettings.Active = false
end

local function checkCriticalHits()
	if castingSettings.Active then return end
	castingSettings.HB.Color = Color3.fromRGB(255, 170, 0)
	castingSettings.Active = true
	local hits = workspace:GetPartsInPart(castingSettings.HB, overlapParams)
	local hitTargets = {}
	for _, part in ipairs(hits) do
		local hitCharacter = part:FindFirstAncestorOfClass("Model")
		if hitCharacter and string.find(part.Name, "HB") then
			if not table.find(hitTargets, hitCharacter) then
				table.insert(hitTargets, hitCharacter)
			end
		end
	end

	if #hitTargets > 0 then
		-- Server must have a matching branch: Combat.OnServerEvent -> "Melee Heavy"
		Combat:FireServer(weaponSettings.toolType .. " Critical", hitTargets, weaponSettings.combo)
	end
	castingSettings.Active = false
end

local function validating()
	return States.equipped and not CD.equip and not CD.parried.Value and not CD.stun.Value and not CD.dazed.Value
end

function executeFeint()
	-- Dash-Cancel takes priority over Feint on this same right-click input: while
	-- actively dashing (including mid dash-hit), right-click always means "cancel
	-- the dash," never "feint the dash-attack's swing." Animate/init.local.luau's
	-- Dash() loop decides on its own whether the cancel is actually still eligible
	-- (inside the .15s window, no dash-hit already landed) — this is just routing.
	if CD.Dash.Value then
		DashCancelBindable:Fire()
		return
	end

	if CD.m1.Value and not CD.faint and CD.faintWindow and weaponSettings.combo == 1 and validating() then
		CD.faint = true
		States.faint = true

		-- Stop current melee animation
		if weaponAnimations[weaponSettings.combo] then
			weaponAnimations[weaponSettings.combo]:Stop()
		end

		-- Disable weapon trail
		if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
			weaponSettings.weaponModel.WeaponTrail.Enabled = false
		end

		-- Reset combo
		weaponSettings.combo = 1

		-- Stop swing states
		CD.swing = false
		CD.m1.Value = false
		CD.faintWindow = false

		-- Notify server about feint (optional - if you want server validation)
		Combat:FireServer("Feint", {combo = weaponSettings.combo})
		-- Wait for feint recovery time
		task.wait(Timing.faint)

		-- Reset feint states
		CD.faint = false
		States.faint = false
	end
end

-- Update the MeleeM1 function to better handle feint interruption
function MeleeM1()
	if CD.cutscene.Value or CD.m1.Value or States.block or CD.dazed.Value or CD.swing or CD.skillActive.Value or CD.block.Value or CD.stun.Value or not weaponSettings.stats or CD.parried.Value or CD.debounce or not validating() then return end

	-- Reset combo if too much time has passed
	if time() - weaponSettings.lastHit > weaponSettings.stats.SwingSpeed.Value * 3 then
		CD.m1ing.Value = false
		weaponSettings.combo = 1
		AliveData.HitCombo.Value = 1
		--if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
		--	weaponSettings.weaponModel.WeaponTrail.Enabled = false
		--end
	end

	-- Enable weapon trail
	--if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
	--	weaponSettings.weaponModel.WeaponTrail.Enabled = true
	--end

	weaponSettings.lastHit = time()
	CD.faintWindow = true  -- Enable feint window
	CD.swing = true
	CD.m1.Value = true
	CD.m1ing.Value = true

	task.spawn(function()
		debounce(weaponSettings.stats.SwingSpeed.Value*.75)
	end)

	-- Play animation
	if weaponAnimations[weaponSettings.combo] then
		weaponAnimations[weaponSettings.combo]:Play()
		if weaponSettings.combo ~= 1 and weaponAnimations[weaponSettings.combo - 1] then
			weaponAnimations[weaponSettings.combo - 1]:Stop()
		end
	end
	task.spawn(function()
		local a
		if itemIndex.Types[weaponSettings.weaponModel.Stats.WeaponType.Value].SFXSwing then
			a = itemIndex.Types[weaponSettings.weaponModel.Stats.WeaponType.Value].SFXSwing[math.random(1, #itemIndex.Types[weaponSettings.weaponModel.Stats.WeaponType.Value].SFXSwing)]
		end
		ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "M1", WeaponModelName = weaponSettings.weaponModel.Name, WeaponModelType = weaponSettings.weaponModel.Stats.WeaponType.Value, SFXSwing = a}, true, 1, 100)
	end)
	-- Wait for most of the swing
	task.wait(weaponSettings.stats.SwingSpeed.Value * .85)

	-- Check if feinted or interrupted
	if States.faint or States.block or CD.stun.Value then 
		States.faint = false
		weaponSettings.combo = 1
		if weaponAnimations[weaponSettings.combo] then
			weaponAnimations[weaponSettings.combo]:Stop()
		end
		AliveData.HitCombo.Value = 1
		--if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
		--	weaponSettings.weaponModel.WeaponTrail.Enabled = false
		--end
		CD.m1.Value = false
		CD.swing = false
		CD.faintWindow = false
		CD.m1ing.Value = false
		task.spawn(function()
			ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "M1", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 100)
		end)
		return 
	end

	CD.faintWindow = false  -- Close feint window
	task.spawn(function()
		checkInitialHits()
	end)

	--weaponSettings.SFXSwordSwings[math.random(1,2)]:Play()
	-- Handle combo progression
	if weaponSettings.combo == weaponSettings.stats.Swings.Value then
		weaponSettings.combo = 1
		AliveData.HitCombo.Value = 1
		--task.spawn(function()
		--	ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "M1", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 100)
		--end)
		CD.m1.Value = false
		task.wait(weaponSettings.stats.SwingSpeed.Value)
		task.spawn(function()
			ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "M1", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 100)
		end)
		task.wait(weaponSettings.stats.SwingSpeed.Value * .2)
		CD.swing = false
		CD.m1ing.Value = false
		--CD.m1.Value = false
		return
	else
		weaponSettings.combo += 1
		AliveData.HitCombo.Value += 1

		task.wait(weaponSettings.stats.SwingSpeed.Value*.1)
	end

	CD.m1.Value = false
	CD.swing = false

	--if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
	--	weaponSettings.weaponModel.WeaponTrail.Enabled = false
	--end

	--ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "M1", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 100)

	task.wait(weaponSettings.stats.SwingSpeed.Value * .6)

	if time() - weaponSettings.lastHit > weaponSettings.stats.SwingSpeed.Value then
		CD.m1ing.Value = false
		AliveData.HitCombo.Value = 1
	end

	if not CD.m1ing.Value then
		task.spawn(function()
			ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "M1", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 100)
		end)
	end

end

-- ==========================================
-- HEAVY ATTACK / CRIT
-- Flow: guards -> flags -> windup (telegraph, feintable) -> interrupt check -> hit -> recovery
-- ==========================================
function MeleeCritical()
	-- Same guards as MeleeM1, plus the heavy flag itself
	if CD.cutscene.Value or CD.m1.Value or CD.heavy or States.block or CD.dazed.Value or CD.swing or CD.skillActive.Value or CD.block.Value or CD.stun.Value or not weaponSettings.stats or CD.parried.Value or CD.debounce or not validating() then return end
	-- Heavy-specific cooldown
	if time() - HeavySettings.lastHeavy < HeavySettings.cooldown then return end

	HeavySettings.lastHeavy = time()
	CD.heavy = true
	CD.swing = true
	CD.m1.Value = true

	-- Fall 70% slower for the duration of the critical (windup through
	-- recovery): gravity re-accumulates into AssemblyLinearVelocity.Y every
	-- physics step regardless of what we set it to on a given tick (same
	-- reasoning as the dash-hit/dash-cancel airborne holds in Animate's
	-- Dash()), so this has to keep re-damping Y every frame rather than
	-- scale it once. Only dampens downward motion (Y < 0) — upward velocity
	-- (jumps, knockback) is left alone.
	task.spawn(function()
		while CD.heavy do
			local hrp = character and character:FindFirstChild("HumanoidRootPart")
			if not hrp then break end
			local vel = hrp.AssemblyLinearVelocity
			if vel.Y < 0 then
				hrp.AssemblyLinearVelocity = Vector3.new(vel.X, vel.Y * 0.3, vel.Z)
			end
			task.wait()
		end
	end)
	CD.m1ing.Value = true
	CD.faintWindow = true -- heavy can be feint-cancelled during the windup

	-- WINDUP: play the heavy animation (Animation named "Critical" in the weapon-type folder)
	local heavyTrack = weaponAnimations["Critical"]
	if heavyTrack then heavyTrack:Play() end

	-- Windup VFX/SFX for nearby clients (needs MeleeDefaults.Heavy on the client replicator)
	task.spawn(function()
		ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "Critical", WeaponModelName = weaponSettings.weaponModel.Name, WeaponType = weaponSettings.weaponModel.Stats.WeaponType.Value}, true, 1, 100)
	end)

	task.wait(HeavySettings.windupTime)

	-- INTERRUPT CHECK: feinted, blocked, or stunned during windup
	if States.faint or States.block or CD.stun.Value then
		States.faint = false
		if heavyTrack then heavyTrack:Stop() end
		CD.m1.Value = false
		CD.swing = false
		CD.heavy = false
		CD.faintWindow = false
		CD.m1ing.Value = false
		task.spawn(function()
			ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MeleeDefaults", FunctionName = "Critical", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 100)
		end)
		return
	end

	CD.faintWindow = false -- Windup finished — no longer cancellable

	-- IMPACT: hitbox check + fire "Melee Heavy" to server
	checkCriticalHits()

	-- RECOVERY: endlag before control returns
	task.wait(weaponSettings.stats.SwingSpeed.Value * HeavySettings.recoveryTime)

	CD.m1.Value = false
	CD.swing = false
	CD.m1ing.Value = false
	CD.heavy = false
end

function ArcheryM1()
	if CD.cutscene.Value or CD.m1.Value or CD.decisiveShot or States.block or CD.dazed.Value or CD.swing or CD.skillActive.Value or CD.block.Value or CD.stun.Value or not weaponSettings.stats or CD.parried.Value or CD.debounce or not validating() then return end

	CD.faintWindow = true
	CD.swing = true
	CD.m1.Value = true --Do on server
	CD.m1ing.Value = true

	task.spawn(function()
		debounce(weaponSettings.stats.SwingSpeed.Value*.75)
	end)

	weaponSettings.soundIndex = math.random(1,2)
	weaponSettings.SFXBowM1[weaponSettings.soundIndex]:Play()

	local animIndex = math.random(1, 2)
	weaponAnimations[animIndex]:Play()

	task.wait(weaponSettings.stats.SwingSpeed.Value * .9)
	if States.faint or States.block or CD.stun.Value then States.faint = false; weaponSettings.SFXBowM1[weaponSettings.soundIndex]:Stop(); weaponAnimations[animIndex]:Stop(); CD.m1.Value = false; CD.swing = false; CD.m1ing.Value = false return end
	CD.faintWindow = false
	checkInitialHits()
	--Fire to server
	task.wait(weaponSettings.stats.SwingSpeed.Value*.1)

	CD.m1.Value = false
	CD.swing = false
	CD.m1ing.Value = false
end

function MagicM1()
	-- ChargeState.Active is set synchronously by MagicCritical() at key-down,
	-- before the "Magic Critical" remote round-trip resolves CD.skillActive.Value
	-- server-side — without this check, an M1 click landing in that gap passes
	-- every other guard here and fires a second, uncharged shot alongside the
	-- charge that's still building (e.g. a double Stone Bullet from one hold).
	if CD.cutscene.Value or CD.m1.Value or States.block or CD.dazed.Value or CD.swing or CD.skillActive.Value or CD.block.Value or CD.stun.Value or not weaponSettings.stats or CD.parried.Value or CD.debounce or ChargeState.Active or not validating() then return end
	-- Cross-attack-type debounce: can't chain straight off a recent Critical.
	if time() - lastMagicCriticalTime < MAGIC_ATTACK_SWITCH_DEBOUNCE then return end

	lastMagicM1Time = time()

	CD.faintWindow = true
	CD.swing = true
	CD.m1.Value = true --Do on server
	CD.m1ing.Value = true
	weaponSettings.lastHit = time()

	task.spawn(function()
		debounce(weaponSettings.stats.SwingSpeed.Value)
	end)

	Combat:FireServer("Magic M1 Start")

	weaponAnimations[1]:Play()

	while not (States.faint or States.block or CD.stun.Value) and time() - weaponSettings.lastHit < weaponSettings.stats.SwingSpeed.Value do
		task.wait()
	end

	if States.faint or States.block or CD.stun.Value then States.faint = false; Combat:FireServer("Magic Cancel"); weaponAnimations[1]:Stop(); CD.m1.Value = false; CD.swing = false; CD.faintWindow = false; CD.m1ing.Value = false return end

	checkInitialHits()

	CD.m1.Value = false
	CD.swing = false
	CD.m1ing.Value = false
end

-- Magic's Critical/Heavy attack — mirrors MeleeCritical's role (bound to the
-- same R/ButtonR2/CriticalFrame input via handleCritical) but the actual
-- charge/windup/damage/VFX all live server-side in whatever module the
-- equipped weapon's DefaultSpell resolves to (e.g. Stone Bullet.luau's
-- StoneBulletServer.Activate) — see Combat/CombatHandler/init.legacy.luau's
-- "Magic Critical" branch. This function only needs to kick that off and set
-- the same client-side cooldown bookkeeping other attacks use; the server's
-- own SkillActive/M1 lock (set inside Activate) is what actually gates
-- everything else for the duration of the charge+cast.
function MagicCritical()
	-- CD.m1.Value/CD.swing guard the reverse of MagicM1's ChargeState.Active
	-- check above: an in-flight M1 swing hasn't set CD.skillActive.Value yet
	-- (that's server-side, set inside Activate), so without this a Critical
	-- press mid-swing would start a second, concurrent cast.
	if CD.cutscene.Value or CD.skillActive.Value or CD.dazed.Value or CD.stun.Value or CD.parried.Value or not weaponSettings.stats or CD.m1.Value or CD.swing or not validating() then return end
	if time() - HeavySettings.lastHeavy < HeavySettings.cooldown then return end
	-- Cross-attack-type debounce: can't chain straight off a recent M1.
	if time() - lastMagicM1Time < MAGIC_ATTACK_SWITCH_DEBOUNCE then return end

	HeavySettings.lastHeavy = time()
	lastMagicCriticalTime = time()

	-- Charge tracking for the generic " Charge" branch in
	-- CombatServer.OnClientInvoke — reset every time a new charge starts so a
	-- stale Released flag from a previous cast can't end this one instantly.
	ChargeState.Active = true
	ChargeState.Released = false
	ChargeState.StartTime = tick()

	-- Fireball-style arm aiming: drive the same shoulder IK/render-step loop
	-- projectileManager() already uses for placement-type Magic casts, so the
	-- casting arm visually tracks the mouse for the whole hold. The " Charge"
	-- branch in CombatServer.OnClientInvoke reads Mouse.Hit.Position live at
	-- release and sends the direction back to the server (see Stone
	-- Bullet.luau's clientAimDirection/data.direction read) — this just needs
	-- to be active for the duration of the charge.
	castingSettings.MagicProjectileActive = true
	projectileManager()

	Combat:FireServer("Magic Critical")

	-- Failsafe: MagicProjectileLaunched should fire once StoneBulletCritical's
	-- launch (status 2) replicates back, but if Activate ever returns early
	-- server-side (e.g. no equipped weapon found) that never happens — don't
	-- leave the arm stuck aiming forever.
	local thisChargeStart = ChargeState.StartTime
	task.delay(MAX_MAGIC_CHARGE_FAILSAFE, function()
		if castingSettings.MagicProjectileActive and ChargeState.StartTime == thisChargeStart then
			castingSettings.MagicProjectileActive = false
			projectileManagerDisconnect()
		end
	end)
end

-- The real "stop tracking" moment for MagicCritical's arm-aim: fired by
-- Earth.luau's EarthModule.StoneBulletCritical when status 2 (Launch) is
-- received client-side, i.e. the instant the shot actually leaves the wand —
-- not when the charge-hold input itself resolves (see the " Charge" branch
-- in CombatServer.OnClientInvoke, which deliberately no longer disconnects
-- this on its own).
MagicProjectileLaunched.Event:Connect(function()
	if castingSettings.MagicProjectileActive then
		castingSettings.MagicProjectileActive = false
		projectileManagerDisconnect()
	end
end)

-- How far straight down from the player to banish whichever placement
-- preview model (circle/line) isn't currently active. Client-only models, so
-- nobody else ever sees them move -- this is just far enough that neither
-- model's particles are visible at the player's own camera distance.
local HIDE_OFFSET = 200

-- Line-shaped placement preview (Earth Fortress's wall variant, and any other
-- technique that opts in via MagicSpells' LineThreshold). Oriented like
-- Earth Fortress.luau's own buildWall: perpendicular to the caster->aim line,
-- run direction in the horizontal plane, sitting flat on the ground at
-- targetPos. Length comes from the technique's own MagicLineSize if it authors
-- one, otherwise it falls back to MagicCircleSize so a technique can still get
-- away with a single preview-scale number.
local function lineLength(techniqueName)
	local technique = MagicSpellIndex.Magic[techniqueName]
	return technique.MagicLineSize or technique.MagicCircleSize or 10
end

local function placeLine(techniqueName, targetPos, facingDirection)
	local runDirection = Vector3.new(-facingDirection.Z, 0, facingDirection.X)
	if runDirection.Magnitude == 0 then
		runDirection = Vector3.new(1, 0, 0)
	end
	runDirection = runDirection.Unit

	local length = lineLength(techniqueName)
	castingSettings.MagicLineModel.CFrame = CFrame.lookAt(targetPos, targetPos + runDirection)
	castingSettings.MagicLineModel.Main.Circle.Size = NumberSequence.new(length)
end

local function Placement(techniqueName, MaxDist)
	--Place MagicCircle / MagicLine
	local mousePos = Mouse.Hit.Position
	local charPos = character.HumanoidRootPart.Position
	local direction = Vector3.new(mousePos.X, 0, mousePos.Z) - Vector3.new(charPos.X, 0, charPos.Z)
	local distance = math.min(direction.Magnitude, MaxDist)
	if direction.Magnitude > 0 then
		direction = direction.Unit
	end
	local targetPos = charPos + (direction * distance)

	-- Raycast down to ground
	local rayOrigin = targetPos + Vector3.new(0, 50, 0)
	local rayDirection = Vector3.new(0, -500, 0)
	local rayParams = RaycastParams.new()
	rayParams.FilterType = Enum.RaycastFilterType.Exclude
	rayParams.FilterDescendantsInstances = {workspace.Entities, workspace.FX}
	rayParams.CollisionGroup = "Ground"

	local raycastResult = workspace:Raycast(rayOrigin, rayDirection, rayParams)
	if raycastResult then
		targetPos = raycastResult.Position
	else
		targetPos = Vector3.new(targetPos.X, charPos.Y - 2, targetPos.Z) -- fallback
	end

	-- LineThreshold (opt-in, see MagicSpells.luau) switches the preview shape
	-- live as the cast distance crosses it -- mirrors Earth Fortress.luau's
	-- own DOME_THRESHOLD so the preview always matches what the server will
	-- actually build. Both models stay parented for the whole placement
	-- session (see placementManager); the inactive one is instantly banished
	-- HIDE_OFFSET studs straight down from the player (client-only model, so
	-- nobody else ever sees it move) instead of just disabling its emitter in
	-- place -- disabling alone still lets already-emitted particles finish
	-- fading out at the old aim position, which is a visible leftover the
	-- instant the two shapes' footprints don't coincide (e.g. right at the
	-- threshold, aiming at a wall-length line vs. a small circle).
	local lineThreshold = MagicSpellIndex.Magic[techniqueName].LineThreshold
	local useLine = lineThreshold ~= nil and distance > lineThreshold
	local hidePos = charPos - Vector3.new(0, HIDE_OFFSET, 0)

	castingSettings.MagicLineModel.Main.Circle.Enabled = useLine
	castingSettings.MagicCircleModel.Main.Circle.Enabled = not useLine

	if useLine then
		placeLine(techniqueName, targetPos, direction)
		castingSettings.MagicCircleModel.Position = hidePos
	else
		castingSettings.MagicCircleModel.Position = targetPos
		castingSettings.MagicLineModel.Position = hidePos
	end

	castingSettings.MouseEndPos = targetPos
end

function placementManager()
	local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..weaponSettings.lastAbilityID]
	local techniqueName = techniqueFrameSlot.AbilityName.Text

	if weaponSettings.placementActive and not castingSettings.MagicCircleActive then --Spawn Magic Cricle/Line
		castingSettings.MagicCircleActive = true
		--if Mouse.Target:IsDescendantOf(workspace.Map) then
		local size = MagicSpellIndex.Magic[techniqueName].MagicCircleSize
		castingSettings.MagicCircleModel.Main.Circle.Size = NumberSequence.new(size)
		castingSettings.MagicLineModel.Main.Circle.Size = NumberSequence.new(lineLength(techniqueName))

		-- Both models are parented up front (not swapped in/out per Placement()
		-- call) -- reparenting a ParticleEmitter's ancestor resets it, which is
		-- what caused the old hard pop between shapes. Crossing LineThreshold
		-- mid-aim now teleports the newly-inactive model HIDE_OFFSET studs
		-- under the player instead (see Placement) -- instant, and no
		-- leftover fade-out sitting at the old aim position. The line model
		-- only needs parenting at all when this technique actually has a
		-- variant possibility (LineThreshold set); a plain circle technique
		-- like Earth Lance never touches it.
		castingSettings.MagicCircleModel.Parent = workspace.FX
		castingSettings.MagicCircleModel.Main.Circle.Enabled = true
		local hasLineVariant = MagicSpellIndex.Magic[techniqueName].LineThreshold ~= nil
		if hasLineVariant then
			castingSettings.MagicLineModel.Parent = workspace.FX
			castingSettings.MagicLineModel.Main.Circle.Enabled = false
		end

		castingSettings.MagicCircleConnection = Mouse.Move:Connect(function()
			Placement(techniqueName, MagicSpellIndex.Magic[techniqueName].CastDistance)
		end)
		Placement(techniqueName, MagicSpellIndex.Magic[techniqueName].CastDistance)
		--end
	elseif weaponSettings.placementActive and castingSettings.MagicCircleActive then -- Remove magic circle/line if applicable

		local Sound = SoundTemplate:Clone()
		Sound.Parent = character.HumanoidRootPart
		Sound.Volume = .5
		Sound.SoundId = SFX.MagicCircleCompletion
		Sound:Play()

		Debris:AddItem(Sound, 3)

		if castingSettings.MagicCircleConnection then
			castingSettings.MagicCircleConnection:Disconnect()
			castingSettings.MagicCircleConnection = nil
		end
		castingSettings.MagicCircleModel.Parent = nil
		castingSettings.MagicLineModel.Parent = nil
		castingSettings.MagicCircleActive = false
		weaponSettings.placementActive = false
	elseif weaponSettings.placementActive then
		if castingSettings.MagicCircleConnection then
			castingSettings.MagicCircleConnection:Disconnect()
			castingSettings.MagicCircleConnection = nil
		end
		weaponSettings.placementActive = false
	else
		return
	end
end

function projectileManager()
	-- Re-entrancy guard: spamming the projectile input while already aiming
	-- (i.e. MagicProjectileActive already true) used to fall through and
	-- build a brand new IKControl/aimTarget/RenderStep binding on top of the
	-- existing one every call, orphaning the previous set (only the LATEST
	-- one stayed referenced in castingSettings, so projectileManagerDisconnect
	-- could only ever clean up the most recent stack) — this is what left the
	-- arm visibly stuck after spamming. Already-armed is a no-op now; nothing
	-- past this point needs to run again until the cast actually resolves.
	if castingSettings.MagicProjectileActive and castingSettings.ProjectileConnection then
		castingSettings.MouseEndPos = Mouse.Hit.Position
		return
	end

	if castingSettings.MagicProjectileActive then
		castingSettings.MouseEndPos = Mouse.Hit.Position

		local character = player.Character
		local humanoid = character:FindFirstChildOfClass("Humanoid")

		local aimTarget = Instance.new("Part")
		aimTarget.Name = "RightArmAimTarget"
		aimTarget.Anchored = true
		aimTarget.CanCollide = false
		aimTarget.CanTouch = false
		aimTarget.CanQuery = false
		aimTarget.Massless = true
		aimTarget.Size = Vector3.new(0.1, 0.1, 0.1)
		aimTarget.Transparency = 1
		aimTarget.Parent = workspace

		-- LookAt with ChainRoot=EndEffector (same part) is the only IK type Roblox supports
		-- for a single-joint chain. It rotates just the shoulder, and uses world-Y as its
		-- up reference — giving a stable, deterministic roll with no flip.
		local rightUpperArm = character:FindFirstChild("RightUpperArm")
		local rightLowerArm = character:FindFirstChild("RightLowerArm")

		-- EndEffectorOffset: rotate LookAt's default -Z axis to match the arm's actual
		-- extension direction (shoulder→elbow), computed from the current rest pose.
		local armExtLocal = rightUpperArm.CFrame:VectorToObjectSpace(
			(rightLowerArm.Position - rightUpperArm.Position).Unit)
		local lookFrom = Vector3.new(0, 0, -1)
		local offsetCross = lookFrom:Cross(armExtLocal)
		local endOffset
		if offsetCross.Magnitude < 0.001 then
			endOffset = (lookFrom:Dot(armExtLocal) > 0) and CFrame.new() or CFrame.Angles(math.pi, 0, 0)
		else
			endOffset = CFrame.fromAxisAngle(offsetCross.Unit, math.acos(math.clamp(lookFrom:Dot(armExtLocal), -1, 1)))
		end

		local ikControl = Instance.new("IKControl")
		ikControl.Name = "RightArmAim"
		ikControl.Type = Enum.IKControlType.LookAt
		ikControl.ChainRoot = rightUpperArm
		ikControl.EndEffector = rightUpperArm  -- same part as ChainRoot: shoulder-only chain
		ikControl.EndEffectorOffset = endOffset
		ikControl.Target = aimTarget
		ikControl.SmoothTime = 0.025
		ikControl.Weight = 1
		ikControl.Parent = humanoid

		castingSettings.ProjectileIKControl = ikControl
		castingSettings.ProjectileAimTarget = aimTarget
		local smoothedAimDir = nil

		-- Wands are gripped (gripData in Items.luau) for a normal held/resting
		-- pose, not for "arm raised and pointed at a target" — the arm-aim IK
		-- above swings the whole RightUpperArm toward the mouse, and since the
		-- wand is a rigid child of that arm (via its own Motor6D, added
		-- server-side by ToolManager.NewWeapon), its resting grip tilt just
		-- comes along for the ride instead of ending up pointed forward. Items
		-- with a MagicWeapon Type can define a separate aimGripData pose in
		-- Items.luau (same PosX/Y/Z + RotX/Y/Z shape as gripData) for exactly
		-- this — applied to the wand's Motor6D.C1 only while this aim IK is
		-- active, restored to normal gripData in projectileManagerDisconnect().
		--
		-- NOTE: weaponSettings.weaponModel is the ReplicatedStorage.Items
		-- TEMPLATE (see ToolHandler.OnClientEvent's "NewWeapon" branch —
		-- `RS.Items:FindFirstChild(data)`), not the live clone welded into the
		-- character — that clone (with its own Motor6D) lives directly under
		-- the character, named the same as the item. Looking up the Motor6D
		-- on the template itself (a previous attempt) silently found nothing
		-- and did nothing.
		local equippedItemName = weaponSettings.weaponModel and weaponSettings.weaponModel.Name
		local equippedItem = equippedItemName and itemIndex.Index[equippedItemName]
		print("[WandAimGrip Debug] equippedItemName:", equippedItemName)
		print("[WandAimGrip Debug] equippedItem found:", equippedItem ~= nil)
		if equippedItem then
			print("[WandAimGrip Debug] equippedItem.Type:", equippedItem.Type, "has aimGripData:", equippedItem.aimGripData ~= nil)
		end
		if equippedItem and equippedItem.Type == "MagicWeapon" and equippedItem.aimGripData then
			local equippedClone = character:FindFirstChild(equippedItemName)
			print("[WandAimGrip Debug] equippedClone found:", equippedClone ~= nil, equippedClone and equippedClone.ClassName)
			-- Some wand models (e.g. Aqua Heartia) carry a second, pre-existing
			-- Motor6D of their own (named "MotorGrip") alongside the fresh one
			-- ToolManager.NewWeapon creates at equip time (Part0=RightHand) —
			-- FindFirstChildOfClass("Motor6D") would be ambiguous between the
			-- two and isn't guaranteed to always pick the right one, since it
			-- depends on child iteration order rather than an actual identity
			-- check. The equip-time one is unnamed by ToolManager (Instance.new
			-- leaves it at Roblox's default Name for the class, "Motor6D"), so
			-- look it up by that exact Name instead of by class.
			local wandMotor = equippedClone and equippedClone:FindFirstChild("Motor6D")
			print("[WandAimGrip Debug] wandMotor found:", wandMotor ~= nil, wandMotor and wandMotor.ClassName)
			if wandMotor then
				print("[WandAimGrip Debug] wandMotor.C1 BEFORE:", wandMotor.C1)
				local aimGrip = equippedItem.aimGripData
				castingSettings.WandAimMotor = wandMotor
				castingSettings.WandAimOriginalC1 = wandMotor.C1
				-- CFrame.Angles composes X/Y/Z rotation in a DIFFERENT
				-- convention than Roblox's own Orientation property
				-- (CFrame.fromOrientation) — tuning the value by typing
				-- numbers into a part's Orientation field in Studio (as was
				-- done to find Aqua Heartia's correct 30,-180,-180) and then
				-- feeding those same numbers into CFrame.Angles produces a
				-- completely different rotation. fromOrientation matches the
				-- Studio property exactly.
				wandMotor.C1 = CFrame.new(aimGrip.PosX, aimGrip.PosY, aimGrip.PosZ)
					* CFrame.fromOrientation(math.rad(aimGrip.RotX), math.rad(aimGrip.RotY), math.rad(aimGrip.RotZ))
				print("[WandAimGrip Debug] wandMotor.C1 AFTER:", wandMotor.C1)
			end
		end

		local previousRotation = character.HumanoidRootPart.CFrame
		local rotationStartTime = nil
		local targetRotation = nil
		local lastSyncTime = 0

		RunService:BindToRenderStep("ProjectileAim", Enum.RenderPriority.Character.Value + 1, function()
			if castingSettings.ProjectileConnection == nil then RunService:UnbindFromRenderStep("ProjectileAim") return end
			local mousePos = Mouse.Hit.Position
			local characterRoot = character.HumanoidRootPart
			-- Calculate direction from character to mouse
			local toMouse = (mousePos - characterRoot.Position)
			local flatToMouse = Vector3.new(toMouse.X, 0, toMouse.Z)
			local lookDirection = characterRoot.CFrame.LookVector
			local flatLookDirection = Vector3.new(lookDirection.X, 0, lookDirection.Z).Unit

			-- Calculate angle between character forward and mouse direction
			local dotProduct = flatLookDirection:Dot(flatToMouse.Unit)
			local angle = math.acos(math.clamp(dotProduct, -1, 1))
			local angleDegrees = math.deg(angle)

			-- Determine if we need to rotate character
			local needsRotation = angleDegrees > 80 --90

			if needsRotation then
				-- Calculate target rotation
				if flatToMouse.Magnitude > 0.1 then --How sensitive the rotation is
					targetRotation = CFrame.new(characterRoot.Position, characterRoot.Position + flatToMouse)

					-- Start rotation timer if not already started
					if not rotationStartTime then
						rotationStartTime = time()
						previousRotation = characterRoot.CFrame
					end

					-- Calculate rotation progress (0 to 1)
					local rotationDuration = 0.3 -- Total rotation time in seconds
					local elapsed = time() - rotationStartTime
					local progress = math.min(elapsed / rotationDuration, 1)

					-- Use exponential ease-out for fast start, smooth end
					local easedProgress = 1 - math.pow(1 - progress, 3)

					-- Apply rotation
					characterRoot.CFrame = previousRotation:Lerp(targetRotation, easedProgress)

					-- Recalculate mouse position relative to new character rotation
					toMouse = (mousePos - characterRoot.Position)
					flatToMouse = Vector3.new(toMouse.X, 0, toMouse.Z)
				end
			else
				-- Reset rotation state when not rotating
				rotationStartTime = nil
				targetRotation = nil
				previousRotation = characterRoot.CFrame
			end

			local upperTorso = character:FindFirstChild("UpperTorso")
			local shoulderPos = upperTorso and (upperTorso.CFrame * CFrame.new(0.75, 0.5, 0)).Position or characterRoot.Position
			local rawAimDir = (mousePos - shoulderPos).Unit
			if not smoothedAimDir then smoothedAimDir = rawAimDir end
			smoothedAimDir = smoothedAimDir:Lerp(rawAimDir, 0.4)
			if smoothedAimDir.Magnitude > 0.001 then smoothedAimDir = smoothedAimDir.Unit end
			aimTarget.Position = shoulderPos + smoothedAimDir * 1000 - Vector3.new(0, 1, 0)

			if tick() - lastSyncTime > 0.25 then
				lastSyncTime = tick()
				-- Bounce this to other clients using your existing Replicator
				ReplicatorClient:FireServer("replicateToClient", {
					ModuleName = "MagicDefaults", 
					FunctionName = "StartAiming", 
					TargetPosition = mousePos,
					Character = character
				}, false, 1, 150)
			end
		end)

		castingSettings.ProjectileConnection = "ProjectileAim"
	else
		castingSettings.MagicProjectileActive = false
	end
end

function projectileManagerDisconnect()
	if castingSettings.ProjectileConnection then
		castingSettings.ProjectileConnection = nil
		RunService:UnbindFromRenderStep("ProjectileAim")

		if castingSettings.ProjectileIKControl then
			castingSettings.ProjectileIKControl:Destroy()
			castingSettings.ProjectileIKControl = nil
		end
		if castingSettings.ProjectileAimTarget then
			castingSettings.ProjectileAimTarget:Destroy()
			castingSettings.ProjectileAimTarget = nil
		end

		if castingSettings.WandAimMotor then
			if castingSettings.WandAimMotor.Parent then
				castingSettings.WandAimMotor.C1 = castingSettings.WandAimOriginalC1
			end
			castingSettings.WandAimMotor = nil
			castingSettings.WandAimOriginalC1 = nil
		end

		local character = player.Character
		ReplicatorClient:FireServer("replicateToAllClients", {
			ModuleName = "MagicDefaults",
			FunctionName = "StopAiming",
			Character = character
		}, false, 1, 300)
	end
end

function DecisiveShot()
	-- Only allow aiming if not already doing something else
	if CD.debounce or CD.m1.Value or States.block or CD.skillActive.Value or not States.equipped then return end

	if not CD.decisiveShot then
		-- Start aiming
		CD.decisiveShot = true
		States.isAiming = true

		-- Set to archery camera
		--workspace.CurrentCamera.CameraType = Enum.CameraType.Scriptable
		workspace.CurrentCamera.CFrame = ArcheryCameraPart.CFrame
		workspace.CurrentCamera.CameraSubject = ArcheryCameraPart
		player.CameraMaxZoomDistance = 10
		player.CameraMinZoomDistance = 10

		-- Play draw animation
		--archeryAnimations[3]:Play()

		-- Wait for either mouse1 click or mouse2 release
		local connection
		connection = UIS.InputBegan:Connect(function(input, GPE)
			if GPE then return end

			if input.UserInputType == Enum.UserInputType.MouseButton1 and States.isAiming then
				States.canShoot = true
				connection:Disconnect()
			end
		end)

		-- Check every frame if we should stop aiming
		while States.isAiming and CD.decisiveShot do
			if States.canShoot then
				-- Fire the shot
				ArcheryCombat:FireServer({mouseCFrame = player:GetMouse().Hit})
				break
			end
			task.wait()
		end

		-- Clean up
		connection:Disconnect()
		--archeryAnimations[3]:Stop()

		-- Restore camera (this "shot fired" exit previously left CameraSubject/
		-- zoom locked onto ArcheryCameraPart/10/10 permanently — only the
		-- "cancel aiming" branch below actually restored them, so firing a
		-- shot rather than cancelling leaked the archery camera state)
		workspace.CurrentCamera.CameraSubject = character.Humanoid
		player.CameraMaxZoomDistance = 30
		player.CameraMinZoomDistance = .5

		CD.decisiveShot = false
		States.isAiming = false
		States.canShoot = false
	else
		-- Cancel aiming
		CD.decisiveShot = false
		States.isAiming = false
		States.canShoot = false

		-- Restore camera
		--workspace.CurrentCamera.CameraType = originalCameraType
		workspace.CurrentCamera.CameraSubject = character.Humanoid
		player.CameraMaxZoomDistance = 30
		player.CameraMinZoomDistance = .5
	end
end

function report(techniqueId, message)
	-- Arm-IK teardown safety net: projectileManager()'s aim tracking (armed by
	-- handleSkill's Projectile branch, e.g. Fireball) previously only got torn
	-- down inside the "Success" branch below. Any other outcome here — "No
	-- Target", "More Mana Needed", a dropped/errored InvokeServer round trip —
	-- left the arm visibly stuck aiming until the player pressed the input
	-- again. Keyed on the technique's FireType (a static Index lookup), NOT
	-- castingSettings.MagicProjectileActive — handleSkill's firing branch
	-- already zeroes that flag out for its own bookkeeping BEFORE the async
	-- cast (and this report() call) even happens, so checking it here would
	-- always read false and skip teardown on every cast, not just failures.
	local reportTechniqueFrameSlot = techniqueId and TechniquesUIFrame:FindFirstChild("TechniqueSlot"..techniqueId)
	local reportTechniqueName = reportTechniqueFrameSlot and reportTechniqueFrameSlot.AbilityName.Text
	if reportTechniqueName and weaponSettings.toolType == "Magic" and MagicSpellIndex.Magic[reportTechniqueName] and MagicSpellIndex.Magic[reportTechniqueName].FireType == "Projectile" then
		castingSettings.MagicProjectileActive = false
		projectileManagerDisconnect()
	end

	if message == "Success" then
		--GUI Where techniques get put on cool down
		local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..techniqueId]
		local coolDownFrame = techniqueFrameSlot:FindFirstChild("CoolDownFrame")
		local techniqueName = techniqueFrameSlot.AbilityName.Text
		local techniqueCD

		weaponSettings.lastAbilityID = nil
		CD.skillQueue = false

		-- Infinite Cooldowns (PS+ host setting) is handled HERE, at the point the
		-- cooldown starts, rather than at the several `if technique.CoolDown then
		-- return end` gates: never setting the flag satisfies every one of those
		-- gates automatically, and skipping the tween below means no cooldown
		-- sweep appears over the ability icon either. Bypassing at the gates
		-- instead would leave the flag set and the UI ticking, which reads as a
		-- bug even though the ability would fire.
		local infiniteCooldowns = infiniteCooldownsActive()

		if weaponSettings.toolType == "Magic" then
			techniqueCD = MagicSpellIndex.Magic[techniqueName].CoolDownTime
			if not infiniteCooldowns then
				MagicSpellIndex.Magic[techniqueName].CoolDown = true
			end

			ReplicatorClient:FireServer("replicateToClient", {ModuleName = "MagicDefaults", FunctionName = "Cast", WeaponModelName = weaponSettings.weaponModel.Name}, false, 1, 300)
		else
			techniqueCD = abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName].CoolDownTime
			if not infiniteCooldowns then
				abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName].CoolDown = true
			end
		end

		-- Nothing to render: the ability is already usable again.
		if infiniteCooldowns then
			coolDownFrame.Visible = false
			return
		end

		coolDownFrame.Size = UDim2.new(1, 0, 1, 0)
		coolDownFrame.Position = UDim2.new(0, 0, 0, 0)
		coolDownFrame.BackgroundTransparency = 0.4 -- Must be 0 for Gradient to work
		coolDownFrame.ZIndex = 10
		coolDownFrame.Visible = true

		-- 2. Setup the Gradient Mask
		local cdGradient = coolDownFrame:FindFirstChildOfClass("UIGradient")
		if not cdGradient then
			cdGradient = Instance.new("UIGradient")
			cdGradient.Rotation = 90 -- Vertical Top-to-Bottom

			-- Top half is INVISIBLE (1), Bottom half is DARK (0.4)
			cdGradient.Transparency = NumberSequence.new({
				NumberSequenceKeypoint.new(0, 1),
				NumberSequenceKeypoint.new(0.499, 1),
				NumberSequenceKeypoint.new(0.5, 0.4),
				NumberSequenceKeypoint.new(1, 0.4)
			})
			cdGradient.Parent = coolDownFrame
		end

		-- 3. Start: Pull the Dark bottom half UP to cover the whole circle
		cdGradient.Offset = Vector2.new(0, -0.5)

		local tweenInfo = TweenInfo.new(
			techniqueCD, 
			Enum.EasingStyle.Linear,
			Enum.EasingDirection.Out,
			0, 
			false 
		)

		-- 4. Tween: Push the Dark area DOWN and off the bottom edge
		local tween = TS:Create(cdGradient, tweenInfo, {
			Offset = Vector2.new(0, 0.5) 
		})

		table.insert(activeTweens, tween)

		tween:Play()

		-- Hide when complete
		tween.Completed:Connect(function()
			coolDownFrame.Visible = false

			-- Remove from active tweens table
			local index = table.find(activeTweens, tween)
			if index then
				table.remove(activeTweens, index)
			end

			--abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName].CoolDown = false
			if weaponSettings.toolType == "Magic" and MagicSpellIndex.Magic[techniqueName] and MagicSpellIndex.Magic[techniqueName].CoolDown then
				MagicSpellIndex.Magic[techniqueName].CoolDown = false
			else
				if abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName] then
					abilityIndex[weaponSettings.toolType][weaponSettings.toolType][techniqueName].CoolDown = false
				end

			end

			local slotShimmer = ShimeModule.new(techniqueFrameSlot, 0.4)
			slotShimmer:Play()
			task.delay(0.4, function()
				if slotShimmer:GetFrame() then
					slotShimmer:GetFrame():Destroy()
				end
			end)
		end)

		print("Techniques after Report: ", abilityIndex.Melee.Melee)

	elseif message == "More Stamina Needed" then
		--Pulse the stamina bar
	elseif message == "More Mana Needed" then
		--Pulse the mana bar
	elseif message == "Technique not binded to the slot" then
		--Put error message on screen
	elseif message == "No Target" then
		print("NO TARAGET FOUND IN REPORT")
		CD.skillQueue = false
		WarningFrame.Visible = true
		WarningFrame.TextLabel.Text = "No Target Found"
		task.wait(2)
		WarningFrame.Visible = false
	end
end

local function createQTEFrame(techniqueId, timeLimit)
	local techniqueFrameSlot = TechniquesUIFrame["TechniqueSlot"..techniqueId]
	if not techniqueFrameSlot then return nil end

	-- Clone the cooldown frame as a base
	local coolDownFrame = techniqueFrameSlot:FindFirstChild("CoolDownFrame")
	if not coolDownFrame then return nil end

	-- Create a new QTE overlay frame (blue version)
	local qteFrame : Frame = coolDownFrame:Clone()
	qteFrame.Name = "QTEFrame"
	qteFrame.BackgroundColor3 = Color3.fromRGB(0, 120, 255) -- Blue color
	qteFrame.BackgroundTransparency = 0.3
	qteFrame.BorderSizePixel = 0
	qteFrame.ZIndex = coolDownFrame.ZIndex + 1 -- Make sure it appears on top
	qteFrame.Visible = true

	-- Reset position and size
	qteFrame.Size = UDim2.new(1, 0, 1, 0)
	qteFrame.Position = UDim2.new(0, 0, 0, 0)

	local corner = Instance.new("UICorner")
	corner.CornerRadius = techniqueFrameSlot:FindFirstChildOfClass("UICorner").CornerRadius
	corner.Parent = qteFrame

	-- Setup the Gradient Mask (Exactly like report)
	local cdGradient = Instance.new("UIGradient")
	cdGradient.Rotation = 90
	cdGradient.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 1),      -- Top invisible
		NumberSequenceKeypoint.new(0.499, 1),  -- Edge
		NumberSequenceKeypoint.new(0.5, 0.3),  -- Bottom Blue (0.3 opacity)
		NumberSequenceKeypoint.new(1, 0.3)
	})
	cdGradient.Offset = Vector2.new(0, -0.5) -- Start fully filled
	cdGradient.Parent = qteFrame

	qteFrame.Parent = techniqueFrameSlot

	return qteFrame, cdGradient
end

local function abilityConfirmation(timeLimit)
	local startTime = tick()
	local endTime = startTime + timeLimit

	-- 1. Create the UI and get BOTH the frame and the gradient
	local qteFrame, cdGradient = createQTEFrame(weaponSettings.lastAbilityID, timeLimit)

	if cdGradient then
		-- 2. Tween the Gradient Offset (Drains top to bottom)
		TS:Create(cdGradient, TweenInfo.new(timeLimit, Enum.EasingStyle.Linear), {
			Offset = Vector2.new(0, 0.5)
		}):Play()
	end

	-- 3. [NEW] Open the QTE State for handleSkill to intercept
	QTEState.Active = true
	QTEState.TargetID = weaponSettings.lastAbilityID
	QTEState.PressedID = nil
	QTEState.Resolved = false

	-- 4. [UPDATED] Wait for handleSkill to resolve it or for time to run out
	while tick() < endTime and not QTEState.Resolved do
		task.wait()
	end

	-- 5. [NEW] Close the QTE State
	QTEState.Active = false

	local isCorrect = false
	local keyPressed = QTEState.Resolved

	if keyPressed then
		-- Check if the slot they pressed matches the slot that required confirmation
		isCorrect = (QTEState.PressedID == QTEState.TargetID)
	end

	-- 6. Cleanup and Flash Effect
	if qteFrame then
		if keyPressed then
			-- Flash Green (Success) or Red (Fail)
			qteFrame.BackgroundTransparency = 0
			qteFrame.BackgroundColor3 = isCorrect and Color3.fromRGB(70, 255, 156) or Color3.fromRGB(255, 123, 123)
			if cdGradient then cdGradient:Destroy() end -- Remove mask to show full solid color

			TS:Create(qteFrame, TweenInfo.new(0.4), {BackgroundTransparency = 1}):Play()
			task.delay(0.4, function() qteFrame:Destroy() end)
		else
			qteFrame:Destroy()
		end
	end

	return isCorrect
end

CombatServer.OnClientInvoke = function(action, data)

	if action == "Update Position" then
		return Mouse.Hit.Position
	elseif action == "Ability Confirmation" then
		return abilityConfirmation(data)
		--local confirm = nil

		--if confirm then
		--	return true
		--else
		--	return false
		--end
	elseif type(action) == "string" and string.match(action, " Charge$") then
		-- Generic charge-hold response, reusable by ANY server-side ability
		-- that follows Stone Bullet.luau's pattern (InvokeClient with an
		-- action name ending in " Charge", a max-hold-time number as data) —
		-- not hardcoded to Stone Bullet specifically, so a future spell
		-- module can reuse this without touching client code. ChargeState is
		-- set by MagicCritical() at key-down, before this ever gets called
		-- (Activate fires its InvokeClient only after the client's own
		-- "Magic Critical" request already started it server-side).
		local maxChargeTime = typeof(data) == "number" and data or 0
		local startTime = ChargeState.Active and ChargeState.StartTime or tick()

		while ChargeState.Active and not ChargeState.Released and tick() - startTime < maxChargeTime do
			task.wait()
		end

		local heldTime = tick() - startTime
		ChargeState.Active = false
		ChargeState.Released = false

		-- Capture the aim direction at release (mouse position relative to the
		-- character root, matching Stone Bullet.luau's own direction.Unit
		-- read) — this is Fireball-style mouse-follow aiming for charged Magic
		-- Criticals: MagicCritical() started projectileManager() at hold-start.
		-- Deliberately NOT torn down here: a quick tap resolves this branch
		-- almost instantly (heldTime ~0), well before the server actually
		-- fires the shot (MIN_CAST_TIME wait + the trip back to Activate's
		-- launch dispatch), so disconnecting the arm IK here made the arm snap
		-- back to normal before the bullet visually left the wand. The arm
		-- now keeps tracking until EarthModule.StoneBulletCritical's status 2
		-- (Launch) branch fires client-side, which is the true "shot left the
		-- wand" moment.
		-- Mouse-ray aim, NOT (Mouse.Hit.Position - root.Position).Unit — at
		-- close range that root-to-mouse-hit baseline gets tiny, so a small
		-- mouse-hit offset swings the resulting angle wildly and the shot
		-- flies way off from where it looked like it was aimed.
		--
		-- Mouse.UnitRay.Direction (camera position, through the mouse
		-- cursor's actual screen position, regardless of what it hit or how
		-- far away that was) is the fix — NOT camera.CFrame.LookVector, which
		-- was tried first and made aiming break entirely: LookVector is just
		-- the camera's own facing, ignoring wherever the cursor is aimed
		-- on-screen, so vertical aim (up at the sky, down at the ground) and
		-- aiming away from dead-center never had any effect at all.
		local aimDirection = nil
		if castingSettings.MagicProjectileActive then
			aimDirection = Mouse.UnitRay.Direction
		end

		return { heldTime = heldTime, direction = aimDirection }
	end

end

local function ResetCooldowns()

	--print("Active tweens before clearing:", activeTweens)
	for i = #activeTweens, 1, -1 do
		local tween = activeTweens[i]
		if tween then
			tween:Cancel()  -- Changed from :Stop() to :Cancel()
		end
		table.remove(activeTweens, i)
	end

	-- 2. Clear UI and Stop Tweens (CRITICAL)
	for i, tween in ipairs(activeTweens) do
		tween:Stop()

		tween:Destroy()
	end


	for _, slot in pairs(TechniquesUIFrame:GetChildren()) do
		if slot:IsA("Frame") and string.find(slot.Name, "TechniqueSlot") then
			local coolDownFrame = slot:FindFirstChild("CoolDownFrame")
			if coolDownFrame then
				-- Stop any active tweens on this frame
				--TS:Create(coolDownFrame, TweenInfo.new(0), {}):Cancel()

				-- Reset frame state
				coolDownFrame.Visible = false
				coolDownFrame.Size = UDim2.new(1, 0, 0, 0)
				coolDownFrame.Position = UDim2.new(0, 0, 1, 0)
			end

			local qte = slot:FindFirstChild("QTEFrame")
			if qte then qte:Destroy() end
		end
	end

	-- 1. Reset Data Tables
	for _, spellData in pairs(abilityIndex.Magic.Magic) do
		spellData.CoolDown = false
	end

	for _, skillData in pairs(abilityIndex.Melee.Melee) do
		skillData.CoolDown = false
	end

	for _, skillData in pairs(abilityIndex.Archery.Archery) do
		skillData.CoolDown = false
	end

	-- 2. Clear UI and Stop Tweens

	-- 3. Reset Logic Debounces
	CD.skill = false
	CD.skillQueue = false
	CD.debounce = false
	CD.debounceFlag = false
	weaponSettings.lastAbilityID = nil

	-- Reset casting states
	castingSettings.MagicCircleActive = false
	castingSettings.MagicProjectileActive = false
	weaponSettings.placementActive = false

	if castingSettings.MagicCircleModel then
		castingSettings.MagicCircleModel.Parent = nil
	end

	if castingSettings.MagicLineModel then
		castingSettings.MagicLineModel.Parent = nil
	end

	if castingSettings.MagicCircleConnection then
		castingSettings.MagicCircleConnection:Disconnect()
		castingSettings.MagicCircleConnection = nil
	end

	projectileManagerDisconnect()

end

-- Failsafe camera reset: SwordGodModule.smoothCameraTransition (Sword God.luau)
-- and DecisiveShot (above, in this file) both hijack workspace.CurrentCamera
-- (CameraType = Scriptable, CameraSubject = a technique-specific part) and
-- restore it only on their own "happy path" completion callback. If the
-- character dies mid-tween/mid-aim, that callback either never fires or
-- fires against the about-to-be-destroyed old character, leaving the camera
-- stuck Scriptable/off-subject, and (DecisiveShot specifically) leaves the
-- player-level CameraMaxZoomDistance/CameraMinZoomDistance locked at 10/10
-- forever, since nothing else ever writes those two properties. Force a
-- known-good camera state on every respawn as a backstop, independent of
-- whichever ability left it dirty.
local function resetCameraToDefault()
	local currentCharacter = player.Character
	local currentHumanoid = currentCharacter and currentCharacter:FindFirstChild("Humanoid")

	workspace.CurrentCamera.CameraType = Enum.CameraType.Custom
	if currentHumanoid then
		workspace.CurrentCamera.CameraSubject = currentHumanoid
	end
	player.CameraMaxZoomDistance = 30
	player.CameraMinZoomDistance = .5
end

CharacterHandlerEvent.OnClientEvent:Connect(function(data)
	if data == "New Character" then
		--Reset CoolDowns
		ResetCooldowns()
		Unequip()
		resetCameraToDefault()
	elseif data == "Activate Mode" then
		print("ACTIVATED MODE!!!!!!!!!!!!!!!")
		ResetCooldowns()
		--Unequip()
		--Equip()
	elseif data == "Respawn" then
		resetCameraToDefault()
	end
end)

-- ==========================================
-- BIND INPUTS (PC & CONSOLE)
-- ==========================================
-- actionName, createMobileButton, PC Input, Console Input

CAS:BindAction("EquipWeapon", handleEquip, false, Enum.KeyCode.E, Enum.KeyCode.ButtonY)
CAS:BindAction("BasicAttack", handleM1, false, Enum.UserInputType.MouseButton1, Enum.KeyCode.ButtonX)
CAS:BindAction("MeleeCritical", handleCritical, false, Enum.KeyCode.R, Enum.KeyCode.ButtonR2)
CAS:BindAction("FeintAttack", handleFeint, false, Enum.UserInputType.MouseButton2, Enum.KeyCode.ButtonB)
CAS:BindAction("BlockAttack", handleBlock, false, PlayerSettings.InputSettings.Block, Enum.KeyCode.ButtonL2)
CAS:BindAction("Awaken", handleAwakening, false, Enum.KeyCode.G, Enum.KeyCode.DPadRight)

-- Bind Skills 1-4 to PC numbers and Console D-Pad (or Bumpers)
CAS:BindAction("Skill_1", handleSkill, false, Enum.KeyCode.One, Enum.KeyCode.DPadUp)
CAS:BindAction("Skill_2", handleSkill, false, Enum.KeyCode.Two, Enum.KeyCode.DPadLeft)
CAS:BindAction("Skill_3", handleSkill, false, Enum.KeyCode.Three, Enum.KeyCode.DPadRight)
CAS:BindAction("Skill_4", handleSkill, false, Enum.KeyCode.Four, Enum.KeyCode.DPadDown)
CAS:BindAction("Skill_5", handleSkill, false, Enum.KeyCode.Five, Enum.KeyCode.DPadDown)

-- ==========================================
-- BIND MOBILE UI (CUSTOM BUTTONS)
-- ==========================================
local isMobile = UIS.TouchEnabled and not UIS.MouseEnabled

if isMobile then
	local MobileUI = player.PlayerGui:WaitForChild("MobileControlsUI")
	MobileUI.Enabled = true

	-- Make your Custom UI visible
	--MobileUI.BlockBtn.Visible = true
	--MobileUI.FeintBtn.Visible = true
	--MobileUI.EquipBtn.Visible = true

	-- 1. Tap Screen to M1
	MobileUI.TouchArea1.InputBegan:Connect(function(input, GPE)
		if GPE then return end
		if input.UserInputType == Enum.UserInputType.Touch then
			handleM1("BasicAttack", Enum.UserInputState.Begin, 	input)
		end
	end)

	MobileUI.TouchArea2.InputBegan:Connect(function(input, GPE)
		if GPE then return end
		if input.UserInputType == Enum.UserInputType.Touch then
			handleM1("BasicAttack", Enum.UserInputState.Begin, 	input)
		end
	end)

	local fakeMobileInput = {UserInputType = Enum.UserInputType.Touch}

	-- 2. Connect Custom Mobile Buttons directly to the Handlers
	MobileUI.EquipFrame.FrameBtn.MouseButton1Down:Connect(function()
		handleEquip("EquipWeapon", Enum.UserInputState.Begin, fakeMobileInput)
	end)

	MobileUI.FeintFrame.FrameBtn.MouseButton1Down:Connect(function()
		handleFeint("FeintAttack", Enum.UserInputState.Begin, fakeMobileInput)
	end)

	-- InputBegan/InputEnded (not MouseButton1Down alone) so Magic Critical's
	-- charge-hold can be released on mobile the same way BlockFrame already
	-- handles Block's hold state — MeleeCritical ignores the End event.
	MobileUI.CriticalFrame.FrameBtn.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch then
			handleCritical("Critical", Enum.UserInputState.Begin, input)
		end
	end)
	MobileUI.CriticalFrame.FrameBtn.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch then
			handleCritical("Critical", Enum.UserInputState.End, input)
		end
	end)

	-- Block needs Down/Up for hold states
	MobileUI.BlockFrame.FrameBtn.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch then
			handleBlock("BlockAttack", Enum.UserInputState.Begin, input)
		end
	end)
	MobileUI.BlockFrame.FrameBtn.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch then
			handleBlock("BlockAttack", Enum.UserInputState.End, input)
		end
	end)

	-- 3. Connect Skill Slots
end

for i = 1, 5 do
	local slot = TechniquesUIFrame:FindFirstChild("TechniqueSlot"..i)
	if slot and slot:FindFirstChild("TechniqueSlotBtn") then
		slot.TechniqueSlotBtn.MouseButton1Down:Connect(function()
			handleSkill("Skill_"..i, Enum.UserInputState.Begin, {UserInputType = Enum.UserInputType.Touch})
		end)
	end
end

AbilitiesUI.ModeBackground:FindFirstChild("ModeBarBtn").MouseButton1Down:Connect(function()
	handleAwakening("Awaken", Enum.UserInputState.Begin, nil)
end)

-- ==========================================
-- RESPAWN LOADOUT RECOVERY
-- ==========================================
-- On join, the weapon is only granted after the client fires FinishedLoading, so
-- the "NewWeapon" push always finds this script listening. On RESPAWN the server
-- pipeline (Ragdoll.Respawn -> CharacterManager "Character" branch) fires
-- "NewWeapon"/"ForceEquip" on its own clock — if they arrive before this fresh
-- clone connected ToolHandler.OnClientEvent above, they're dropped and
-- weaponSettings.stats stays nil, making every attack guard return forever
-- ("unable to attack after character reset"). Pull instead of trusting the push:
-- keep asking until the loadout actually lands. The server only answers once a
-- weapon exists for this character, and the "NewWeapon" handler is idempotent,
-- so overlapping with the pipeline's own push is harmless.
task.spawn(function()
	local deadline = os.clock() + 15
	while not weaponSettings.stats and os.clock() < deadline and character.Parent do
		CharacterHandlerEvent:FireServer("RequestLoadout")
		task.wait(0.5)
	end
end)