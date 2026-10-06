local SSS = game:GetService("ServerScriptService")

local InventoryManager = require(SSS.PlayerData.InventoryManager)

local ProximityPromt = script.Parent.ProximityPrompt

local flag : boolean = false


ProximityPromt.Triggered:Connect(function(player)
	local AnimateScript : Animation = player.Character.Animate
	print("Prompted")
	print(player.Character:GetChildren())
	InventoryManager.addItem(player, "Phoenix Elegant Dragon Sword", false)
end)