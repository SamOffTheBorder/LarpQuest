--Services
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")

local MeleePlayer = RS.Events.MeleePlayer
local AnimateMovement = RS.Events.AnimateMovement
local EntityStateHandler = RS.Events.EntityStateClient
local MeleeServer = RS.Events.MeleeServer

local plr = game.Players.LocalPlayer
local char = plr.Character
local tool = script.Parent
local AliveData = plr.Character.AliveData

local sword
local lastHit = 0
local block = false
local blockCoolDown = false
local coolDownM1 = false
local heavyCoolDown = false
local combo = 1
local equipped = false
local equipCoolDown
local skillCoolDown = false

local ToolModel
local MeleeAnimations = {}

local AnimData = {}

local keyMap = {
	[Enum.KeyCode.Z] = 1,
	[Enum.KeyCode.X] = 2,
	[Enum.KeyCode.C] = 3,
	[Enum.KeyCode.V] = 4,
	[Enum.KeyCode.B] = 5
}

local BlockAnimation = Instance.new("Animation")
BlockAnimation.AnimationId = 'rbxassetid://15303985966'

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
		ToolModel.WeaponTrail.Enabled = false
		ToolModel.Parent = char
	end
	
	local weaponType = model:WaitForChild("Stats").WeaponType.Value
	for i, v in pairs(RS.Animations.Melee[weaponType]:GetChildren()) do
		if tonumber(v.Name) then
			table.insert(MeleeAnimations, v)
		else
			print(v)
			table.insert(AnimData, v)
			print(AnimData)
		end
	end
	
	table.sort(MeleeAnimations, function(a, b)
		return tonumber(a.Name) < tonumber(b.Name)
	end)
end)

tool.ChildRemoved:Connect(function(model)
	print("ChildRemovedfromCombatHandler")
	print(model)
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
	equipped = true
	equipCoolDown = true
	AnimateMovement:Fire("Equip", AnimData)
	plr.PlayerGui.AbilitySlotGUI.SkillSlotFrame.Visible = true
	plr.PlayerGui.AbilitySlotGUI.SkillSlotFrame.Active = true
	task.wait(.25)
	equipCoolDown = false
end)

tool.Unequipped:Connect(function()
	for i, v in pairs(ToolModel:GetChildren()) do
		if v:IsA("MeshPart") then
			v.Transparency = 0
		end
	end
	ToolModel.Transparency = 0
	print(ToolModel:GetChildren())
	plr.PlayerGui.AbilitySlotGUI.SkillSlotFrame.Visible = false
	plr.PlayerGui.AbilitySlotGUI.SkillSlotFrame.Active = false
	equipped = false
	AnimateMovement:Fire("UnEquip", AnimData)
end)

UIS.InputBegan:Connect(function(input, GPE)
	if GPE or not equipped or equipCoolDown and not AliveData:FindFirstChild("Stun") and not AliveData:FindFirstChild("ActiveAction") and not AliveData:FindFirstChild("CutScene") then return end
	
	if input.UserInputType == Enum.UserInputType.MouseButton1 and not block and not coolDownM1 then
		local Sword = script.Parent:FindFirstChildWhichIsA("MeshPart")
		local SwordStats = Sword.Stats

		local a = Instance.new("BoolValue", AliveData)
		a.Name = "ActiveAction"
		game.Debris:AddItem(a, SwordStats.SwingSpeed.Value)
		
		--plr.Character.Humanoid.WalkSpeed = 0
		--plr.Character.Humanoid.JumpPower = 0
		
		--if time() - lastHit > .75 then --time between swings to not reset combo
		if time() - lastHit > SwordStats.SwingSpeed.Value * 2.5 then
			combo = 1
			Sword.WeaponTrail.Enabled = false
		end
		Sword.WeaponTrail.Enabled = true
		lastHit = time()
		coolDownM1 = true
		
		--Run Animation Here
		local anim = Instance.new("Animation")
		anim.AnimationId = MeleeAnimations[combo].AnimationId
		local animTrack = char.Humanoid.Animator:LoadAnimation(anim)
		animTrack:Play()
		--task.wait(SwordStats.SwingSpeed.Value/2)
		MeleePlayer:FireServer("M1", SwordStats)
		if combo == SwordStats.Swings.Value then
			combo = 1
			task.wait(SwordStats.SwingSpeed.Value)
		else
			combo += 1
			task.wait(SwordStats.SwingSpeed.Value/2)
		end

		--plr.Character.Humanoid.WalkSpeed = 16
		--plr.Character.Humanoid.JumpPower = 50
		
		coolDownM1 = false
		Sword.WeaponTrail.Enabled = false
	elseif input.KeyCode == Enum.KeyCode.R and not heavyCoolDown then
		local a = Instance.new("BoolValue", AliveData)
		a.Name = "ActiveAction"
		heavyCoolDown = true
		heavyCoolDown = false
	elseif input.KeyCode == Enum.KeyCode.F and not blockCoolDown then
		local a = Instance.new("BoolValue", AliveData)
		a.Name = "ActiveAction"
		
		plr.Character.Humanoid.WalkSpeed = 2
		plr.Character.Humanoid.JumpPower = 3.6
		blockCoolDown = true
		block = true
		
		local anim = char.Humanoid.Animator:LoadAnimation(BlockAnimation)
		anim:Play()
		EntityStateHandler:FireServer()
	end
end)

UIS.InputEnded:Connect(function(input, GPE)
	if GPE or not equipped or equipCoolDown and not AliveData:FindFirstChild("CutScene") then return end
	
	if input.KeyCode == Enum.KeyCode.F then
		block = false
		EntityStateHandler:FireServer()
		if AliveData:FindFirstChild("ActiveAction") then AliveData:FindFirstChild("ActiveAction"):Destroy() end
		--plr.Character.Humanoid.WalkSpeed = 16
		--plr.Character.Humanoid.JumpPower = 50
		
		for i,v in pairs(char.Humanoid.Animator:GetPlayingAnimationTracks()) do
			v:Stop()
		end
		task.wait(.2)
		blockCoolDown = false
	end
	--elseif input.KeyCode == Enum.KeyCode.Z or input.KeyCode == Enum.KeyCode.X or input.KeyCode == Enum.KeyCode.C or input.KeyCode == Enum.KeyCode.V or input.KeyCode == Enum.KeyCode.B
	--	and equipped and not block and not skillCoolDown and not AliveData:FindFirstChild("CutScene") and not AliveData:FindFirstChild("ActiveAction") then
	--	skillCoolDown = true
	--	MeleeServer:InvokeServer(input.KeyCode.Name, {CFrame = plr.Character.HumanoidRootPart.CFrame})
	--	task.wait(4)
	--	skillCoolDown = false
	--end
	local bindSlot = keyMap[input.KeyCode]
	if bindSlot and equipped and not block and not skillCoolDown and not AliveData:FindFirstChild("CutScene") and not AliveData:FindFirstChild("ActiveAction") then
		skillCoolDown = true
		coolDownM1 = true
		local a = MeleeServer:InvokeServer(input.KeyCode.Name, {CFrame = plr.Character.HumanoidRootPart.CFrame})
		print(a)
		if(a == "success") then
			RS.Events.QuestController:FireServer("CompleteObjective", "TutorialQuestLine", "LearnAbility", "Learn", "Ability")
			RS.Events.PlrTutorialHandler:FireServer("Pandora")
			task.wait(.5)
			coolDownM1 = false
			task.wait(2)
			skillCoolDown = false
		else
			coolDownM1 = false
			skillCoolDown = false
		end
	end
end)