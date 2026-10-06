local RS = game:GetService("ReplicatedStorage")
local CharacterHandlerEvent = RS.Events.CharacterHandler

local Animation : Animation = Instance.new("Animation")
Animation.AnimationId = "rbxassetid://134067515218816" --134067515218816 --127206686727405

local character = script.Parent

character.Humanoid.Animator:LoadAnimation(Animation):Play()

-- ^ Animations ^ --

local ProximityPrompt : ProximityPrompt = script.Parent.ProximityPrompt

ProximityPrompt.Triggered:Connect(function(player)
	--player.PlayerGui.ShopKeepUI.Enabled = true
	ProximityPrompt.Enabled = false
	CharacterHandlerEvent:FireClient(player, "ShopKeep", true)
end)

CharacterHandlerEvent.OnServerEvent:Connect(function(player, data)
	if data == "Proximity_Button" then
		ProximityPrompt.Enabled = true
	end
end)