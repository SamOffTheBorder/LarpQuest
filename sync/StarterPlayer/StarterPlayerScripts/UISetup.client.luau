local RS = game:GetService("ReplicatedStorage")
local GuiService = game:GetService("GuiService")
local CAS = game:GetService("ContextActionService")

local Events = RS:WaitForChild("Events")
local Modules = RS:WaitForChild("Modules")

-- D-pad input is combat input first in this game (Skill_1..5 are bound to
-- DPadUp/Left/Right/Down in GeneralTool.local.luau). Roblox's default GUI
-- navigation (Tab-style focus-hopping between selectable UI with the D-pad)
-- was silently intercepting DPadUp whenever any GUI element had focus,
-- eating the input before the technique CAS:BindAction ever saw it.
GuiService.GuiNavigationEnabled = false

local CharacterSelectionEvent = RS.Events.CharacterHandler
local FinishedLoading : RemoteEvent = RS.Events.FinishedLoading
local CharacterHandlerEvent = RS.Events.CharacterHandler
local CharacterHandlerBindable = RS.Events.CharacterHandlerBindable

local TopBarPlusModule = require(Modules.TopBarPlus)

--[[

> TopbarPlus was developed by ForeverHD and is actively maintained
thanks to HD Admin.

> You can get in touch with me on Discord via the social link here:
https://create.roblox.com/store/asset/92368439343389/TopbarPlus

> READ_ME is Script with RunContext set to 'Client' meaning you can
store it in ReplicatedStorage and Workspace and it will still run 
like a normal LocalScript. DO NOT PLACE place in StarterPlayerScripts
(because this is a Script with RunContext). You need to create a separate
LocalScript for anything under StarterPlayerScripts. 

> You're welcome to move `Icon` and require it yourself. You can
then delete this folder and READ_ME.

> Icon is a Package for when Roblox (hopefully soon) release
public packages. This for example will enable you to receive
automatic updates, and to compare code easily between changes

> Have feedback? Post it to devforum.roblox.com/t/topbarplus/1017485
which I actively monitor. Enjoy! ~ForeverHD June 2025

--]]

local resetBindable = Instance.new("BindableEvent")
resetBindable.Event:connect(function()
	print("Reset!")
	CharacterHandlerEvent:FireServer("Reset")
end)

while true do
	local success,_ = pcall(function()
		game:GetService("StarterGui"):SetCore("ResetButtonCallback", resetBindable)
	end)

	if success then
		break
	end
	task.wait()
end

local debounce = false

FinishedLoading.OnClientEvent:Connect(function(category)
	print("FinishedLoading reached 1")
	if category == "UI" and debounce == false then
		print("UI FinishedLoading")
		local characterSelection = TopBarPlusModule.new()
		characterSelection:setLabel("Characters")
		characterSelection:setDropdown({
			TopBarPlusModule.new()
				:setLabel("Mad Dog")
				:bindEvent("selected", function()
					if debounce == false then
						debounce = true
						CharacterSelectionEvent:FireServer("Character", "MadDog")
						task.wait(2)
						debounce = false
					end
				end),
			TopBarPlusModule.new()
				:setLabel("Superd Warrior")
				:bindEvent("selected", function()
					if debounce == false then
						debounce = true
						CharacterSelectionEvent:FireServer("Character", "SuperdWarrior")
						task.wait(2)
						debounce = false
					end
					
				end),
			TopBarPlusModule.new()
				:setLabel("Quagmire")
				:bindEvent("selected", function()
					if debounce == false then
						debounce = true
						CharacterSelectionEvent:FireServer("Character", "Quagmire")
						task.wait(2)
						debounce = false
					end
				end),

			TopBarPlusModule.new()
				:setLabel("Fallen Nobel")
				:bindEvent("selected", function()
					CharacterSelectionEvent:FireServer("Character", "FallenNobel")
					end),
			TopBarPlusModule.new()
				:setLabel("Lone Archer")
				:bindEvent("selected", function()
					CharacterSelectionEvent:FireServer("Character", "LoneArcher")
				end),

			TopBarPlusModule.new()
				:setLabel("Water Goddess")
				:bindEvent("selected", function()
					CharacterSelectionEvent:FireServer("Character", "WaterGoddess")
				end),
		})


	end
end)

