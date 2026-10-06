local RS = game:GetService("ReplicatedStorage")
local SSS = game:GetService("ServerScriptService")
local Players = game:GetService("Players")

local itemIndex = require(RS.Modules.Index.Items)
local itemFolder = RS:WaitForChild("Items")

local ToolHandlerServer = RS.Events.ToolHandlerServer
local ToolHandlerClient = RS.Events.ToolHandlerClient

local ToolManager = {}

-- Updated database structure to support multiple weapons
ToolManager.dataBase = {
	modelPointers = {}, -- Will store arrays of weapon models per character
	modelPointersHolster = {}, -- Will store arrays of holster models per character
	modelNames = {}, -- Will store arrays of weapon names per character
	cosmeticModelHolster = {}
}

-- [itemModel] = {[part] = authored transparency}; weak keys so destroyed weapons get garbage-collected
local originalTransparencies = setmetatable({}, {__mode = "k"})

--[[
local function ItemTransparency(value : number, item : Model)
	for i, v in ipairs(item:GetDescendants()) do
		if v:IsA("MeshPart") then
			v.Transparency = value
			if v.Name == "GemGlass" and value == 0 then
				v.Transparency = .75
			end
		end
	end
	item.Transparency = value
end
]]

local function ItemTransparency(value : number, item : Model)
	-- First touch: snapshot the authored transparency of every part.
	-- Safe because this always runs before anything has modified the fresh clone.
	local originals = originalTransparencies[item]
	if not originals then
		originals = {}
		for _, v in ipairs(item:GetDescendants()) do
			if v:IsA("MeshPart") then
				originals[v] = v.Transparency
			end
		end
		originals[item] = item.Transparency
		originalTransparencies[item] = originals
	end

	if value == 0 then
		-- "Show" = bring back what the artist authored, not blanket 0
		for part, original in pairs(originals) do
			if part.Parent then
				part.Transparency = original
			end
		end
	else
		-- Hide (or any other explicit value) applies uniformly
		for part in pairs(originals) do
			if part.Parent then
				part.Transparency = value
			end
		end
	end
end

function ToolManager.ClearWeapons(player : Player)
	
	if player.Character:FindFirstChild("DeadEnd Headband", true) then
		player.Character:FindFirstChild("DeadEnd Headband", true):Destroy()
	end
	
	-- Clear all equipped weapons
	if ToolManager.dataBase.modelPointers[player.Character] then
		for _, weapon in ipairs(ToolManager.dataBase.modelPointers[player.Character]) do
			if weapon and weapon.Parent then
				weapon:Destroy()
			end
		end
		ToolManager.dataBase.modelPointers[player.Character] = {}
	end

	-- Clear all holstered weapons
	if ToolManager.dataBase.modelPointersHolster[player.Character] then
		for _, holster in ipairs(ToolManager.dataBase.modelPointersHolster[player.Character]) do
			if holster and holster.Parent then
				holster:Destroy()
			end
		end
		ToolManager.dataBase.modelPointersHolster[player.Character] = {}
	end

	-- Clear weapon names
	if ToolManager.dataBase.modelNames[player.Character] then
		ToolManager.dataBase.modelNames[player.Character] = {}
	end
	
	if ToolManager.dataBase.cosmeticModelHolster[player.Character] then
		for _, holster in ipairs(ToolManager.dataBase.cosmeticModelHolster[player.Character]) do
			if holster and holster.Parent then
				holster:Destroy()
			end
		end
		ToolManager.dataBase.cosmeticModelHolster[player.Character] = {}
	end

	return true
end

