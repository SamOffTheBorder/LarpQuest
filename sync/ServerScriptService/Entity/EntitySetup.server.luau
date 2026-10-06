local CollectionService = game:GetService("CollectionService")
local tweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local tweenInfo = TweenInfo.new(0.3, Enum.EasingStyle.Quint, Enum.EasingDirection.InOut)

local damageForColours = 
	{
		[25] = Color3.fromRGB(255, 196, 101),
		[50] = Color3.fromRGB(255, 234, 0),
		[75] = Color3.fromRGB(255, 140, 0),
		[100] = Color3.fromRGB(255, 0, 0),
	}

local RagdollModule = require(game.ServerStorage.Modules.GripCarryRagdollManager)
local Defaults = require(game.ServerScriptService.PlayerData.PlayerJoin.Defaults)

local ragdollDataBase = {}

-- GetTagged/GetInstanceAddedSignal see the whole DataModel, not just
-- workspace — respawn templates parked in ServerStorage (e.g. Assets/
-- Training Dummy) carry "HumanoidEntity" too so Clone() preserves it, which
-- means untagged filtering here also has to exclude the template itself:
-- running setUp/Defaults.SetUp against it (regen loops, ragdoll listeners)
-- leaves it in a one-time-initialized state that every future clone then
-- inherits instead of a fresh default.
CollectionService:GetInstanceAddedSignal("HumanoidEntity"):Connect(function(Character)
	if Character:IsDescendantOf(Workspace) then
		RagdollModule.setUp(Character)
	end
end)

for _, Character in ipairs(CollectionService:GetTagged("HumanoidEntity")) do
	if Character:IsDescendantOf(Workspace) then
		RagdollModule.setUp(Character)
		Defaults.SetUp(Character)
	end
	
	--Damage Indicator [Not Mine]
	--[[
	local humanoid = Character:WaitForChild("Humanoid")
	local currentHealth = humanoid.Health

	humanoid.HealthChanged:Connect(function(health)

		if health < currentHealth and humanoid:GetState() ~= Enum.HumanoidStateType.Dead then

			local healthLost = math.floor(currentHealth - health)


			local damageIndicatorGui = Instance.new("BillboardGui")
			damageIndicatorGui.AlwaysOnTop = true

			damageIndicatorGui.Size = UDim2.new(1.5, 0, 1.5, 0)

			local offsetX = math.random(-10, 10)/10
			local offsetY = math.random(-10, 10)/10
			local offsetZ = math.random(-10, 10)/10
			damageIndicatorGui.StudsOffset = Vector3.new(offsetX, offsetY, offsetZ)

			local damageIndicatorLabel = Instance.new("TextLabel")

			damageIndicatorLabel.AnchorPoint = Vector2.new(0.5, 0.5)
			damageIndicatorLabel.Position = UDim2.new(0.5, 0, 0.5, 0)

			damageIndicatorLabel.TextScaled = true
			damageIndicatorLabel.BackgroundTransparency = 1
			damageIndicatorLabel.Font = Enum.Font.GothamBlack

			damageIndicatorLabel.Text = healthLost

			damageIndicatorLabel.Size = UDim2.new(0, 0, 0, 0)

			for damage, colour in pairs(damageForColours) do

				if healthLost <= damage then 

					damageIndicatorLabel.TextColor3 = colour
					damage = 100
				end
			end

			damageIndicatorLabel.Parent = damageIndicatorGui

			damageIndicatorGui.Parent = Character.HumanoidRootPart

			damageIndicatorLabel:TweenSize(UDim2.new(1, 0, 1, 0), "InOut", "Quint", 0.3)


			wait(0.3)

			local guiUpTween = tweenService:Create(damageIndicatorGui, tweenInfo, {StudsOffset = damageIndicatorGui.StudsOffset + Vector3.new(0, 1, 0)})

			local textFadeTween = tweenService:Create(damageIndicatorLabel, tweenInfo, {TextTransparency = 1})

			guiUpTween:Play()
			textFadeTween:Play()

			game:GetService("Debris"):AddItem(damageIndicatorGui, 0.3)
		end

		currentHealth = humanoid.Health
	end)
	]]
end
