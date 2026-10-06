local Players = game:GetService("Players")
local PhysicsService = game:GetService("PhysicsService")
local SSS = game:GetService("ServerScriptService")
local TS = game:GetService("TweenService")

local hbTypes = require(SSS.Combat.hbTypes)

local regRegen = {
	Health = .005, --If max 100 then its 1 HP a second, Reg rate is .01
	Stamina = .002, --If max 100 then its 4 Stamina a second, Reg rate is .04
	Mana = .0075, --If max 100 then its 1.5 Mana a second, Reg rate is .015
	BlockVolume = .05
}

local combatRegen = {
	Health = .005, --Reg rate is .005
	Stamina = .02, --Reg rate is .02
	Mana = .0075, --Reg rate is .0075
	BlockVolume = .05
}

local Defaults = {}

Defaults.activeDefaults = {
	StatRegeneration = {},--Players who are currently Regening
	ActiveCombat = {}
}

local function isPlayerInTable(char, tbl)
	for _, p in pairs(tbl) do
		if p == char then
			return true
		end
	end
	return false
end

local function removePlayerFromTable(char, tbl)
	for i, p in pairs(tbl) do
		if p == char then
			table.remove(tbl, i)
			break
		end
	end
end

local function HealthRegen(character)
	local humanoid = character.Humanoid

	humanoid.HealthChanged:Connect(function()
		task.wait() -- Yield to avoid rapid firing of the event

		-- Skip if the player is already regenerating
		if isPlayerInTable(character, Defaults.activeDefaults.StatRegeneration) then
			return
		end

		-- Add the player to the regeneration table
		table.insert(Defaults.activeDefaults.StatRegeneration, character)

		-- Regeneration loop
		while humanoid.Health < humanoid.MaxHealth and isPlayerInTable(character, Defaults.activeDefaults.StatRegeneration) do
			task.wait(1) -- Wait 1 second between regeneration ticks
			if not character:FindFirstChild("AliveData") then return end
			if humanoid.Health/humanoid.MaxHealth < .15 then
				character.AliveData:FindFirstChild("HealthCheck").Value = true
				character.LeftLowerArm.ketchup2.Transparency = 0
				character.LeftUpperLeg.ketchup2.Transparency = 0
				character.RightLowerArm.ketchup2.Transparency = 0
				character.UpperTorso.ketchup2.Transparency = 0
			elseif humanoid.Health/humanoid.MaxHealth < .5 then
				character.AliveData:FindFirstChild("HealthCheck").Value = false
				character.LeftUpperArm.ketchup1.Transparency = 0
				character.RightUpperArm.ketchup1.Transparency = 0
				character.RightUpperLeg.ketchup1.Transparency = 0
				
				character.LeftLowerArm.ketchup2.Transparency = 1
				character.LeftUpperLeg.ketchup2.Transparency = 1
				character.RightLowerArm.ketchup2.Transparency = 1
				character.UpperTorso.ketchup2.Transparency = 1
			else
				character.AliveData:FindFirstChild("HealthCheck").Value = false
				character.LeftUpperArm.ketchup1.Transparency = 1
				character.RightUpperArm.ketchup1.Transparency = 1
				character.RightUpperLeg.ketchup1.Transparency = 1
				character.LeftLowerArm.ketchup2.Transparency = 1
				character.LeftUpperLeg.ketchup2.Transparency = 1
				character.RightLowerArm.ketchup2.Transparency = 1
				character.UpperTorso.ketchup2.Transparency = 1
			end

			-- Determine the regeneration rate based on combat state
			--local regenRate = character:GetAttribute("ActiveCombat") and combatRegen.Health or regRegen.Health
			local regenRate = regRegen.Health
			humanoid.Health += (humanoid.MaxHealth * regenRate)
		end

		-- Clamp the health value to the maximum
		if humanoid.Health > humanoid.MaxHealth then
			humanoid.Health = humanoid.MaxHealth
			character.LeftUpperArm.ketchup1.Transparency = 1
			character.RightUpperArm.ketchup1.Transparency = 1
			character.RightUpperLeg.ketchup1.Transparency = 1
			character.LeftLowerArm.ketchup2.Transparency = 1
			character.LeftUpperLeg.ketchup2.Transparency = 1
			character.RightLowerArm.ketchup2.Transparency = 1
			character.UpperTorso.ketchup2.Transparency = 1
		end
		
		-- Remove the player from the regeneration table
		removePlayerFromTable(character, Defaults.activeDefaults.StatRegeneration)
	end)
