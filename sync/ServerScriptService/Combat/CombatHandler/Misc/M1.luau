local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local Debris = game:GetService("Debris")
local ChatService = game:GetService("Chat")

local Events = RS:WaitForChild("Events")
local ReplicatorClient : RemoteEvent = Events.ReplicatorClient

local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local itemIndex = require(RS.Modules.Index.Items)
local MagicIndex = require(RS.Modules.Index.MagicSpells)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local itemFolder = RS:WaitForChild("Items")

local BodyVelocity = Instance.new("BodyVelocity")
BodyVelocity.MaxForce = Vector3.new(999999, 0, 999999)
BodyVelocity.P = 10

local M1Module = {}

-- Speaks one section of a spell's M1 chant as a forced chat bubble — the same
-- Chat:Chat call CombatHandler.server.luau's OnServerInvoke makes for
-- ability-slot Magic casts (which says the bare technique name). That path
-- never runs for M1 (M1 comes in over Combat:FireServer("Magic M1 Start"),
-- not CombatServer:InvokeServer), so M1's chant has to be said from here.
--
-- Sectioned rather than one message: the line is split across the charge so
-- section 1 lands at charge start and section 2 at release. Spells without an
-- M1Chant entry stay silent on M1, exactly as before.
local function sayM1ChantSection(character, playerItem, sectionIndex)
	local spellName = itemIndex.Index[playerItem] and itemIndex.Index[playerItem].DefaultSpell
	if not spellName then return end

	local spell = MagicIndex.Magic[spellName]
	local chant = spell and spell.M1Chant
	if not chant then return end

	local section = chant[sectionIndex]
	if not section then return end

	ChatService:Chat(character, section)
end

-- Helper function to get the primary weapon (first weapon in the array)
local function getPrimaryWeapon(character)
	local weapons = ToolManager.dataBase.modelNames[character]
	if weapons and #weapons > 0 then
		return weapons[1] -- Return first weapon name
	end
	return nil
end

-- Helper function to get a specific weapon by hand/index
local function getWeaponByHand(character, hand)
	local weapons = ToolManager.dataBase.modelNames[character]
	if not weapons then return nil end

	-- For dual-wield scenarios, you might want to specify which weapon
	-- For now, we'll assume: 1 = RightHand (primary), 2 = LeftHand (secondary)
	if hand == "RightHand" or hand == 1 then
		return weapons[1]
	elseif hand == "LeftHand" or hand == 2 then
		return weapons[2]
	else
		return weapons[1] -- Default to first weapon
	end
end

function M1Module.MeleeM1(character, hbData, combo : IntValue, weaponIndex)
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end

	-- Get the weapon to use (default to primary weapon if not specified)
	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		playerItem = getPrimaryWeapon(character)
	end

	if not playerItem then
		warn("No weapon found for character: " .. character.Name)
		return
	end
	
	-- damageProperties lets magnitudeRangeCheck also raycast toward the swing
	-- direction against workspace.Structures (task 4.1's M1-vs-structure gap:
	-- M1's hbData is entirely client-reported and would never contain a panel,
	-- since panels have no "HB"-named part for the client's own overlap check
	-- to find). action/damage mirror what `properties` below builds.
	hbData = hbTypes.magnitudeRangeCheck(character, hbData, itemIndex.Index[playerItem].HBCasting.Range, {NoRagdollM1 = true}, {action = "M1", damage = itemIndex.Index[playerItem].Damage})
	
	BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * 100
	
	-- Check if this is the final swing in the combo
	if combo == itemFolder:FindFirstChild(playerItem).Stats.Swings.Value then
		for _, target in ipairs(hbData) do
			local bv = BodyVelocity:Clone()
			bv.Parent = target.HumanoidRootPart
			Debris:AddItem(bv, .1)

			if not target.AliveData.Parry.Value and not target.AliveData.Block.Value then
				target.AliveData.WallBounce.Value = true
				task.spawn(function()
					task.wait(.3)
					target.AliveData.WallBounce.Value = false
				end)
			end
		end
	end

	if hbData ~= nil then

		local properties = {
			action = "M1",
			category = "MeleeDefaults",
			blockBreaker = false,
			--SFXDamage = math.random(1,3),
			parriable = true,
			hbData = hbData,
			damage = itemIndex.Index[playerItem].Damage,
			weaponName = playerItem -- Added for clarity
		}
		properties.character = character
		return properties
	end
