local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local ChatService = game:GetService("Chat")

local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local CharacterManager = require(game.ServerScriptService.PlayerData.CharacterManager)
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local ItemIndex = require(RS.Modules.Index.Items)
local Techniques = require(RS.Modules.Index.Techniques)
local MagicSpells = require(RS.Modules.Index.MagicSpells)

local itemFolder = RS:WaitForChild("Items")
local Events = RS:WaitForChild("Events")

-- Feint-highlight flash logic now lives in CombatManager.FlashFeintHighlight,
-- shared with any skill that needs its own startup tell (e.g. Dazed Feint).
local flashFeintHighlight = CombatManager.FlashFeintHighlight

local CombatClient : RemoteEvent = Events.CombatClient
local CombatDummyServer : BindableEvent = Events.CombatDummyServer
local CombatServer : RemoteFunction = Events.CombatServer
local ArcheryClient : RemoteEvent = Events.ArcheryHandler

local ReplicatorClient : RemoteEvent = Events.ReplicatorClient
local ReplicatorServer : RemoteFunction = Events.ReplicatorServer

local Sets = {}

for i, ModuleFolder in pairs(script:GetChildren()) do --Loading all the modules
	for j, Module in pairs(ModuleFolder:GetChildren()) do
		if Module:IsA("Script") or Module:IsA("ModuleScript") then
			Sets[Module.Name] = require(Module)
		end
	end
end

CombatClient.OnServerEvent:Connect(function(player, action : string, data, combo)
	local result
	if action == "Melee M1" then
		result = Sets["M1"].MeleeM1(player.Character, data, combo)
	elseif action == "Melee Critical" then
		result = Sets["M1"].MeleeCritical(player.Character, data)
	elseif action == "Archery M1" then
		result = Sets["M1"].ArcheryM1(player.Character, data)
	elseif action == "Magic M1" then
		result = Sets["M1"].MagicM1(player.Character, data)
	elseif action == "Magic Critical" then
		-- Modular by design: routes to whatever module matches the equipped
		-- Magic weapon's DefaultSpell (e.g. "Hand Cast"/"Aqua Heartia" ->
		-- "Stone Bullet"), the same Sets[name] auto-load table every other
		-- technique/skill already uses — no per-spell branching needed here.
		-- Adding a new charged-critical spell later is just dropping a new
		-- Combat/CombatHandler/<Character>/<SpellName>.luau with an Activate
		-- function, matching Stone Bullet.luau's shape.
		local weapons = ToolManager.dataBase.modelNames[player.Character]
		local playerItem = InventoryManager.dataBase.equippedItem[player.Character] or (weapons and weapons[1])
		local spellName = playerItem and ItemIndex.Index[playerItem] and ItemIndex.Index[playerItem].DefaultSpell
		if spellName and Sets[spellName] and Sets[spellName].Activate then
			Sets[spellName].Activate(player.Character, data)
		else
			warn(("[CombatHandler] Magic Critical: no critical-ability module found for equipped weapon %s (spell %s)")
				:format(tostring(playerItem), tostring(spellName)))
		end
	elseif action == "Magic M1 Start" then
		result = Sets["M1"].MagicM1Start(player.Character)
	elseif action == "Magic Cancel" then
		result = Sets["M1"].MagicM1Cancel(player.Character)
	elseif action == "MagicM1NullFire" then
		result = Sets["M1"].MagicM1NullFire(player.Character, data)
	elseif action == "Feint" then
		flashFeintHighlight(player.Character)
	elseif action == "Dash Cancel" then
		flashFeintHighlight(player.Character)
	elseif action == "Cancel Skill" then
		-- QTE-style cancel: pressing the same technique key again while it's
		-- running ends it early. Gated by each skill's own registered
		-- minCancelDelay (Thrust Barrage: 1s) so it can't be insta-canceled
		-- during the commit window — see CombatManager.TryCancelSkill.
		CombatManager.TryCancelSkill(player.Character, data or 0)
	elseif action == "Block" then

		local character = player.Character
		local aliveData = character.AliveData

		if data and aliveData.Parried.Value then -- Punished for a successful parry against them: can't block
			return
		end

		if data then -- Starting to block
			aliveData.Block.Value = true

			-- Only open a parry window if not already on cooldown
			if not CombatManager.parrys[character] then
				aliveData.Parry.Value = true
				aliveData.ParryIndicator.Value = true

				-- Lock player into cooldown immediately
				CombatManager.parrys[character] = true

				-- Short parry window at start of block (0.175 seconds), plus a
				-- 0.05s auto-parry grace period on top (Direct Request) — a hit
				-- landing just after the "real" window closes, from latency or
				-- input timing, still counts as a parry instead of a raw block.
				task.delay(0.175 + 0.05, function()
					if aliveData and aliveData.Parry then
						aliveData.Parry.Value = false
					end
				end)

				-- Full parry cooldown (1 second total)
				task.delay(.8, function()
					if CombatManager.parrys[character] then
						CombatManager.parrys[character] = nil
						if aliveData and aliveData.ParryIndicator then
							aliveData.ParryIndicator.Value = false
						end
					end
				end)
			end
		else -- Releasing block
			aliveData.Block.Value = false
			aliveData.Parry.Value = false

			-- Keep the cooldown active if block was released early
			if CombatManager.parrys[character] then
				-- Parry indicator stays on during cooldown
				aliveData.ParryIndicator.Value = true
			end
		end
		--[[
		local character = player.Character
		local aliveData = character.AliveData
		
		if data then -- Starting to block
			aliveData.Block.Value = true

			-- Only open a parry window if not already on cooldown
			if not CombatManager.parrys[character] then
				aliveData.Parry.Value = true
				aliveData.ParryIndicator.Value = true

				-- Lock player into cooldown immediately
				CombatManager.parrys[character] = true

				-- Short parry window at start of block
				task.delay(0.25, function()
					if aliveData.Parry then
						aliveData.Parry.Value = false
						--aliveData.ParryIndicator.Value = false
					end
				end)
			end
		else -- Releasing block
			aliveData.Block.Value = false
			aliveData.Parry.Value = false
			if CombatManager.parrys[character] then
				task.delay(.5, function()
					CombatManager.parrys[character] = nil
					aliveData.ParryIndicator.Value = false
				end)
			end
		end
		]]

		--[[
		if data then -- Starting to block
			aliveData.Block.Value = true
			-- Check if player is in parry cooldown
			if not CombatManager.parrys[character] then
				aliveData.Parry.Value = true
				aliveData.ParryIndicator.Value = true
				CombatManager.parrys[character] = true
				-- Short parry window at start of block
				task.delay(.25, function()
					if aliveData.Parry then
						aliveData.Parry.Value = false
						--CombatManager.parrys[character] = false
					end
				end)
			end
		else -- Releasing block
			aliveData.Block.Value = false
			aliveData.Parry.Value = false

			-- Start half-second parry cooldown when releasing block
			aliveData.ParryIndicator.Value = true
			CombatManager.parrys[character] = true
			task.delay(.5, function()
				CombatManager.parrys[character] = nil
				aliveData.ParryIndicator.Value = false
			end)
		end
		return
		]]
	end

	if result then 
		CombatManager.handleMeleeTaggedAOE(player.Character, result.hbData, result)
		-- vVv Position Target/Targets Closer to Character --
	end