-- Console character-swap: the TopBarPlus dropdown above is normally reachable
-- via gamepad D-pad + GuiService GUI navigation, but GuiNavigationEnabled is
-- forced off (see comment above) so D-pad can be combat input instead. That
-- leaves console players with no way to open the dropdown at all, so this
-- binds a direct button (bypassing GUI navigation entirely) that cycles to
-- the next unlocked character — same character list/names as the dropdown,
-- server-side already validates unlock state (see CharacterManager.luau's
-- "Character" branch), so an over-eager cycle onto a locked character is a
-- harmless no-op with a "Comment" message back to the player.
local CONSOLE_CHARACTER_CYCLE = {"MadDog", "SuperdWarrior", "Quagmire"}
local consoleCharacterIndex = 1

local function cycleCharacter(actionName, inputState, inputObject)
	if inputState ~= Enum.UserInputState.Begin then return end
	if debounce then return end

	debounce = true
	consoleCharacterIndex = (consoleCharacterIndex % #CONSOLE_CHARACTER_CYCLE) + 1
	CharacterSelectionEvent:FireServer("Character", CONSOLE_CHARACTER_CYCLE[consoleCharacterIndex])
	task.wait(2)
	debounce = false
end

CAS:BindAction("CycleCharacterConsole", cycleCharacter, false, Enum.KeyCode.ButtonR1)

-- Emotes: opens the emote WHEEL (mobile has no key to hold, so this is
-- their only path in) — the wheel's own Customize button still leads to
-- the inventory, so the full flow (wheel -> customize -> inventory) works on mobile too

local settingsIcon = TopBarPlusModule.new()
settingsIcon:setImage("rbxassetid://75431404767047")
settingsIcon:setImageScale(.95)
settingsIcon:bindEvent("selected", function()
	CharacterHandlerBindable:Fire("Settings", true)
end)
settingsIcon:bindEvent("deselected", function()
	CharacterHandlerBindable:Fire("Settings", false)
end)

------------

local EmoteWheelToggle = RS.Events:WaitForChild("CharacterHandlerBindable")

local emotesIcon = TopBarPlusModule.new()
emotesIcon:setImage("rbxassetid://111943654256369")
emotesIcon:setImageScale(1)
emotesIcon:bindEvent("selected", function()
	EmoteWheelToggle:Fire("EmoteWheelGUIHandler", true)
end)
emotesIcon:bindEvent("deselected", function()
	EmoteWheelToggle:Fire("EmoteWheelGUIHandler", false)
end)


--[[
local characterSelection = TopBarPlusModule.new()
characterSelection:setLabel("Characters")
characterSelection:setDropdown({
	TopBarPlusModule.new()
		:setLabel("Mad Dog")
		:bindEvent("selected", function()
			CharacterSelectionEvent:FireServer("Character", "RedMonster")
		end),
	TopBarPlusModule.new()
		:setLabel("Superd Warrior")
		:bindEvent("selected", function()
			CharacterSelectionEvent:FireServer("Character", "SuperdWarrior")
		end),
	TopBarPlusModule.new()
		:setLabel("Quagmire")
		:bindEvent("selected", function()
			CharacterSelectionEvent:FireServer("Character", "Quagmire")
		end),
	
	--TopBarPlusModule.new()
	--	:setLabel("Fallen Nobel")
	--	:bindEvent("selected", function()
	--		CharacterSelectionEvent:FireServer("Character", "FallenNobel")
	--		end),
	--TopBarPlusModule.new()
	--	:setLabel("Lone Archer")
	--	:bindEvent("selected", function()
	--		CharacterSelectionEvent:FireServer("Character", "LoneArcher")
	--	end),
	
	--TopBarPlusModule.new()
	--	:setLabel("Paul Dual Wield")
	--	:bindEvent("selected", function()
	--		CharacterSelectionEvent:FireServer("Character", "PaulDualWield")
	--	end),
})

]]