end

function M1Module.MeleeCritical(character, hbData, combo : IntValue, weaponIndex)
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end
	
	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		playerItem = getPrimaryWeapon(character)
	end

	if not playerItem then
		warn("No weapon found for character: " .. character.Name)
		return
	end

	-- See MeleeM1's matching comment above for why damageProperties is passed
	-- (Critical uses the scaled damage below, matching what `properties` builds).
	hbData = hbTypes.magnitudeRangeCheck(character, hbData, itemIndex.Index[playerItem].HBCasting.Range, {NoRagdollM1 = true}, {action = "Critical", damage = itemIndex.Index[playerItem].Damage * 2.25})

	BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * 100

	-- Check if this is the final swing in the combo
	if combo == itemFolder:FindFirstChild(playerItem).Stats.Swings.Value then
		for _, target in ipairs(hbData) do
			local bv = BodyVelocity:Clone()
			bv.Parent = target.HumanoidRootPart
			Debris:AddItem(bv, .1)

			if not target.AliveData.Parry.Value and not target.AliveData.Block.Value then
				target.AliveData.WallBounce.Value = true
				task.spawn(function()
					task.wait(.3)
					target.AliveData.WallBounce.Value = false
				end)
			end
		end
	end

	if hbData ~= nil then

		local properties = {
			action = "Critical",
			category = "MeleeDefaults",
			blockBreaker = true,
			--SFXDamage = math.random(1,3),
			parriable = true,
			hbData = hbData,
			damage = itemIndex.Index[playerItem].Damage * 2.25,
			weaponName = playerItem, -- Added for clarity
			weaponType = itemFolder:FindFirstChild(playerItem).Stats.WeaponType.Value
		}
		properties.character = character
		return properties
	end
end

-- For dual-wield melee attacks
function M1Module.DualMeleeM1(character, hbData, combo : IntValue)
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end

	local weapons = ToolManager.dataBase.modelNames[character]
	if not weapons or #weapons < 2 then
		-- Reachable once the Mode M1 chain wires up the dual path: Paul's
		-- Dual Sword Toss ([R]) removes a thrown blade's name from modelNames
		-- for the 7s it is airborne, deliberately, so the M1 resolves with one
		-- weapon instead of two (that IS the ability's cost — see
		-- openspec/changes/paul-dual-sword-toss design D5).
		--
		-- Whoever builds that chain: decide here whether one-sword Mode M1
		-- should fall through to M1Module.MeleeM1 rather than warn-and-return.
		-- Returning nil means Paul cannot M1 AT ALL while a sword is out, which
		-- is far harsher than the intended "reduced damage" and would also spam
		-- this warning once per attempted swing.
		warn("Dual-wield attack called but character doesn't have 2 weapons")
		return
	end

	local results = {}

	-- Process each weapon
	for i, weaponName in ipairs(weapons) do
		-- See MeleeM1's matching comment above for why damageProperties is passed.
		-- NOTE: this call already passed no `props` (3rd positional after range)
		-- before this edit, which would error on `props.NoRagdollM1` inside
		-- magnitudeRangeCheck the first time this function is actually reachable
		-- -- pre-existing, unrelated to structures (Paul's dual-wield M1 isn't
		-- wired up yet, see the warn() above), left as-is rather than silently
		-- fixed here as a scope-creep risk.
		local weaponHbData = hbTypes.magnitudeRangeCheck(character, hbData, itemIndex.Index[weaponName].HBCasting.Range, {}, {action = "M1", damage = itemIndex.Index[weaponName].Damage})

		if weaponHbData and #weaponHbData > 0 then
			local properties = {
				action = "M1",
				category = "MeleeDefaults",
				blockBreaker = false,
				parriable = true,
				hbData = weaponHbData,
				damage = itemIndex.Index[weaponName].Damage,
				weaponName = weaponName,
				weaponIndex = i
			}
			properties.character = character
			table.insert(results, properties)
		end
	end

	return results