end

local WallBounceProperties = {
	XRadius = 4,
	ZRadius = 2,
}

local wallBounceAnimation = script.WallBounceCrash

-- Per-character, server-only signal: set true right before flipping
-- AliveData.WallBounce.Value to skip WallBounceListener's own cooldown for
-- that one arm. Not replicated state and not read by anything but
-- WallBounceListener below — a plain module-level table (same shape as
-- CombatManager.stunState/activeForces) rather than a new AliveData
-- Instance, since nothing outside this server-side handoff needs it.
-- Critical knockback (CombatManager.CharacterFling) is the only caller today;
-- M1's own wall-bounce calls never touch this, so their cooldown is unchanged.
Defaults.wallBounceForceReset = {}

local function WallBounceListener(Character)
	local wallBounceTrack : AnimationTrack = Character.Humanoid.Animator:LoadAnimation(wallBounceAnimation)

	local WallBounceObject : BoolValue = Character.AliveData.WallBounce
	local WallBounceHB : Part = Character.WallBounceHB
	local connection
	local flag = false
	local CD = false

	WallBounceObject.Changed:Connect(function(value)

		if not value then
			WallBounceHB.CanQuery = false
			WallBounceHB.CanTouch = false
			flag = false
			if connection then
				connection:Disconnect()
				connection = nil
			end
			return
		end

		if Defaults.wallBounceForceReset[Character] then
			CD = false
			Defaults.wallBounceForceReset[Character] = nil
		end

		if CD then return end

		WallBounceHB.CanQuery = true
		WallBounceHB.CanTouch = true
		flag = false

		connection = WallBounceHB.Touched:Connect(function(part)
			-- Fixed: was `A or B and not flag`, which in Lua parses as
			-- `A or (B and not flag)` — `flag`'s debounce only applied when
			-- CollisionGroup was "Structure", never "Wall" (`and` binds
			-- tighter than `or`), so a "Wall" touch could re-trigger the
			-- reaction repeatedly within one activation instead of once.
			if not flag and (part.CollisionGroup == "Wall" or part.CollisionGroup == "Structure") then
				flag = true
				CD = true
				WallBounceObject.Value = false
				WallBounceHB.CanQuery = false
				WallBounceHB.CanCollide = false

				local characterPosition = Character.HumanoidRootPart.Position
				local wallSurfaces = {}
				local searchRadius = 4 -- Reduced search radius

				local raycastParams = RaycastParams.new()
				raycastParams.FilterType = Enum.RaycastFilterType.Exclude
				raycastParams.FilterDescendantsInstances = {workspace.FX, workspace.Entities, Character}

				-- REDUCED ray directions for better performance
				local rayDirections = {}
				for i = 0, 8 do -- Only 6 directions instead of 8
					local angle = (i / 6) * math.pi * 2
					table.insert(rayDirections, Vector3.new(math.cos(angle), 0, math.sin(angle)))
					-- Only add one angled ray per direction instead of two
					table.insert(rayDirections, Vector3.new(math.cos(angle) * 0.8, 0.4, math.sin(angle) * 0.8))
				end

				-- Add vertical rays
				table.insert(rayDirections, Vector3.new(0, 1, 0))
				table.insert(rayDirections, Vector3.new(0, -1, 0))

				for _, direction in ipairs(rayDirections) do
					local rayResult = workspace:Raycast(characterPosition, direction.Unit * searchRadius, raycastParams)
					if rayResult and (rayResult.Instance.CollisionGroup == "Wall" or rayResult.Instance.CollisionGroup == "Structure") then
						local distance = (rayResult.Position - characterPosition).Magnitude
						if distance <= searchRadius then
							-- Check if we already have a very similar surface to avoid duplicates
							local isDuplicate = false
							for _, existing in ipairs(wallSurfaces) do
								local positionDiff = (rayResult.Position - existing.position).Magnitude
								local normalDot = rayResult.Normal:Dot(existing.normal)
								if positionDiff < 1 and normalDot > 0.9 then
									isDuplicate = true
									break
								end
							end

							if not isDuplicate then
								table.insert(wallSurfaces, {
									position = rayResult.Position,
									normal = rayResult.Normal,
									distance = distance,
									instance = rayResult.Instance
								})
							end
						end
					end
				end

				hbTypes.replicateToClient(Character, {
					ModuleName = "Misc",
					FunctionName = "wallBounceUnified",
					wallSurfaces = wallSurfaces,
					craterCenter = characterPosition
				})

				Character.AliveData.Cutscene.Value = true
				Character.AliveData.HealthCheck.Value = true
				Character.Humanoid:TakeDamage(3)
				wallBounceTrack:Play()
				task.wait(1)
				Character.AliveData.Cutscene.Value = false
				task.wait(1)
				Character.AliveData.HealthCheck.Value = false
				task.wait(3)
				CD = false
			end
		end)
	end)
