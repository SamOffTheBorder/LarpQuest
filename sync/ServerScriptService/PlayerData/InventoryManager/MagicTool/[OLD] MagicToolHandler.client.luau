local RS = game:GetService("ReplicatedStorage")
local PhysicsService = game:GetService("PhysicsService")
local UIS = game:GetService("UserInputService")

local player = game.Players.LocalPlayer

local itemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local itemFolder = RS:WaitForChild("Items")
local meleeAnimationsFolder = RS:WaitForChild("Animations").Melee

local Events = RS:WaitForChild("Events")
local InventoryHandler = Events.InventoryHandler
local MeleeCombatServer = Events.CombatServer
local MeleeCombat = Events.CombatClient

local tool = script.Parent
local animateScript = player.Character.Animate
local AliveData = player.Character:WaitForChild("AliveData")
local Animator = player.Character.Humanoid.Animator

local toolSettings = {
	weaponModel = nil,
	stats = nil,
	combo = 1,
	lastHit = 0,
}

local hbPart = Instance.new("Part")
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)

local castingSettings = {
	HB = hbPart,
	Visualize = true,
	Duration = .5,
	Active = false,
	Live = false
}

local States = {
	equipped = false,
	equip = AliveData.Equip,
	faint = false,
	block = false,
}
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
	faintWindow = false
}

local Timing = {
	faint = 2,
}

local originalAnimations = {}

local function initialize()
	print("Child Added: ", tool.Handle)

	toolSettings.weaponModel = tool.Handle
	toolSettings.stats = tool.Handle.Stats
end

initialize()

tool.Equipped:Connect(function()
	InventoryHandler:FireServer("equip", tool.Name)
	States.equipped = true
	CD.equip = true
	for animName, animId in pairs(itemIndex.Index[tool.Name].Animations) do
		print("Anim Name equip: ", animName)
		originalAnimations[animName] = animateScript[animName].AnimationId
		animateScript[animName].AnimationId = itemIndex.Index[tool.Name].Animations[animName]
	end
	States.equip.Value = true
	task.wait(.25)
	CD.equip = false
end)

tool.Unequipped:Connect(function()
	InventoryHandler:FireServer("unequip", tool.Name)
	CD.equip = true
	for animName, animId in pairs(originalAnimations) do
		if animateScript:FindFirstChild(animName) then
			print("Anime Name unequip: ", animName)
			animateScript[animName].AnimationId = animId
		end
	end
	States.equip.Value = false
	originalAnimations = {}
	task.wait(.25)
	CD.equip = false
	States.equipped = false
end)

--==========Initialization Process==========--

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

local function validating()
	return States.equipped and not CD.equip and not CD.debounce and not CD.parried.Value and not CD.stun.Value and not CD.dazed.Value
end

tool.Activated:Connect(function()
	
end)

UIS.InputBegan:Connect(function(input, GPE)
	if GPE then return end
end)

UIS.InputEnded:Connect(function(input, GPE)
	if GPE then return end
end)