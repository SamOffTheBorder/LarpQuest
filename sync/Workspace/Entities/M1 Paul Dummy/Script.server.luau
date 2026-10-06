-- Server-side script for dummy NPC that uses player systems
-- Place this in the dummy's character model or ServerScriptService

local RS = game:GetService("ReplicatedStorage")

local dummy = script.Parent -- The dummy character
local humanoid = dummy:WaitForChild("Humanoid")
local rootPart = dummy:WaitForChild("HumanoidRootPart")
local AliveData = dummy:WaitForChild("AliveData")
local Animator = dummy.Humanoid.Animator


local animationFolders = {
	Melee = RS:WaitForChild("Animations").Melee,
	Magic = RS:WaitForChild("Animations").Magic,
	Archery = RS:WaitForChild("Animations").Archery
}

local Events = RS:WaitForChild("Events")
local CombatServer = Events.CombatServer
local Combat = Events.CombatDummyServer
local CharacterHandlerEventsBindable = RS.Events.CharacterHandlerBindable

local itemIndex = require(RS.Modules.Index.Items)

-- Weapon settings (same structure as player)
local weaponSettings = {
	weaponModel = nil,
	toolType = nil,
	stats = nil,
	combo = 1,
	lastHit = 0,
	lastAbilityID = 0,
	soundIndex = 0,
	placementActive = nil,
}

local overlapParams = OverlapParams.new()
overlapParams.FilterType = Enum.RaycastFilterType.Exclude
overlapParams.FilterDescendantsInstances = {dummy}
overlapParams.CollisionGroup = "Entity"  -- Only detect parts in this group
overlapParams.RespectCanCollide = false  -- optional, recommended false


local hbPart = Instance.new("Part")
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.Massless = true
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)

local castingSettings = {
	HB = hbPart,
	Visualize = true,
	Duration = .5,
	Active = false,
	Live = false,
	MagicCircleActive = false,
	MagicCircleConnection = nil,
	MagicProjectileActive = false,
	MouseEndPos = nil,
}