function ToolManager.SwitchWeapon(player, bodyPart)
	-- Make sure the character exists
	if not player or not player.Character then
		warn("No character found for player:", player)
		return false
	end
	-- Check if the character has weapons
	if not ToolManager.dataBase.modelPointers[player.Character] then
		warn("No weapons found for character")
		return false
	end

	-- Get all weapons for this character
	local weapons = ToolManager.dataBase.modelPointers[player.Character]
	local weaponNames = ToolManager.dataBase.modelNames[player.Character]

	if #weapons == 0 then
		warn("No weapons in database for character")
		return false
	end
	-- Define your toggle pairs (e.g., RightHand <-> LeftHand)
	local togglePairs = {
		RightHand = "LeftHand",
		LeftHand = "RightHand",
		RightLowerArm = "LeftLowerArm",
		LeftLowerArm = "RightLowerArm",
		-- Add more pairs as needed
	}

	-- Check if we're toggling or setting a specific body part
	local targetBodyPartName = bodyPart
	local isToggleMode = false

	-- If bodyPart matches a toggle pair key, use toggle mode
	if togglePairs[bodyPart] then
		isToggleMode = true
		-- We'll find the current body part and toggle to the opposite
	end
	print("Weapons: ", weapons)
	local switchedWeapons = {}
	for i, weapon in ipairs(weapons) do
		local weaponName = weaponNames[i]
		if weapon and weapon.Parent then
			local motor6d = weapon:FindFirstChildWhichIsA("Motor6D")
			if motor6d and motor6d.Part0 then
				local currentBodyPart = motor6d.Part0
				local newBodyPart = nil
				if isToggleMode then
					-- Toggle mode: switch to the opposite body part
					if currentBodyPart.Name == bodyPart then
						newBodyPart = player.Character:FindFirstChild(togglePairs[bodyPart])
					elseif currentBodyPart.Name == togglePairs[bodyPart] then
						newBodyPart = player.Character:FindFirstChild(bodyPart)
					else
						-- Current body part doesn't match toggle pair, default to specified body part
						newBodyPart = player.Character:FindFirstChild(bodyPart)
					end
				else
					-- Direct mode: switch to specified body part
					newBodyPart = player.Character:FindFirstChild(bodyPart)
				end

				if newBodyPart then
					motor6d.Part0 = newBodyPart

					-- If the weapon is currently equipped (visible), update its parent
					if weapon.Transparency < 1 then
						weapon.Parent = player.Character
					end

					table.insert(switchedWeapons, {
						name = weaponName,
						from = currentBodyPart.Name,
						to = newBodyPart.Name
					})

					print("Switched weapon", weaponName, "from", currentBodyPart.Name, "to", newBodyPart.Name)
				else
					warn("Target body part not found for weapon:", weaponName)
				end
			end
		end
	end
	print("Switch Weapon 7")
	-- Fire client event if needed
	--ToolHandlerClient:FireClient(player, "WeaponSwitched", switchedWeapons, bodyPart)

	return true, switchedWeapons
end

