local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local DevConsoleServerFunction = RS:WaitForChild("Events"):WaitForChild("DevConsole")
local DevConsoleGUI = script.Parent
local ScrollingFrame = DevConsoleGUI.Console.ScrollingFrame

-- Helper function: Now returns the Player Object AND the string to display
local function GetPlayerFromPartialName(partialName)
	local lowerPartial = partialName:lower() 

	for _, p in pairs(Players:GetPlayers()) do
		local lowerName = p.Name:lower()
		local lowerDisplay = p.DisplayName:lower()

		-- If typing the real Username
		if lowerName:sub(1, #lowerPartial) == lowerPartial then
			return p, p.Name 
			-- If typing the Display Name
		elseif lowerDisplay:sub(1, #lowerPartial) == lowerPartial then
			return p, p.DisplayName 
		end
	end
	return nil, nil
end

-- Handle Password Access
DevConsoleGUI.AccessTextBox.FocusLost:Connect(function(enterPressed)
	if enterPressed then
		local response = DevConsoleServerFunction:InvokeServer("Access", DevConsoleGUI.AccessTextBox.Text)
		if response == "Access Granted" then
			DevConsoleGUI.Console.Visible = true
			DevConsoleGUI.AccessTextBox.Visible = false
		end
	end
end)

-- Loop through all Command Frames
for _, frame in pairs(ScrollingFrame:GetChildren()) do
	if frame:IsA("Frame") then
		local textBox = frame:FindFirstChildOfClass("TextBox")
		local button = frame:FindFirstChildOfClass("TextButton")

		local suggestionBox = frame:FindFirstChild("AutoFillSuggestion", true)

		if textBox then
			-- 1. LIVE AUTO-FILL (Visuals)
			-- 1. LIVE AUTO-FILL (Using RichText for clean alignment)
			textBox:GetPropertyChangedSignal("Text"):Connect(function()
				if not suggestionBox then return end

				if textBox.Text == "" then 
					suggestionBox.Text = "Enter Name"
					return 
				end

				local isPlayerCommand = frame.Name:find("Kill") or frame.Name:find("Teleport") or frame.Name:find("Ragdoll")
				if isPlayerCommand then
					local playerObj, matchedString = GetPlayerFromPartialName(textBox.Text)

					if playerObj then
						-- Turn on RichText just in case it wasn't set in properties
						suggestionBox.RichText = true 

						-- Figure out how many letters the user has typed
						local typedLength = #textBox.Text
						-- Split the matched name into the "typed" part and the "rest" of the name
						local typedPart = string.sub(matchedString, 1, typedLength)
						local untypedPart = string.sub(matchedString, typedLength + 1)

						-- Make the part they already typed completely transparent!
						local finalSuggestion = '<font transparency="1">' .. typedPart .. '</font>' .. untypedPart

						-- Bonus: If they typed a Display Name, show the real Username next to it in dark grey
						if matchedString == playerObj.DisplayName and playerObj.Name ~= playerObj.DisplayName then
							finalSuggestion = finalSuggestion .. ' <font color="#888888">(@' .. playerObj.Name .. ')</font>'
						end

						suggestionBox.Text = finalSuggestion
					else
						suggestionBox.RichText = false
						suggestionBox.Text = "No player found"
					end
				else
					suggestionBox.Text = "" 
				end
			end)

			-- 2. EXECUTING THE COMMAND (Pressing Enter)
			textBox.FocusLost:Connect(function(enterPressed)
				if not enterPressed or textBox.Text == "" then return end

				local finalInput = textBox.Text
				local isPlayerCommand = frame.Name:find("Kill") or frame.Name:find("Teleport") or frame.Name:find("Ragdoll")

				if isPlayerCommand then
					local playerObj = GetPlayerFromPartialName(textBox.Text)
					if playerObj then
						-- ALWAYS send the real Username to the server
						finalInput = playerObj.Name 
						textBox.Text = playerObj.Name 
						if suggestionBox then suggestionBox.Text = "" end
					else
						textBox.Text = ""
						if suggestionBox then suggestionBox.Text = "Player not found!" end
						return
					end
				end

				-- Send the command to the server
				DevConsoleServerFunction:InvokeServer(frame.TextLabel.Text, finalInput)

				-- Clear text after a short delay
				task.wait(0.5)
				textBox.Text = "" 
				if suggestionBox then suggestionBox.Text = "Enter Name" end
			end)

		elseif button then
			button.MouseButton1Click:Connect(function()
				DevConsoleServerFunction:InvokeServer(frame.TextLabel.Text, "BUTTON")
			end)
		end
	end
end