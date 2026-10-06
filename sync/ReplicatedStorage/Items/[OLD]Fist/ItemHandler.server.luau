local prox = script.Parent.ProximityPrompt
local InvManager = require(game.ServerScriptService.InventoryHandler.InventoryManager)

prox.Triggered:Connect(function(player)
	InvManager.AddItem(player, script.Parent.Name)
	script.Parent:Destroy()
end)