-- States (using the dummy's AliveData values)
local States = {
	equipped = false,
	equip = AliveData.Equip,
	faint = false,
	block = false,
}

-- Cooldowns (same as player, referencing AliveData)
local CD = {
	equip = false,
	block = AliveData.Block,
	m1 = AliveData.M1,
	swing = false,
	stun = AliveData.Stun,
	parried = AliveData.Parried,
	dazed = AliveData.Dazed,
	debounce = false,
	debounceTimeSet = 0,
	debounceFlag = false,
	faint = false,
	faintWindow = false,
	skillActive = AliveData.SkillActive,
	cutscene = AliveData.Cutscene,
	skill = false,
}

-- AI Combat Settings
local aiSettings = {
	m1Count = 0,
	maxM1s = 5,
	weaponName = "Nobels Short Sword", -- CHANGE THIS to your weapon name
}

-- Debounce function (same as player)
local function debounce(timeSet)
	CD.debounceTimeSet = timeSet
	if not CD.debounceFlag then
		CD.debounceFlag = true
		CD.debounce = true

		repeat
			CD.debounceTimeSet -= .05
			task.wait(.05)
		until CD.debounceTimeSet <= 0 or CD.faint

		CD.debounce = false
		CD.debounceFlag = false
	end
end

-- Validation (same as player)
local function validating()
	return States.equipped and not CD.equip and not CD.parried.Value and not CD.stun.Value and not CD.dazed.Value
end

local weaponAnimations = {}

-- Setup weapon
local function equipWeapon()
	local weaponModel = RS.Items:FindFirstChild(aiSettings.weaponName)
	if not weaponModel then 
		warn("Dummy weapon not found:", aiSettings.weaponName)
		return false 
	end

	-- Clone weapon to dummy
	--weaponSettings.weaponModel = weaponModel:Clone()
	--weaponSettings.weaponModel.Parent = dummy
	
	-- Loads animations. Keyed the same way NPCController.server.luau does it
	-- (~line 232): numeric names become numeric keys so the M1 combo lookups
	-- below (weaponAnimations[combo]) keep working, while a named track like
	-- "Critical" keeps its string key for weaponAnimations["Critical"].
	--
	-- ROOT CAUSE of the old "6 is not a valid member of ...Short Sword" error:
	-- this iterated GetChildren() with pairs (yielding numeric indices 1..6) but
	-- then looked the child up BY NAME via folder[index]. Indices 1-5 only
	-- resolved by luck, because those animations happen to be named "1"-"5";
	-- index 6 is the "Critical" track, and there is no child named "6", so it
	-- threw every time a weapon was equipped. The child `v` from the loop was
	-- fetched and then thrown away — using it directly is the whole fix.
	for _, animObj in ipairs(animationFolders[weaponModel.ToolType.Value][weaponModel.Stats.WeaponType.Value]:GetChildren()) do
		weaponAnimations[tonumber(animObj.Name) or animObj.Name] = Animator:LoadAnimation(animObj)
	end
	
	castingSettings.HB.Size = itemIndex.Index[weaponModel.Name].HBCasting.Size
	weaponSettings.toolType = weaponModel.ToolType.Value
	weaponSettings.stats = weaponModel.Stats
	
	States.equipped = true
	States.equip.Value = true
	
	CharacterHandlerEventsBindable:Fire(dummy, "Dummy", "RedMonster")
	
	castingSettings.HB.Parent = workspace.FX
	-- Position hitbox at weapon with proper orientation
	castingSettings.HB.CFrame = dummy.HumanoidRootPart.CFrame * CFrame.new(0, 0, -castingSettings.HB.Size.Z/2)

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = castingSettings.HB
	weld.Part1 = dummy.HumanoidRootPart
	weld.Name = "HBWeld"
	weld.Parent = dummy.HumanoidRootPart

	print("Dummy equipped weapon:", aiSettings.weaponName)
	return true
end

-- Melee M1 function (same logic as player)
local function MeleeM1()
	if CD.cutscene.Value or CD.m1.Value or States.block or CD.dazed.Value or CD.swing or CD.skillActive.Value or CD.block.Value or CD.stun.Value or not weaponSettings.stats or CD.parried.Value or CD.debounce or not validating() then 
		return false
	end

	-- Reset combo if too much time has passed
	if tick() - weaponSettings.lastHit > weaponSettings.stats.SwingSpeed.Value * 3 then
		weaponSettings.combo = 1
		if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
			weaponSettings.weaponModel.WeaponTrail.Enabled = false
		end
	end

	-- Enable weapon trail
	if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
		weaponSettings.weaponModel.WeaponTrail.Enabled = true
	end

	weaponSettings.lastHit = tick()
	CD.faintWindow = true
	CD.swing = true
	CD.m1.Value = true

	task.spawn(function()
		debounce(weaponSettings.stats.SwingSpeed.Value * .75)
	end)
	
	if weaponAnimations[weaponSettings.combo] then
		weaponAnimations[weaponSettings.combo]:Play()
		if weaponSettings.combo ~= 1 and weaponAnimations[weaponSettings.combo - 1] then
			weaponAnimations[weaponSettings.combo - 1]:Stop()
		end
	end

	-- Wait for most of the swing
	task.wait(weaponSettings.stats.SwingSpeed.Value * .75)

	-- Check if interrupted
	if States.faint or States.block or CD.stun.Value then
		States.faint = false
		weaponSettings.combo = 1
		if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
			weaponSettings.weaponModel.WeaponTrail.Enabled = false
		end
		CD.m1.Value = false
		CD.swing = false
		CD.faintWindow = false
		return false
	end

	CD.faintWindow = false
	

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

	-- Hit detection would happen here via your combat system
	--local hitTargets = {} -- Your combat system should handle this
	Combat:Fire(dummy, "Melee M1", hitTargets, weaponSettings.combo)

	-- Handle combo progression
	if weaponSettings.combo == weaponSettings.stats.Swings.Value then
		weaponSettings.combo = 1
		task.wait(weaponSettings.stats.SwingSpeed.Value * 2)
	else
		weaponSettings.combo += 1
		task.wait(weaponSettings.stats.SwingSpeed.Value * .2)
	end

	CD.m1.Value = false
	CD.swing = false
	if weaponSettings.weaponModel and weaponSettings.weaponModel:FindFirstChild("WeaponTrail") then
		weaponSettings.weaponModel.WeaponTrail.Enabled = false
	end

	return true
end

-- Block function
local function startBlock()
	if not validating() or States.block then return end

	States.block = true
	Combat:Fire("Block", true)
end

local function stopBlock()
	if not States.block then return end

	Combat:Fire("Block", false)
	debounce(.3)
	States.block = false
end

-- No hit tracking needed - dummy just attempts M1s

-- Main AI loop
local function aiLoop()
	-- Wait a moment for everything to initialize
	task.wait(1)

	-- Equip weapon
	if not equipWeapon() then
		warn("Dummy failed to equip weapon")
		return
	end

	print("Dummy AI started")

	while humanoid.Health > 0 and not AliveData.Dying.Value do
		if not States.equip.Value then equipWeapon() end
		-- Attempt 5 M1s
		for i = 1, aiSettings.maxM1s do
			if validating() and not States.block then
				local success = MeleeM1()

			end

			-- Small wait between attempts
			task.wait(0.1)
		end


		-- Wait 3 seconds
		task.wait(3)

		-- Block for 2 seconds
		startBlock()
		task.wait(2)
		stopBlock()

	end

	print("Dummy AI stopped")
end

-- Optional: Make dummy face nearest player
local function faceNearestPlayer()
	while humanoid.Health > 0 do
		local nearestPlayer = nil
		local shortestDistance = math.huge

		for _, player in pairs(game.Players:GetPlayers()) do
			if player.Character and player.Character:FindFirstChild("HumanoidRootPart") then
				local distance = (player.Character.HumanoidRootPart.Position - rootPart.Position).Magnitude
				if distance < shortestDistance and distance < 50 then
					shortestDistance = distance
					nearestPlayer = player.Character
				end
			end
		end

		if nearestPlayer and not States.block and not AliveData.Cutscene.Value then
			local lookAtPos = nearestPlayer.HumanoidRootPart.Position
			rootPart.CFrame = CFrame.new(rootPart.Position, Vector3.new(lookAtPos.X, rootPart.Position.Y, lookAtPos.Z))
		end

		task.wait(0.1)
	end
end

-- Start AI
task.spawn(aiLoop)
task.spawn(faceNearestPlayer)