function ToolManager.NewWeapon(player : Player, item : string, bodyPart : string)
	-- Initialize arrays if they don't exist
	if not ToolManager.dataBase.modelPointers[player.Character] then
		ToolManager.dataBase.modelPointers[player.Character] = {}
	end
	if not ToolManager.dataBase.modelPointersHolster[player.Character] then
		ToolManager.dataBase.modelPointersHolster[player.Character] = {}
	end
	if not ToolManager.dataBase.modelNames[player.Character] then
		ToolManager.dataBase.modelNames[player.Character] = {}
	end

	-- Create holster weapon
	local HolsterClone = itemFolder[item]:Clone()
	if HolsterClone:FindFirstChild("TipAttachment") then
		HolsterClone.TipAttachment.Name = "TipAttachmentHolster"
	end
	
	local HolsterWeld = Instance.new("Weld")

	HolsterWeld.Part0 = player.Character[itemIndex.Index[item].HolsterPart]
	HolsterWeld.Part1 = HolsterClone
	HolsterWeld.Name = "HolsterWeld"..item
	HolsterClone.Name = "WeaponHolster"..item
	HolsterClone.Parent = player.Character[itemIndex.Index[item].HolsterPart]

	-- Set the C0 and C1 for the weld instead of directly setting CFrame
	HolsterWeld.C0 = CFrame.new(itemIndex.Index[item].CFrameData.PosX, itemIndex.Index[item].CFrameData.PosY, itemIndex.Index[item].CFrameData.PosZ) * CFrame.Angles(math.rad(itemIndex.Index[item].CFrameData.RotX), math.rad(itemIndex.Index[item].CFrameData.RotY), math.rad(itemIndex.Index[item].CFrameData.RotZ))
	HolsterWeld.C1 = CFrame.new(0, 0, 0) -- Identity CFrame for Part1

	HolsterWeld.Parent = HolsterClone

	-- Add to holster array
	table.insert(ToolManager.dataBase.modelPointersHolster[player.Character], HolsterClone)

	-- Create equipped weapon
	local WeaponClone = itemFolder[item]:Clone()

	local m6d = Instance.new("Motor6D", WeaponClone)
	m6d.Part0 = player.Character[bodyPart]
	m6d.Part1 = WeaponClone

	local gripData = itemIndex.Index[item].gripData
	m6d.C1 = CFrame.new(gripData.PosX, gripData.PosY, gripData.PosZ) * 
		CFrame.Angles(math.rad(gripData.RotX), math.rad(gripData.RotY), math.rad(gripData.RotZ))

	WeaponClone.Parent = player.Character

	ItemTransparency(1, WeaponClone)

	-- Add to equipped weapons array
	table.insert(ToolManager.dataBase.modelPointers[player.Character], WeaponClone)
	table.insert(ToolManager.dataBase.modelNames[player.Character], WeaponClone.Name)

	ToolHandlerClient:FireClient(player, "NewWeapon", item)
end

function ToolManager.NewHolsterWeapon(player : Player, item : string)
	-- Initialize arrays if they don't exist
	if not ToolManager.dataBase.cosmeticModelHolster[player.Character] then
		ToolManager.dataBase.cosmeticModelHolster[player.Character] = {}
	end

	-- Create ONLY holster weapon (no equipped version)
	local HolsterClone = itemFolder[item]:Clone()
	if HolsterClone:FindFirstChild("TipAttachment") then
		HolsterClone.TipAttachment.Name = "TipAttachmentHolster"
	end

	local HolsterWeld = Instance.new("Weld")

	HolsterWeld.Part0 = player.Character[itemIndex.Index[item].HolsterPart]
	HolsterWeld.Part1 = HolsterClone
	HolsterWeld.Name = "HolsterWeld"..item
	HolsterClone.Name = "WeaponHolster"..item
	HolsterClone.Parent = player.Character[itemIndex.Index[item].HolsterPart]

	HolsterWeld.C0 = CFrame.new(itemIndex.Index[item].CFrameData.PosX, itemIndex.Index[item].CFrameData.PosY, itemIndex.Index[item].CFrameData.PosZ) * 
		CFrame.Angles(math.rad(itemIndex.Index[item].CFrameData.RotX), math.rad(itemIndex.Index[item].CFrameData.RotY), math.rad(itemIndex.Index[item].CFrameData.RotZ))
	HolsterWeld.C1 = CFrame.new(0, 0, 0)

	HolsterWeld.Parent = HolsterClone

	-- Add to holster array
	table.insert(ToolManager.dataBase.cosmeticModelHolster[player.Character], HolsterClone)

	return true
end