end)

CombatDummyServer.Event:Connect(function(Character, action : string, data, combo)
	local result
	if action == "Melee M1" then
		result = Sets["M1"].MeleeM1(Character, data, combo)
	elseif action == "Melee Heavy" then
		result = Sets["M1"].HeavyAttack(Character, data)
	elseif action == "Archery M1" then
		result = Sets["M1"].ArcheryM1(Character, data)
	elseif action == "Magic M1" then
		result = Sets["M1"].MagicM1(Character, data)
	elseif action == "Magic M1 Start" then
		result = Sets["M1"].MagicM1Start(Character)
	elseif action == "Magic Cancel" then
		result = Sets["M1"].MagicM1Cancel(Character)
	elseif action == "MagicM1NullFire" then
		result = Sets["M1"].MagicM1NullFire(Character, data)
	elseif action == "Block" then

		local character = Character
		local aliveData = character.AliveData

		if data then -- Starting to block
			aliveData.Block.Value = true

			-- Only open a parry window if not already on cooldown
			if not CombatManager.parrys[character] then
				aliveData.Parry.Value = true
				aliveData.ParryIndicator.Value = true

				-- Lock player into cooldown immediately
				CombatManager.parrys[character] = true

				-- Short parry window at start of block (0.25 seconds)
				task.delay(0.25, function()
					if aliveData and aliveData.Parry then
						aliveData.Parry.Value = false
					end
				end)

				-- Full parry cooldown (1 second total)
				task.delay(.6, function()
					if CombatManager.parrys[character] then
						CombatManager.parrys[character] = nil
						if aliveData and aliveData.ParryIndicator then
							aliveData.ParryIndicator.Value = false
						end
					end
				end)
			end
		else -- Releasing block
			aliveData.Block.Value = false
			aliveData.Parry.Value = false

			-- Keep the cooldown active if block was released early
			if CombatManager.parrys[character] then
				-- Parry indicator stays on during cooldown
				aliveData.ParryIndicator.Value = true
			end
		end
	end

	if result then CombatManager.handleMeleeTaggedAOE(Character, result.hbData, result) end
end)

CombatServer.OnServerInvoke = function(player, techniqueId, techniqueType : "Archery, Melee, or Magic", Data)
	local technique : string = player.PlayerData.Techniques["TechniqueSlot"..techniqueId].Value
	if not technique or technique == "" then return "Technique not binded to the slot" end

	local techniqueIndex
	if techniqueType == "Magic" then
		techniqueIndex = MagicSpells.Magic[technique]
	else
		techniqueIndex = Techniques[techniqueType][technique]
	end
	--local plrStamina = player.PlayerData.PlayerStats.Stamina.Value
	--local plrMana = player.PlayerData.PlayerStats.Mana.Value

	--if plrStamina > techniqueIndex.Cost.Stamina then
	--	plrStamina -= techniqueIndex.Cost.Stamina
	--else return "More Stamina Needed" end
	--if plrMana > techniqueIndex.Cost.Mana then
	--	plrMana -= techniqueIndex.Cost.Mana
	--else return "More Mana Needed" end
	--Sets[technique].Activate(player.Character, Data)
	local report = Sets[technique].Activate(player.Character, Data) or "Success"
	if techniqueType == "Magic" then
		ChatService:Chat(player.Character, technique)
	end

	return report
	--return "Success"
end

ArcheryClient.OnServerEvent:Connect(function(player, Data)
	Sets["Decisive Shot"].Activate(player.Character, Data)
end)