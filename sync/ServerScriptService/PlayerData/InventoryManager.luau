local RS = game:GetService("ReplicatedStorage")

local itemIndex = require(RS.Modules.Index.Items)
local itemFolder = RS:WaitForChild("Items")

local Events = RS:WaitForChild("Events")
local InventoryHandler = Events:WaitForChild("InventoryHandler")

local toolTypes = {
	["MagicTool"] = script.MagicTool,
	["MeleeTool"] = script.MeleeTool,
	["ArcheryTool"] = script.ArcheryTool
}

local InventoryManager = {}

InventoryManager.Profiles = {}
InventoryManager.dataBase = {
	modelPointers = {},
	equippedItem = {}
}

local function replicateInventory(player : Player)
	local data = InventoryManager.Profiles[player]; if not data then return end
	print("Data replicating to client: ", data)
	InventoryHandler:FireClient(player, data)
end

local function getInventory(player : Player)
	return InventoryManager.Profiles[player]
end

function InventoryManager.newInventory(player : Player)
	print(player, " has new inventory")
	InventoryManager.Profiles[player] = {}
end

function InventoryManager.leaveGame(player : Player)
	
end

function InventoryManager.addItem(player : Player, item : string, buyable : number)
	local data = InventoryManager.Profiles[player]; if not data then return end
	if data[item] and data[item] >= itemIndex.Index[item].maxStackCount then return end --Send warning message "Maximum item count"
	
	if buyable then
		--Get coins from player and subtract
	end

	if data[item] then
		data[item] += 1
	else
		data[item] = 1
	end
	replicateInventory(player)
end

function InventoryManager.removeItem(player : Player, item : string)
	local data = InventoryManager.Profiles[player]; if not data then return end
	
	if data[item] then
		if data[item] - 1 <= 0 then
			data[item] = nil
		else
			data[item] -= 1
		end
	end
	
	replicateInventory(player)
end

local function addToHotBar(player : Player, item : string)--Holster Here
	local data = InventoryManager.Profiles[player]; if not data or not data[item] then return end
	
	
	local HolsterClone = itemFolder[item]:Clone()
	HolsterClone.Name = HolsterClone.Name + "Holster_Grip"
	print(HolsterClone:GetChildren())
	HolsterClone.TipAttachment.Name = "TipAttachmentHolster"
	local weld = Instance.new("WeldConstraint")
	local toolType : string = itemIndex.Index[item].Type
	
	if toolType == "ArcheryWeapon" then
		HolsterClone.Arrow:Destroy()
	end
	--local HolsterCFrame = HolsterClone:FindFirstChild("HolsterCFrame")
	--local xRot, yRot, zRot = HolsterCFrame.Value:ToOrientation()
	--weld.Part0 = player.Character[HolsterClone:FindFirstChild("HolsterBP").Value]
	weld.Part0 = player.Character[itemIndex.Index[item].HolsterPart]
	weld.Part1 = HolsterClone
	weld.Name = "HolsterWeldWeld"..item
	HolsterClone.Name = "Holster"..item
	HolsterClone.Parent = player.Character[itemIndex.Index[item].HolsterPart]
	HolsterClone.CFrame = player.Character[itemIndex.Index[item].HolsterPart].CFrame * CFrame.new()
	HolsterClone.CFrame = player.Character.HumanoidRootPart.CFrame * CFrame.new(itemIndex.Index[item].CFrameData.PosX, itemIndex.Index[item].CFrameData.PosY, itemIndex.Index[item].CFrameData.PosZ) * CFrame.Angles(math.rad(itemIndex.Index[item].CFrameData.RotX), math.rad(itemIndex.Index[item].CFrameData.RotY), math.rad(itemIndex.Index[item].CFrameData.RotZ))
	weld.Parent = player.Character[itemIndex.Index[item].HolsterPart]
	print("HolsterClone: ", HolsterClone)
	
	--local toolType = script:FindFirstChild(itemIndex.Index[item].Type.."Tool"):Clone()
	local toolClone
	if toolType == "MeleeWeapon" then
		toolClone = toolTypes.MeleeTool:Clone()
	elseif toolType == "MagicWeapon" then
		toolClone = toolTypes.MagicTool:Clone()
	elseif toolType == "ArcheryWeapon" then
		toolClone = toolTypes.ArcheryTool:Clone()
	end
	
	local itemClone = itemFolder[item]:Clone()
	itemClone.Name = "Handle"
	toolClone.Name = item
	toolClone.Grip = itemClone.Grip.Value
	toolClone.Parent = player.Backpack
	itemClone.Parent = toolClone
	
	InventoryManager.dataBase.modelPointers[player.Character] = HolsterClone
	InventoryManager.dataBase.equippedItem[player.Character] = item
end

local function removeFromHotBar(player : Player, item : string)
	local data = InventoryManager.Profiles[player]; if not data then return end
	
	local itemz = player.Backpack:FindFirstChild(item) or player.Character:FindFirstChild(item)
	itemz:Destroy()
	local weld = player.Character[itemIndex.Index[item].HolsterPart]:FindFirstChild("HolsterWeld"..item)
	weld:Destroy()
	local holsterItem = player.Character[itemIndex.Index[item].HolsterPart]:FindFirstChild("Holster"..item)
	holsterItem:Destroy()
end

local function dropItem(player : Player, item : string)
	
end

function InventoryManager.holsterItemTransparency(value : number, item : Model)
	for i, v in ipairs(item:GetChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = value
		end
	end
	item.Transparency = value
end

InventoryHandler.OnServerEvent:Connect(function(player, input : string, Item : string)
	if input == "equip" then
		InventoryManager.holsterItemTransparency(1, InventoryManager.dataBase.modelPointers[player.Character]) --Key for holster item
	elseif input == "unequip" then
		InventoryManager.holsterItemTransparency(0, InventoryManager.dataBase.modelPointers[player.Character]) --Key for holster item
	elseif input == "addToHotbar" then
		addToHotBar(player, Item)
	elseif input == "removeFromHotbar" then
		removeFromHotBar(player, Item)
	elseif input == "removeItem" then
		InventoryManager.removeItem(player, Item)
	elseif input == "dropItem" then
		dropItem(player, Item)
	end
end)

return InventoryManager