function ToolManager.NewWeaponDummy(Character, item : string, bodyPart : string)
	-- Initialize arrays if they don't exist
	if not ToolManager.dataBase.modelPointers[Character] then
		ToolManager.dataBase.modelPointers[Character] = {}
	end
	if not ToolManager.dataBase.modelPointersHolster[Character] then
		ToolManager.dataBase.modelPointersHolster[Character] = {}
	end
	if not ToolManager.dataBase.modelNames[Character] then
		ToolManager.dataBase.modelNames[Character] = {}
	end

	-- Create holster weapon
	local HolsterClone = itemFolder[item]:Clone()
	if HolsterClone:FindFirstChild("TipAttachment") then
		HolsterClone.TipAttachment.Name = "TipAttachmentHolster"
	end

	local HolsterWeld = Instance.new("Weld")

	HolsterWeld.Part0 = Character[itemIndex.Index[item].HolsterPart]
	HolsterWeld.Part1 = HolsterClone
	HolsterWeld.Name = "HolsterWeld"..item
	HolsterClone.Name = "WeaponHolster"..item
	HolsterClone.Parent = Character[itemIndex.Index[item].HolsterPart]

	-- Set the C0 and C1 for the weld instead of directly setting CFrame
	HolsterWeld.C0 = CFrame.new(itemIndex.Index[item].CFrameData.PosX, itemIndex.Index[item].CFrameData.PosY, itemIndex.Index[item].CFrameData.PosZ) * CFrame.Angles(math.rad(itemIndex.Index[item].CFrameData.RotX), math.rad(itemIndex.Index[item].CFrameData.RotY), math.rad(itemIndex.Index[item].CFrameData.RotZ))
	HolsterWeld.C1 = CFrame.new(0, 0, 0) -- Identity CFrame for Part1

	HolsterWeld.Parent = HolsterClone

	-- Add to holster array
	table.insert(ToolManager.dataBase.modelPointersHolster[Character], HolsterClone)

	-- Create equipped weapon
	local WeaponClone = itemFolder[item]:Clone()

	local m6d = Instance.new("Motor6D", WeaponClone)
	m6d.Part0 = Character[bodyPart]
	m6d.Part1 = WeaponClone

	local gripData = itemIndex.Index[item].gripData
	m6d.C1 = CFrame.new(gripData.PosX, gripData.PosY, gripData.PosZ) * 
		CFrame.Angles(math.rad(gripData.RotX), math.rad(gripData.RotY), math.rad(gripData.RotZ))

	WeaponClone.Parent = Character

	ItemTransparency(1, WeaponClone)

	-- Add to equipped weapons array
	table.insert(ToolManager.dataBase.modelPointers[Character], WeaponClone)
	table.insert(ToolManager.dataBase.modelNames[Character], WeaponClone.Name)

	--ToolHandlerClient:FireClient(player, "NewWeapon", item)
end

function ToolManager.Equip(player, forceEquip : boolean, Timer : boolean, sfx : boolean)
	if not player then return end
	
	task.wait(.1)

	local character = if player:IsA("Model") then player else player.Character

	-- Hide all holstered weapons
	if ToolManager.dataBase.modelPointersHolster[character] then
		for _, holster in ipairs(ToolManager.dataBase.modelPointersHolster[character]) do
			if holster and holster.Parent then
				ItemTransparency(1, holster)
			end
		end
	end

	-- Show all equipped weapons
	if ToolManager.dataBase.modelPointers[character] then
		for _, weapon in ipairs(ToolManager.dataBase.modelPointers[character]) do
			if weapon and weapon.Parent then
				ItemTransparency(0, weapon)
				if sfx == false then continue end
				local s : Sound = weapon:FindFirstChild("PullOut", true)
				if s then
					s:Play()
				end
			end
		end
	end

	if forceEquip then
		local actualPlayer = if player:IsA("Player") then player else Players:GetPlayerFromCharacter(player)
		if actualPlayer then
			ToolHandlerClient:FireClient(actualPlayer, "ForceEquip", Timer)
		end
	end
end

function ToolManager.EquipDummy(Character)
	-- Hide all holstered weapons
	if ToolManager.dataBase.modelPointersHolster[Character] then
		for _, holster in ipairs(ToolManager.dataBase.modelPointersHolster[Character]) do
			if holster and holster.Parent then
				ItemTransparency(1, holster)
			end
		end
	end

	-- Show all equipped weapons
	if ToolManager.dataBase.modelPointers[Character] then
		for _, weapon in ipairs(ToolManager.dataBase.modelPointers[Character]) do
			if weapon and weapon.Parent then
				ItemTransparency(0, weapon)
			end
		end
	end
