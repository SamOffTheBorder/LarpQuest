local UIS = game:GetService("UserInputService")
local player = game.Players.LocalPlayer

local isShiftDown = false
local activeGUI = false
local devConsole = script.DevConsole:Clone() -- Since this script is a child of the GUI

function toggleUI()	
	activeGUI = not activeGUI
	devConsole.Enabled = activeGUI
	devConsole.Parent = player.PlayerGui
	-- Reset the Access screen when opening
	if activeGUI then
		--devConsole.Console.Visible = false
		devConsole.AccessTextBox.Visible = true
		devConsole.AccessTextBox.Text = ""
	end
end

UIS.InputBegan:Connect(function(input, GPE)
	if GPE then return end
	if input.KeyCode == Enum.KeyCode.LeftControl then isShiftDown = true end

	if isShiftDown and input.KeyCode == Enum.KeyCode.Period then
		toggleUI()
	end
end)

UIS.InputEnded:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.LeftControl then isShiftDown = false end
end)