end

--[[
local function WallBounceListener(Character)
	local WallBounceObject : BoolValue = Character.AliveData.WallBounce
	local WallBounceHB : Part = Character.WallBounceHB
	local connection
	local flag = false
	local CD = false

	WallBounceObject.Changed:Connect(function(value)
		if CD then return end
		print("WallBounceValue: ", value)

		if not value then
			WallBounceHB.Transparency = 1
			WallBounceHB.CanQuery = false
			WallBounceHB.CanTouch = false
			flag = false
			if connection then
				connection:Disconnect()
				connection = nil
			end
			return
		end

		WallBounceHB.CanQuery = true
		WallBounceHB.CanTouch = true
		flag = false

		connection = WallBounceHB.Touched:Connect(function(part)
			print(part)
			if part.CollisionGroup == "Wall" and not flag then
				print("Hit wall")
				flag = true
				CD = true
				WallBounceObject.Value = false
				WallBounceHB.CanQuery = false
				WallBounceHB.CanCollide = false

				local characterPosition = Character.HumanoidRootPart.Position

				-- Find all nearby wall surfaces within crater radius
				local wallSurfaces = {}
				local searchRadius = 5 -- Adjust based on your crater size

				local raycastParams = RaycastParams.new()
				raycastParams.FilterType = Enum.RaycastFilterType.Exclude
				raycastParams.FilterDescendantsInstances = {workspace.FX, workspace.Entities, Character}

				-- Cast rays in multiple directions to find all nearby walls
				local rayDirections = {}
				for i = 0, 8 do -- 16 directions around character
					local angle = (i / 8) * math.pi * 2
					table.insert(rayDirections, Vector3.new(math.cos(angle), 0, math.sin(angle)))
					-- Also add slightly angled rays for walls above/below
					table.insert(rayDirections, Vector3.new(math.cos(angle) * 0.8, 0.6, math.sin(angle) * 0.8))
					table.insert(rayDirections, Vector3.new(math.cos(angle) * 0.8, -0.6, math.sin(angle) * 0.8))
				end

				-- Add vertical rays
				table.insert(rayDirections, Vector3.new(0, 1, 0))
				table.insert(rayDirections, Vector3.new(0, -1, 0))

				for _, direction in ipairs(rayDirections) do
					local rayResult = workspace:Raycast(characterPosition, direction.Unit * searchRadius, raycastParams)
					if rayResult and rayResult.Instance.CollisionGroup == "Wall" then
						-- Check if this surface is close enough to the crater center
						local distance = (rayResult.Position - characterPosition).Magnitude
						if distance <= searchRadius then
							table.insert(wallSurfaces, {
								position = rayResult.Position,
								normal = rayResult.Normal,
								distance = distance,
								instance = rayResult.Instance
							})
						end
					end
				end

				hbTypes.replicateToClient(Character, {
					ModuleName = "Misc",
					FunctionName = "wallBounceAdvanced",
					wallSurfaces = wallSurfaces,
					craterCenter = characterPosition
				})

				Character.AliveData.Cutscene.Value = true
				Character.AliveData.HealthCheck.Value = true
				Character.Humanoid:TakeDamage(3)
				task.wait(1)
				Character.AliveData.Cutscene.Value = false
				task.wait(1)
				Character.AliveData.HealthCheck.Value = false
				task.wait(3)
				CD = false
			end
		end)
	end)
end
]]