end

function ToolManager.Unequip(player, forceUnequip : boolean, Timer : boolean)
	if not player then return end

	local character = if player:IsA("Model") then player else player.Character

	-- Show all holstered weapons
	if ToolManager.dataBase.modelPointersHolster[character] then
		for _, holster in ipairs(ToolManager.dataBase.modelPointersHolster[character]) do
			if holster and holster.Parent then
				ItemTransparency(0, holster)
			end
		end
	end

	-- Hide all equipped weapons
	if ToolManager.dataBase.modelPointers[character] then
		for _, weapon in ipairs(ToolManager.dataBase.modelPointers[character]) do
			if weapon and weapon.Parent then
				ItemTransparency(1, weapon)
			end
		end
	end

	if forceUnequip then
		local actualPlayer = if player:IsA("Player") then player else Players:GetPlayerFromCharacter(player)
		if actualPlayer then
			ToolHandlerClient:FireClient(actualPlayer, "ForceUnequip", Timer)
		end
	end
end

function ToolManager.ForceTransparency(Character, Item, Transparency : number)
	for _, weapon in ipairs(ToolManager.dataBase.modelPointers[Character] or {}) do
		if weapon and Item == weapon and weapon.Parent then
			print("Changing model pointer transparency for: ", Character, " on: ", Item)
			ItemTransparency(Transparency, weapon)
		end
	end

	for _, weapon in ipairs(ToolManager.dataBase.modelPointersHolster[Character] or {}) do
		if weapon and Item == weapon and weapon.Parent then
			print("Changing model pointer Holster transparency for: ", Character, " on: ", Item)
			ItemTransparency(Transparency, weapon)
		end
	end
end

--[[
function ToolManager.ForceTransparency(Character, Item, Transparency : IntValue)
	for _, weapon in ipairs(ToolManager.dataBase.modelPointers[Character]) do
		if weapon and Item == weapon and weapon.Parent then
			ItemTransparency(Transparency, weapon)
		end
	end
	
	for _, weapon in ipairs(ToolManager.dataBase.modelPointersHolster[Character]) do
		if weapon and Item == weapon and weapon.Parent then
			ItemTransparency(Transparency, weapon)
		end
	end
end
]]

-- Helper function to get a specific weapon by name or index
function ToolManager.GetWeapon(player, weaponIdentifier)
	if not ToolManager.dataBase.modelPointers[player] then
		return nil
	end

	if type(weaponIdentifier) == "number" then
		-- Get weapon by index
		return ToolManager.dataBase.modelPointers[player][weaponIdentifier]
	elseif type(weaponIdentifier) == "string" then
		-- Get weapon by name
		local names = ToolManager.dataBase.modelNames[player]
		if names then
			for i, name in ipairs(names) do
				if name == weaponIdentifier then
					return ToolManager.dataBase.modelPointers[player][i]
				end
			end
		end
	end

	return nil
end

function ToolManager.GetAllHoslteredWeapons(player)
	return ToolManager.dataBase.modelPointersHolster[player] or {}
end

-- Helper function to get all weapons
function ToolManager.GetAllWeapons(player)
	return ToolManager.dataBase.modelPointers[player] or {}
end

ToolHandlerServer.OnServerInvoke = function(player, action, weaponIdentifier)
	print(player, " ", action, " ", weaponIdentifier)
	if action == true then 
		ToolManager.Equip(player) 
		return true
	elseif action == false then 
		ToolManager.Unequip(player) 
		return false
	elseif action == "GetWeaponModel" then 
		if weaponIdentifier then
			return ToolManager.GetWeapon(player.Character, weaponIdentifier)
		else
			return ToolManager.GetAllWeapons(player.Character)
		end
	elseif action == "GetAllWeapons" then
		return ToolManager.GetAllWeapons(player.Character)
	elseif action == "SwitchWeapons" then
		ToolManager.SwitchWeapon(player, weaponIdentifier)
	end
end

return ToolManager