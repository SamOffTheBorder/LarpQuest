local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")


local MagicActivation = RS.Events.MagicActivation
local AnimateMovement = RS.Events.AnimateMovement
local EntityStateHandler = RS.Events.EntityStateClient
local MagicServer = RS.Events.MagicServer

local plr = game.Players.LocalPlayer
local char = plr.Character
local tool = script.Parent
local ToolModel
local Mouse = plr:GetMouse()
local AliveData = plr.Character.AliveData

local slotNum
local SpellType
local equipped = false

local CurrentKeyCodeSpell = nil
local Debounce = false
local Charging = false
local Casting = false
local CoolDown = false
local Fired = false

local SelectedTarget = nil
local EndPosition = nil
local connection
local AOECircle = nil
local MaxDist = 30

local AnimData = {}

local keyMap = {
	[Enum.KeyCode.Z] = 1,
	[Enum.KeyCode.X] = 2,
	[Enum.KeyCode.C] = 3,
	[Enum.KeyCode.V] = 4,
	[Enum.KeyCode.B] = 5
}

tool.ChildAdded:Connect(function(model)
	local HumanoidRootPart = char:FindFirstChild("HumanoidRootPart")
	if HumanoidRootPart then
		local HolsterCFrame = model:WaitForChild("HolsterCFrame")
		local HolsterBP = model:WaitForChild("HolsterBP")
		local xRot, yRot, zRot = HolsterCFrame.Value:ToOrientation()
		
		ToolModel = model:Clone()
		
		ToolModel.CFrame = HumanoidRootPart.CFrame * CFrame.new(HolsterCFrame.Value.Position.X, HolsterCFrame.Value.Position.Y, HolsterCFrame.Value.Position.Z) * CFrame.Angles(xRot, yRot, zRot)
		
		local HolsterWeld = Instance.new("WeldConstraint", ToolModel)
		HolsterWeld.Name = "HolsterWeld"
		HolsterWeld.Part0 = char[HolsterBP.Value]
		HolsterWeld.Part1 = ToolModel
		
		ToolModel.Parent = char
	end
	
	local weaponType = model:WaitForChild("Stats").WeaponType.Value
	print(ToolModel:GetChildren())
	table.insert(AnimData, RS.Animations.Wand[weaponType].Idle)
end)

tool.ChildRemoved:Connect(function(model)
	if ToolModel then
		print(ToolModel.Parent)
		ToolModel:Destroy()
		ToolModel = nil
	end
end)

tool.Equipped:Connect(function()
	for i, v in pairs(ToolModel:GetChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = 1
		end
	end
	ToolModel.Transparency = 1
	AnimateMovement:Fire("Equip", AnimData)
	plr.PlayerGui.AbilitySlotGUI.MagicSlotFrame.Visible = true
	plr.PlayerGui.AbilitySlotGUI.MagicSlotFrame.Active = true
	task.wait(.25)
	equipped = true
end)

tool.Unequipped:Connect(function()
	for i, v in pairs(ToolModel:GetChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = 0
		end
	end
	ToolModel.Transparency = 0
	equipped = false
	plr.PlayerGui.AbilitySlotGUI.MagicSlotFrame.Visible = false
	plr.PlayerGui.AbilitySlotGUI.MagicSlotFrame.Active = false
	AnimateMovement:Fire("UnEquip", AnimData)
end)

local function handleInput(spellSlot)
	if not Charging and not CoolDown then
		CurrentKeyCodeSpell = spellSlot
		SelectedTarget = char
		Casting = true
		Charging = true
		Debounce = true
		local a = MagicServer:InvokeServer(spellSlot, "Charge", {})
		print(a)
		if a ~= "success" then task.wait(2); Charging = false; CoolDown = false; Fired = false; CurrentKeyCodeSpell = nil return end
		CoolDown = true
	elseif not Casting and not Fired then
		Fired = true
		Charging = false
		local a = MagicServer:InvokeServer(spellSlot, "Activation", {CFrame = char.HumanoidRootPart.CFrame, EndPos = EndPosition, Target = SelectedTarget})
		print(a)
		if a ~= "success" then task.wait(2); Charging = false; CoolDown = false; Fired = false; CurrentKeyCodeSpell = nil return end
		if SpellType == "Selected" or SpellType == "AOE" then connection:Disconnect() end
		RS.Events.QuestController:FireServer("CompleteObjective", "TutorialQuestLine", "LearnAbility", "Learn", "Ability")
		RS.Events.PlrTutorialHandler:FireServer("Pandora")
		--QuestManager.CompleteObjective(player, "TutorialQuestLine", "TutorialWeapon", "Fetch", "Weapon", {Learn = "Read the 'Guide to Magic' to learn basic elementary spells.", Timer = 20})
		SpellType = nil
		task.wait(2)
		CoolDown = false
		Fired = false
		CurrentKeyCodeSpell = nil
	end
end

local function Highlight()
	if Charging and not Casting and not Debounce and Mouse.Target.Parent:FindFirstChild("HealHighlight") and (char.HumanoidRootPart.Position - Mouse.Target.Parent.HumanoidRootPart.Position).Magnitude < MaxDist then
		if SelectedTarget ~= Mouse.Target.Parent then
			SelectedTarget.HealHighlight.Enabled = false
			SelectedTarget = Mouse.Target.Parent
			SelectedTarget.HealHighlight.Enabled = true
		end
	else
		SelectedTarget.HealHighlight.Enabled = false
		SelectedTarget = plr.Character
	end
end

local function Placement()
	if Charging and not Casting and not Debounce and (char.HumanoidRootPart.Position - Mouse.Hit.Position).Magnitude < MaxDist then
		if Mouse.Target:IsDescendantOf(workspace.Map) then
			AOECircle.Position = Mouse.Hit.Position
			EndPosition = Mouse.Hit.Position
		end
	end
end

local function Throwing()
	EndPosition = Mouse.Hit.Position
end

UIS.InputBegan:Connect(function(input, GPE)
	--if GPE or not equipped or not input.KeyCode or (not CurrentKeyCodeSpell and input.KeyCode ~= CurrentKeyCodeSpell) then return end
	if GPE or not equipped or not input.KeyCode then return end
	local spellSlot = keyMap[input.KeyCode]
	if spellSlot then
		handleInput(spellSlot)
	end
end)

MagicActivation.OnClientEvent:Connect(function(targetScript, data)
	if targetScript ~= "WandHandler" then return end
	Casting = false
	--print(data.SpellType)
	--Charging = false
	Debounce = false
	slotNum = data.SlotNum
	SpellType = data.SpellType
	--print(SpellType)
	if data.SpellType == "Selected" then 
		connection = Mouse.Move:Connect(Highlight) 
	elseif data.SpellType == "AOE" then 
		AOECircle = RS.Assets.DefaultAOECircle:Clone()
		AOECircle.Parent = workspace.FX; connection = Mouse.Move:Connect(Placement) 
	elseif data.SpellType == "Projectile" then
		print("Check")
		connection = Mouse.Move:Connect(Throwing)
	end
end)