end

function M1Module.ArcheryM1(character, hbData, weaponIndex)
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end

	-- Get the weapon to use
	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		-- For archery, check if we should use InventoryManager or ToolManager
		-- This depends on your game's design - keeping both options:
		playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	end

	if not playerItem then
		warn("No weapon found for archery attack")
		return
	end

	local properties = {
		action = "M1",
		category = "ArcheryDefaults",
		blockBreaker = false,
		parriable = true,
		hbData = hbData,
		damage = itemIndex.Index[playerItem].Damage,
		itemName = playerItem,
		character = character
	}

	for _, player in pairs(Players:GetPlayers()) do
		if not player or not player.Character or not player.Character.HumanoidRootPart then continue end
		if (player.Character.HumanoidRootPart.Position - character.HumanoidRootPart.Position).Magnitude < 200 then
			ReplicatorClient:FireClient(player, "ArcheryDefaults", "M1", properties)
		end
	end

	-- See MeleeM1's matching comment above; `properties` (with damage/action)
	-- already exists by this point in ArcheryM1, unlike the melee functions.
	hbData = hbTypes.magnitudeRangeCheck(character, hbData, itemIndex.Index[playerItem].HBCasting.Range, {NoRagdollM1 = true}, properties)

	for _, target in ipairs(hbData) do
		if not target.AliveData.Parry.Value then
			if target.AliveData.Block.Value then
				BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * 75
			else
				target.AliveData.WallBounce.Value = true
				task.spawn(function()
					task.wait(.3)
					target.AliveData.WallBounce.Value = false
				end)
				BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * 125
			end
			local bv = BodyVelocity:Clone()
			bv.Parent = target.HumanoidRootPart
			Debris:AddItem(bv, .1)
		end
	end

	if hbData ~= nil then return properties end
end

function M1Module.MagicM1Cancel(character, weaponIndex) --cancels out any VFX that have started
	--if character.AliveData.Stun.Value then return end

	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	end

	if not playerItem then return end
	
	local s = itemIndex.Index[playerItem].DefaultSpell

	local properties = {
		action = "M1",
		category = MagicIndex.Magic[s].School,
		ModuleName = MagicIndex.Magic[s].School,
		FunctionName = string.gsub(s, " ", ""),
		itemName = playerItem,
		character = character,
		status = 0
	}

	for _, player in pairs(Players:GetPlayers()) do
		if not player or not player.Character or not player.Character.HumanoidRootPart then continue end
		if (player.Character.HumanoidRootPart.Position - character.HumanoidRootPart.Position).Magnitude < 200 then
			ReplicatorClient:FireClient(player, properties.ModuleName, properties.FunctionName, properties)
		end
	end
end

function M1Module.MagicM1Start(character, weaponIndex) --Starts VFX on client in range
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end

	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	end

	if not playerItem then
		warn("No weapon found for magic attack")
		return
	end
	
	local s = itemIndex.Index[playerItem].DefaultSpell

	local properties = {
		action = "M1",
		category = MagicIndex.Magic[s].School,
		ModuleName = MagicIndex.Magic[s].School,
		FunctionName = string.gsub(s, " ", ""),
		itemName = playerItem,
		character = character,
		status = 1
	}

	-- Chant section 1, at charge start (the orb begins swelling here).
	sayM1ChantSection(character, playerItem, 1)

	for _, player in pairs(Players:GetPlayers()) do
		if not player or not player.Character or not player.Character.HumanoidRootPart then continue end
		if (player.Character.HumanoidRootPart.Position - character.HumanoidRootPart.Position).Magnitude < 200 then
			ReplicatorClient:FireClient(player, properties.ModuleName, properties.FunctionName, properties)
		end
	end