local function StatRegeneration(Character, statObject : string)
	local a = Character.AliveData:FindFirstChild(statObject)
	a.Changed:Connect(function()
		--if isPlayerInTable(player) == true then print("Player Already in table") return end
		task.wait()
		if isPlayerInTable(Character, Defaults.activeDefaults.StatRegeneration) then
			return nil
		else
			table.insert(Defaults.activeDefaults.StatRegeneration, Character)
		end

		--local Stat = player["PlayerData"].PlayerStats:FindFirstChild(statObject.Name)
		local Stat = Character.AliveData:FindFirstChild(statObject)
		local MaxStat = Character.AliveData:FindFirstChild("Max"..statObject)

		while Stat.Value < MaxStat.Value and isPlayerInTable(Character, Defaults.activeDefaults.StatRegeneration) == true do
			task.wait(1)
			--[[
			if Character:GetAttribute("ActiveCombat") == true or Character.AliveData:FindFirstChild("ActiveCombat") then --checks if the player is currently in combat
				--get the specific rates
				Stat.Value += (MaxStat.Value * combatRegen[statObject.Name])
			else
				--get the specific rates
				Stat.Value += (MaxStat.Value * regRegen[statObject.Name])
			end
			]]
			Stat.Value += MaxStat.Value * regRegen[statObject]
		end
		if Stat.Value > MaxStat.Value then
			Stat.Value = MaxStat.Value
		end
		removePlayerFromTable(Character, Defaults.activeDefaults.StatRegeneration)
	end)
end

local function PlayerStatRegeneration(Character, statObject : string)
	local player = Players:GetPlayerFromCharacter(Character)
	local a = player:WaitForChild("PlayerData").PlayerStats:FindFirstChild(statObject)
	a.Changed:Connect(function()
		--if isPlayerInTable(player) == true then print("Player Already in table") return end
		task.wait()
		if isPlayerInTable(Character, Defaults.activeDefaults.StatRegeneration) then
			return nil
		else
			table.insert(Defaults.activeDefaults.StatRegeneration, Character)
		end

		--local Stat = player["PlayerData"].PlayerStats:FindFirstChild(statObject.Name)
		local Stat = player:WaitForChild("PlayerData").PlayerStats:FindFirstChild(statObject)
		local MaxStat = player:WaitForChild("PlayerData").PlayerStats:FindFirstChild("Max" .. statObject)

		while Stat.Value < MaxStat.Value and isPlayerInTable(Character, Defaults.activeDefaults.StatRegeneration) == true do
			task.wait(1)
			--[[
			if Character:GetAttribute("ActiveCombat") == true or Character.AliveData:FindFirstChild("ActiveCombat") then --checks if the player is currently in combat
				--get the specific rates
				Stat.Value += (MaxStat.Value * combatRegen[statObject.Name])
			else
				--get the specific rates
				Stat.Value += (MaxStat.Value * regRegen[statObject.Name])
			end
			]]
			Stat.Value += MaxStat.Value * regRegen[statObject]
		end
		if Stat.Value > MaxStat.Value then
			Stat.Value = MaxStat.Value
		end
		removePlayerFromTable(Character, Defaults.activeDefaults.StatRegeneration)
	end)
end

local function ShiftLock(Character)
	local player = Players:GetPlayerFromCharacter(Character)
	local ShiftLockBool : BoolValue = Character:FindFirstChild("ShiftLock")

	-- NPCs have no Player (no DevEnableMouseLock) and may lack the value entirely
	if not ShiftLockBool or not player then return end

	ShiftLockBool.Changed:Connect(function(value)
		-- true = shift lock allowed, false = force-exit active lock and block it
		player.DevEnableMouseLock = value
	end)

	-- Apply whatever the value already is (covers respawns mid-cutscene etc.)
	player.DevEnableMouseLock = ShiftLockBool.Value
end


function Defaults.SetUp(player) --player is character
	WallBounceListener(player)
	HealthRegen(player)
	StatRegeneration(player, "BlockVolume")
	ShiftLock(player)
	--if Players:GetPlayerFromCharacter(player) then
	--	PlayerStatRegeneration(player, "Stamina")
	--	PlayerStatRegeneration(player, "Mana")
	--end
end

return Defaults