end

function M1Module.MagicM1(character, hbData, weaponIndex) --Shoots
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end

	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	end

	if not playerItem then return end
	
	local s = itemIndex.Index[playerItem].DefaultSpell
	
	local properties = {
		action = "M1",
		category = MagicIndex.Magic[s].School,
		ModuleName = MagicIndex.Magic[s].School,
		FunctionName = string.gsub(s, " ", ""),
		blockBreaker = false,
		parriable = true,
		hbData = hbData,
		damage = itemIndex.Index[playerItem].Damage,
		itemName = playerItem,
		character = character,
		status = 2
	}

	-- Chant section 2, at release — lands as the orb actually fires.
	sayM1ChantSection(character, playerItem, 2)

	for _, player in pairs(Players:GetPlayers()) do
		if not player or not player.Character or not player.Character.HumanoidRootPart then continue end
		if (player.Character.HumanoidRootPart.Position - character.HumanoidRootPart.Position).Magnitude < 200 then
			ReplicatorClient:FireClient(player, properties.ModuleName, properties.FunctionName, properties)
		end
	end

	-- See MeleeM1's matching comment above; `properties` (with damage/action)
	-- already exists by this point in MagicM1, unlike the melee functions.
	hbData = hbTypes.magnitudeRangeCheck(character, hbData, itemIndex.Index[playerItem].HBCasting.Range, {NoRagdollM1 = true}, properties)

	for _, target in ipairs(hbData) do
		if not target.AliveData.Parry.Value then
			if target.AliveData.Block.Value then
				BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * 50 --75
			else
				BodyVelocity.Velocity = character.HumanoidRootPart.CFrame.LookVector * 110 --125
			end
			local bv = BodyVelocity:Clone()
			bv.Parent = target.HumanoidRootPart
			Debris:AddItem(bv, .1)
			if not target.AliveData.Parry.Value and not target.AliveData.Block.Value then
				target.AliveData.WallBounce.Value = true
				task.spawn(function()
					task.wait(.3)
					target.AliveData.WallBounce.Value = false
				end)
			end
		end
	end

	if hbData ~= nil then return properties end
end

function M1Module.MagicM1NullFire(character, weaponIndex) --Shoots but doesn't do damage
	if character.AliveData.Stun.Value or character.AliveData.Parried.Value then return end

	local playerItem
	if weaponIndex then
		playerItem = getWeaponByHand(character, weaponIndex)
	else
		playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	end

	if not playerItem then return end

	local s = itemIndex.Index[playerItem].DefaultSpell

	local properties = {
		action = "M1",
		category = MagicIndex.Magic[s].School,
		ModuleName = MagicIndex.Magic[s].School,
		FunctionName = string.gsub(s, " ", ""),
		blockBreaker = false,
		parriable = true,
		--damage = itemIndex.Index[playerItem].Damage,
		itemName = playerItem,
		character = character,
		status = 2
	}

	-- Chant section 2, at release — same as MagicM1's. This is the MISS path
	-- (GeneralTool's checkInitialHits routes here when the M1 connects with
	-- nobody), and a whiffed cast still finishes the incantation, so the chant
	-- can't be left hanging on section 1 just because the shot hit air.
	sayM1ChantSection(character, playerItem, 2)

	for _, player in pairs(Players:GetPlayers()) do
		if not player or not player.Character or not player.Character.HumanoidRootPart then continue end
		if (player.Character.HumanoidRootPart.Position - character.HumanoidRootPart.Position).Magnitude < 200 then
			ReplicatorClient:FireClient(player, properties.ModuleName, properties.FunctionName, properties)
		end
	end
end

return M1Module