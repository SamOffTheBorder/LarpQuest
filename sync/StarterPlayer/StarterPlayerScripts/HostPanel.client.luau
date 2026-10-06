-- Private-server host control panel (private-servers change, design.md
-- Decision 8). Entirely Luau-authored (Instance.new), not Studio-built —
-- mirrors SettingsUI's row visuals/tween values from UIHandler.local.luau
-- (createToggle/createSlider) but builds its own hierarchy from scratch since
-- no HostPanelUI ScreenGui exists in Studio to wire up.

local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local UIS = game:GetService("UserInputService")
local Players = game:GetService("Players")
local Teams = game:GetService("Teams")

local player = Players.LocalPlayer
local PlayerGui = player:WaitForChild("PlayerGui")

local ShopHandler : RemoteFunction = RS.Events:WaitForChild("ShopHandler")
local CharacterHandlerEvent : RemoteEvent = RS.Events:WaitForChild("CharacterHandler")
local CharacterHandlerBindable : BindableEvent = RS.Events:WaitForChild("CharacterHandlerBindable")

-- On a public server the panel still builds, but stays fully hidden unless the
-- server says this player has access — which, off a private server, only
-- happens for a developer who has entered the dev-console passcode (see
-- Server/DevAccess.luau + HostPermissions.IsDevHost). The one "Am I Host" call
-- below is the only traffic a normal public-server player ever generates; the
-- 30s poll is private-server-only (see the polling block at the bottom).

-- Same TopbarPlus module UISetup.local.luau's settingsIcon/emotesIcon already
-- use — matching that existing pattern rather than a bespoke corner button.
local TopBarPlusModule = require(RS.Modules.TopBarPlus)

local SETTING_ON_COLOR = Color3.fromRGB(86, 255, 83)
local SETTING_OFF_COLOR = Color3.fromRGB(255, 75, 78)
local SETTING_TWEENINFO = TweenInfo.new(0.18, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
local LOCKED_TRANSPARENCY = 0.6

--========== vv ScreenGui + panel shell vv ==========--

local screenGui = Instance.new("ScreenGui")
screenGui.Name = "HostPanelUI"
screenGui.ResetOnSpawn = false
screenGui.Enabled = false
screenGui.DisplayOrder = 40
screenGui.Parent = PlayerGui

local main = Instance.new("Frame")
main.Name = "Main"
main.AnchorPoint = Vector2.new(0.5, 0.5)
main.Position = UDim2.new(0.5, 0, 0.5, 0)
main.Size = UDim2.new(0, 420, 0, 560)
main.BackgroundColor3 = Color3.fromRGB(24, 24, 28)
main.BorderSizePixel = 0
main.Parent = screenGui

local mainCorner = Instance.new("UICorner")
mainCorner.CornerRadius = UDim.new(0, 12)
mainCorner.Parent = main

local mainStroke = Instance.new("UIStroke")
mainStroke.Color = Color3.fromRGB(80, 80, 90)
mainStroke.Thickness = 1.5
mainStroke.Parent = main

local titleLabel = Instance.new("TextLabel")
titleLabel.Name = "Title"
titleLabel.BackgroundTransparency = 1
titleLabel.Size = UDim2.new(1, -40, 0, 40)
titleLabel.Position = UDim2.new(0, 12, 0, 4)
titleLabel.Font = Enum.Font.GothamBold
titleLabel.TextSize = 20
titleLabel.TextColor3 = Color3.fromRGB(255, 255, 255)
titleLabel.TextXAlignment = Enum.TextXAlignment.Left
titleLabel.Text = "Host Panel"
titleLabel.Parent = main

local closeButton = Instance.new("TextButton")
closeButton.Name = "CloseButton"
closeButton.AnchorPoint = Vector2.new(1, 0)
closeButton.Position = UDim2.new(1, -10, 0, 10)
closeButton.Size = UDim2.new(0, 28, 0, 28)
closeButton.BackgroundColor3 = Color3.fromRGB(50, 50, 56)
closeButton.Font = Enum.Font.GothamBold
closeButton.TextSize = 16
closeButton.TextColor3 = Color3.fromRGB(255, 255, 255)
closeButton.Text = "X"
closeButton.Parent = main

local closeButtonCorner = Instance.new("UICorner")
closeButtonCorner.CornerRadius = UDim.new(0, 6)
closeButtonCorner.Parent = closeButton

local scroller = Instance.new("ScrollingFrame")
scroller.Name = "RowScroller"
scroller.Position = UDim2.new(0, 10, 0, 48)
scroller.Size = UDim2.new(1, -20, 1, -58)
scroller.BackgroundTransparency = 1
scroller.BorderSizePixel = 0
scroller.ScrollBarThickness = 6
scroller.CanvasSize = UDim2.new(0, 0, 0, 0) -- grown by UIListLayout below
scroller.AutomaticCanvasSize = Enum.AutomaticSize.Y
scroller.Parent = main

local listLayout = Instance.new("UIListLayout")
listLayout.SortOrder = Enum.SortOrder.LayoutOrder
listLayout.Padding = UDim.new(0, 6)
listLayout.Parent = scroller

--========== ^^ ScreenGui + panel shell ^^ ==========--
--========== vv Row builders vv ==========--

local rowOrder = 0
local function nextOrder()
	rowOrder += 1
	return rowOrder
end

-- Section header row: not a control, just a labeled divider between Free/PS+.
local function createSectionHeader(text: string): Frame
	local row = Instance.new("Frame")
	row.Name = "SectionHeader"
	row.BackgroundTransparency = 1
	row.Size = UDim2.new(1, 0, 0, 26)
	row.LayoutOrder = nextOrder()
	row.Parent = scroller

	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.new(1, 0, 1, 0)
	label.Font = Enum.Font.GothamBold
	label.TextSize = 15
	label.TextColor3 = Color3.fromRGB(255, 210, 90)
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.Text = text
	label.Parent = row

	return row
end

-- Builds the shared row shell every control type sits inside:
-- Frame > [TextLabel name] + ScrollerBG > ScrollerUpper > TextButton
-- matching the hierarchy createToggle/createSlider expect in UIHandler.
local function createRowShell(labelText: string): (Frame, Frame, Frame, TextButton)
	local row = Instance.new("Frame")
	row.Name = labelText
	row.BackgroundTransparency = 1
	row.Size = UDim2.new(1, 0, 0, 36)
	row.LayoutOrder = nextOrder()
	row.Parent = scroller

	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.BackgroundTransparency = 1
	label.Size = UDim2.new(0.55, 0, 1, 0)
	label.Font = Enum.Font.Gotham
	label.TextSize = 14
	label.TextColor3 = Color3.fromRGB(230, 230, 230)
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.Text = labelText
	label.Parent = row

	local scrollerBG = Instance.new("Frame")
	scrollerBG.Name = "ScrollerBG"
	scrollerBG.AnchorPoint = Vector2.new(1, 0.5)
	scrollerBG.Position = UDim2.new(1, 0, 0.5, 0)
	scrollerBG.Size = UDim2.new(0.42, 0, 0, 24)
	scrollerBG.BackgroundColor3 = Color3.fromRGB(40, 40, 46)
	scrollerBG.BorderSizePixel = 0
	scrollerBG.ClipsDescendants = true
	scrollerBG.Parent = row

	local scrollerBGCorner = Instance.new("UICorner")
	scrollerBGCorner.CornerRadius = UDim.new(0, 6)
	scrollerBGCorner.Parent = scrollerBG

	local scrollerUpper = Instance.new("Frame")
	scrollerUpper.Name = "ScrollerUpper"
	scrollerUpper.Size = UDim2.new(1, 0, 1, 0)
	scrollerUpper.BackgroundColor3 = SETTING_OFF_COLOR
	scrollerUpper.BorderSizePixel = 0
	scrollerUpper.Parent = scrollerBG

	local scrollerUpperCorner = Instance.new("UICorner")
	scrollerUpperCorner.CornerRadius = UDim.new(0, 6)
	scrollerUpperCorner.Parent = scrollerUpper

	local button = Instance.new("TextButton")
	button.Name = "TextButton"
	button.Size = UDim2.new(1, 0, 1, 0)
	button.BackgroundTransparency = 1
	button.Text = ""
	button.Parent = scrollerUpper

	return row, scrollerBG, scrollerUpper, button
end

-- Same visual/tween behavior as UIHandler.local.luau's createToggle, adapted
-- to the row shell built above instead of a Studio-prebuilt one. Returns a
-- `sync(value)` function alongside the row so callers can resync the visual
-- state to a live server value fetched after construction (e.g. on panel
-- open), instead of being stuck showing whatever startValue was passed in
-- at build time regardless of what actually changed server-side since.
local function createToggle(labelText: string, startValue: boolean, onChanged: (boolean) -> ()): (Frame, (boolean) -> ())
	local row, scrollerBG, scrollerUpper, button = createRowShell(labelText)
	scrollerUpper.Size = UDim2.new(1, 0, 1, 0)

	local state = startValue
	local flag = false

	local function applyVisual(instant: boolean?)
		local targetColor = state and SETTING_ON_COLOR or SETTING_OFF_COLOR
		if instant then
			scrollerUpper.BackgroundColor3 = targetColor
		else
			TS:Create(scrollerUpper, SETTING_TWEENINFO, {BackgroundColor3 = targetColor}):Play()
		end
	end

	button.Activated:Connect(function()
		if flag or not row:GetAttribute("Interactive") then return end
		flag = true
		state = not state
		applyVisual(false)
		onChanged(state)
		task.delay(SETTING_TWEENINFO.Time, function()
			flag = false
		end)
	end)

	row:SetAttribute("Interactive", true)
	applyVisual(true)

	local function sync(value: boolean)
		state = value
		applyVisual(true)
	end

	return row, sync
end

-- Same 0-1 drag-slider behavior as UIHandler's createSlider, plus a numeric
-- readout and step snapping. Also returns a `sync(value)` resync function —
-- see createToggle's comment above.
--
-- `step` snaps the value to fixed intervals (0.1 for the multiplier sliders) so
-- a host can reliably land on a round number like 2.0 instead of 1.97 — dragging
-- a ~170px bar across a 0.25-10 range otherwise makes exact values luck. The
-- snapped value is what gets displayed AND what gets sent to the server, so the
-- readout can never disagree with the real setting.
local function createSlider(labelText: string, startValue: number, minValue: number, maxValue: number, onChanged: (number) -> (), step: number?): (Frame, (number) -> ())
	local row, scrollerBG, scrollerUpper, button = createRowShell(labelText)
	local sliding = false

	-- Overlaid on the bar rather than given its own column: the row's label
	-- already takes 55% and the bar 42%, so there's no horizontal space left for
	-- a separate readout without shrinking the drag target.
	local valueLabel = Instance.new("TextLabel")
	valueLabel.Name = "ValueLabel"
	valueLabel.BackgroundTransparency = 1
	valueLabel.Size = UDim2.new(1, 0, 1, 0)
	valueLabel.Font = Enum.Font.GothamBold
	valueLabel.TextSize = 12
	valueLabel.TextColor3 = Color3.fromRGB(255, 255, 255)
	valueLabel.TextStrokeTransparency = 0.6 -- keeps it legible over both bar colors
	valueLabel.ZIndex = 3
	valueLabel.Parent = scrollerBG

	local function snap(value: number): number
		if step then
			value = math.floor(value / step + 0.5) * step
		end
		return math.clamp(value, minValue, maxValue)
	end

	local function percentFromValue(value: number): number
		return math.clamp((value - minValue) / (maxValue - minValue), 0, 1)
	end

	local function applyValue(value: number)
		scrollerUpper.Size = UDim2.new(percentFromValue(value), 0, 1, 0)
		-- %.1f matches the 0.1 step; a stepless slider would show more noise than
		-- it's worth here since both current sliders use a step.
		valueLabel.Text = string.format("%.1f", value)
	end

	local function updateFromInput(inputPosition: Vector3)
		if not row:GetAttribute("Interactive") then return end
		local percent = math.clamp((inputPosition.X - scrollerBG.AbsolutePosition.X) / scrollerBG.AbsoluteSize.X, 0, 1)
		local value = snap(minValue + percent * (maxValue - minValue))
		applyValue(value)
		onChanged(value)
	end

	button.InputBegan:Connect(function(input)
		if not row:GetAttribute("Interactive") then return end
		if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
			sliding = true
			updateFromInput(input.Position)
		end
	end)

	UIS.InputChanged:Connect(function(input)
		if not sliding then return end
		if input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch then
			updateFromInput(input.Position)
		end
	end)

	UIS.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
			sliding = false
		end
	end)

	row:SetAttribute("Interactive", true)
	applyValue(snap(startValue))

	-- Snap on the way in too: a value loaded from a preset (or set before this
	-- step existed) can sit off-step, and showing "1.9" for a real 1.87 would
	-- make the readout quietly wrong.
	local function sync(value: number)
		applyValue(snap(value))
	end

	return row, sync
end

-- A plain action button (Kill, Heal, Ragdoll All, etc.) — no on/off state,
-- just fires onActivated once per click.
local function createButton(labelText: string, buttonText: string, onActivated: () -> ())
	local row, scrollerBG, scrollerUpper, button = createRowShell(labelText)
	scrollerUpper.BackgroundColor3 = Color3.fromRGB(60, 100, 200)
	button.Text = buttonText
	button.Font = Enum.Font.GothamBold
	button.TextSize = 13
	button.TextColor3 = Color3.fromRGB(255, 255, 255)

	button.Activated:Connect(function()
		if not row:GetAttribute("Interactive") then return end
		onActivated()
	end)

	row:SetAttribute("Interactive", true)
	return row
end

-- A single-line text input + send button (Announcement, Music ID, presets).
local function createTextInput(labelText: string, buttonText: string, onSubmit: (string) -> ())
	local row = Instance.new("Frame")
	row.Name = labelText
	row.BackgroundTransparency = 1
	row.Size = UDim2.new(1, 0, 0, 36)
	row.LayoutOrder = nextOrder()
	row.Parent = scroller

	local textBox = Instance.new("TextBox")
	textBox.Name = "Input"
	textBox.Size = UDim2.new(0.65, -6, 1, 0)
	textBox.BackgroundColor3 = Color3.fromRGB(40, 40, 46)
	textBox.BorderSizePixel = 0
	textBox.Font = Enum.Font.Gotham
	textBox.TextSize = 13
	textBox.TextColor3 = Color3.fromRGB(230, 230, 230)
	textBox.PlaceholderText = labelText
	textBox.ClearTextOnFocus = false
	textBox.Text = ""
	textBox.Parent = row

	local inputCorner = Instance.new("UICorner")
	inputCorner.CornerRadius = UDim.new(0, 6)
	inputCorner.Parent = textBox

	local sendButton = Instance.new("TextButton")
	sendButton.Name = "Send"
	sendButton.AnchorPoint = Vector2.new(1, 0.5)
	sendButton.Position = UDim2.new(1, 0, 0.5, 0)
	sendButton.Size = UDim2.new(0.32, 0, 1, 0)
	sendButton.BackgroundColor3 = Color3.fromRGB(60, 100, 200)
	sendButton.Font = Enum.Font.GothamBold
	sendButton.TextSize = 13
	sendButton.TextColor3 = Color3.fromRGB(255, 255, 255)
	sendButton.Text = buttonText
	sendButton.Parent = row

	local sendCorner = Instance.new("UICorner")
	sendCorner.CornerRadius = UDim.new(0, 6)
	sendCorner.Parent = sendButton

	sendButton.Activated:Connect(function()
		if not row:GetAttribute("Interactive") then return end
		if textBox.Text ~= "" then
			onSubmit(textBox.Text)
		end
	end)

	row:SetAttribute("Interactive", true)
	return row
end

-- Locks a row visually (dimmed, non-interactive) for PS+-gated controls when
-- the server doesn't have PS+ — shown, not hidden, so a non-PS+ host still
-- sees what they're missing (design.md Decision 8).
local function setRowLocked(row: Frame, locked: boolean)
	row:SetAttribute("Interactive", not locked)
	row.BackgroundTransparency = locked and (1 - LOCKED_TRANSPARENCY) or 1
end

--========== ^^ Row builders ^^ ==========--
--========== vv Row wiring vv ==========--

local function invoke(msg: string, data: any?)
	local ok, result = pcall(function()
		return ShopHandler:InvokeServer(msg, data)
	end)
	return ok and result or {Success = false}
end

createSectionHeader("Free")

-- The server clamps damage to 0.25-10, but 0.25 isn't on a 0.1 step, so the
-- lowest value reachable from this slider is 0.3. Deliberate: consistent round
-- stops are worth more than the bottom 0.05 of the range, and the server still
-- accepts 0.25 if anything ever sends it directly.
local _, syncDamageMultiplier = createSlider("Damage Multiplier", 1, 0.25, 10, function(value)
	invoke("Host: Set Damage Multiplier", value)
end, 0.1)

local _, syncSpeedMultiplier = createSlider("Speed Multiplier", 1, 0.5, 3, function(value)
	invoke("Host: Set Speed Multiplier", value)
end, 0.1)

createButton("Ragdoll All", "Ragdoll", function()
	invoke("Host: Ragdoll All")
end)

createButton("Kill All", "Kill", function()
	invoke("Host: Kill")
end)

createButton("Heal All", "Heal", function()
	invoke("Host: Heal")
end)

createButton("Teleport To Me", "Pull All", function()
	-- task.spawn per player so one slow round-trip doesn't hold up the rest —
	-- InvokeServer yields the calling thread, and a sequential loop here would
	-- delay each subsequent player's teleport by every prior call's latency.
	for _, otherPlayer in ipairs(Players:GetPlayers()) do
		if otherPlayer ~= player then
			task.spawn(invoke, "Host: Teleport", {Mode = "ToHost", Player = otherPlayer})
		end
	end
end)

-- No server-tracked state to sync back to (noclip isn't stored in
-- ServerSettings, it's applied directly per-toggle) — plain createToggle.
createToggle("Noclip (Me)", false, function(state)
	invoke("Host: Set Noclip", state)
end)

createToggle("God Mode (Me)", false, function(state)
	invoke("Host: Set God Mode", {Enabled = state})
end)

local _, syncRoundTimer = createToggle("Round Timer", false, function(state)
	invoke("Host: Set Round Timer", state)
end)

-- Defaults ON to match ServerSettings.CombatPadsEnabled — the toggle turns the
-- Map/CombatPads mode pads OFF, it isn't needed to make them work normally.
local _, syncCombatPads = createToggle("Combat Pads", true, function(state)
	invoke("Host: Set Combat Pads", state)
end)

createTextInput("Announcement", "Send", function(text)
	invoke("Host: Announcement", text)
end)

local weatherRow = Instance.new("Frame")
weatherRow.Name = "Weather"
weatherRow.BackgroundTransparency = 1
weatherRow.Size = UDim2.new(1, 0, 0, 36)
weatherRow.LayoutOrder = nextOrder()
weatherRow.Parent = scroller

local weatherLabel = Instance.new("TextLabel")
weatherLabel.BackgroundTransparency = 1
weatherLabel.Size = UDim2.new(0.4, 0, 1, 0)
weatherLabel.Font = Enum.Font.Gotham
weatherLabel.TextSize = 14
weatherLabel.TextColor3 = Color3.fromRGB(230, 230, 230)
weatherLabel.TextXAlignment = Enum.TextXAlignment.Left
weatherLabel.Text = "Weather"
weatherLabel.Parent = weatherRow

local function createWeatherButton(text: string, preset: string?, offset: number)
	local button = Instance.new("TextButton")
	button.AnchorPoint = Vector2.new(1, 0.5)
	button.Position = UDim2.new(1, -offset, 0.5, 0)
	button.Size = UDim2.new(0, 60, 0, 24)
	button.BackgroundColor3 = Color3.fromRGB(60, 100, 200)
	button.Font = Enum.Font.GothamBold
	button.TextSize = 12
	button.TextColor3 = Color3.fromRGB(255, 255, 255)
	button.Text = text
	button.Parent = weatherRow

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 6)
	corner.Parent = button

	button.Activated:Connect(function()
		invoke("Host: Set Weather", preset)
	end)
end

createWeatherButton("Off", nil, 0)
createWeatherButton("Fog", "Fog", 66)
createWeatherButton("Snow", "Snow", 132)
createWeatherButton("Rain", "Rain", 198)

createSectionHeader("PS+")

local psPlusRows = {}

-- Auto-named ("Team 1", "Team 2", ...) rather than a full create/rename/color
-- sub-panel — that's a larger UI task than this pass covers.
psPlusRows[#psPlusRows + 1] = createButton("Create Team", "Add Team", function()
	invoke("Host: Create Team", "Team " .. tostring(#Teams:GetTeams() + 1))
end)

local gravityRow, syncGravity = createSlider("Gravity", 196.2, 10, 300, function(value)
	invoke("Host: Set Gravity", value)
end)
psPlusRows[#psPlusRows + 1] = gravityRow

local friendlyFireRow, syncFriendlyFire = createToggle("Friendly Fire Disabled", false, function(state)
	invoke("Host: Set Friendly Fire", state)
end)
psPlusRows[#psPlusRows + 1] = friendlyFireRow

local noKnockbackRow, syncNoKnockback = createToggle("No Knockback", false, function(state)
	invoke("Host: Set No Knockback", state)
end)
psPlusRows[#psPlusRows + 1] = noKnockbackRow

local infiniteCooldownsRow, syncInfiniteCooldowns = createToggle("Infinite Cooldowns", false, function(state)
	invoke("Host: Set Infinite Cooldowns", state)
end)
psPlusRows[#psPlusRows + 1] = infiniteCooldownsRow

psPlusRows[#psPlusRows + 1] = createTextInput("Music ID", "Set", function(text)
	invoke("Host: Set Music Id", text)
end)

psPlusRows[#psPlusRows + 1] = createTextInput("Save Preset", "Save", function(text)
	invoke("Host: Save Preset", text)
end)

psPlusRows[#psPlusRows + 1] = createTextInput("Load Preset", "Load", function(text)
	invoke("Host: Load Preset", text)
end)

local roundBasedRow, syncRoundBased = createToggle("Round-Based Mode", false, function(state)
	invoke("Host: Set Round Based", state)
end)
psPlusRows[#psPlusRows + 1] = roundBasedRow

local autoRestartRow, syncAutoRestart = createToggle("Auto-Restart", false, function(state)
	invoke("Host: Set Auto Restart", state)
end)
psPlusRows[#psPlusRows + 1] = autoRestartRow

-- Victory condition: a two-way mode picker rather than a toggle, since the two
-- types aren't opposites. The kill target only applies to FirstToKills, so it's
-- kept as its own input row rather than crowding the picker.
local victoryRow = Instance.new("Frame")
victoryRow.Name = "VictoryCondition"
victoryRow.BackgroundTransparency = 1
victoryRow.Size = UDim2.new(1, 0, 0, 36)
victoryRow.LayoutOrder = nextOrder()
victoryRow.Parent = scroller

local victoryLabel = Instance.new("TextLabel")
victoryLabel.BackgroundTransparency = 1
victoryLabel.Size = UDim2.new(0.4, 0, 1, 0)
victoryLabel.Font = Enum.Font.Gotham
victoryLabel.TextSize = 14
victoryLabel.TextColor3 = Color3.fromRGB(230, 230, 230)
victoryLabel.TextXAlignment = Enum.TextXAlignment.Left
victoryLabel.Text = "Victory"
victoryLabel.Parent = victoryRow

-- Held so syncVictoryCondition can repaint the selected button on panel open.
local victoryButtons = {}
local killTarget = 10

local function paintVictoryButtons(selectedType: string?)
	for conditionType, button in pairs(victoryButtons) do
		button.BackgroundColor3 = conditionType == selectedType
			and Color3.fromRGB(70, 160, 90)
			or Color3.fromRGB(60, 100, 200)
	end
end

local function createVictoryButton(text: string, conditionType: string, offset: number)
	local button = Instance.new("TextButton")
	button.AnchorPoint = Vector2.new(1, 0.5)
	button.Position = UDim2.new(1, -offset, 0.5, 0)
	button.Size = UDim2.new(0, 90, 0, 24)
	button.BackgroundColor3 = Color3.fromRGB(60, 100, 200)
	button.Font = Enum.Font.GothamBold
	button.TextSize = 11
	button.TextColor3 = Color3.fromRGB(255, 255, 255)
	button.Text = text
	button.Parent = victoryRow

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 6)
	corner.Parent = button

	button.Activated:Connect(function()
		if not victoryRow:GetAttribute("Interactive") then return end
		local result = invoke("Host: Set Victory Condition", {Type = conditionType, Value = killTarget})
		if result.Success then
			paintVictoryButtons(conditionType)
		end
	end)

	victoryButtons[conditionType] = button
end

createVictoryButton("Last Standing", "LastManStanding", 0)
createVictoryButton("First to Kills", "FirstToKills", 96)

victoryRow:SetAttribute("Interactive", true)
psPlusRows[#psPlusRows + 1] = victoryRow

psPlusRows[#psPlusRows + 1] = createTextInput("Kill Target", "Set", function(text)
	local value = tonumber(text)
	if not value then return end
	killTarget = value
	-- Re-send as FirstToKills: setting a kill target only means anything for
	-- that mode, so this doubles as selecting it.
	local result = invoke("Host: Set Victory Condition", {Type = "FirstToKills", Value = value})
	if result.Success then
		paintVictoryButtons("FirstToKills")
		if result.Value then killTarget = result.Value end
	end
end)

local function syncVictoryCondition(condition)
	if not condition then
		paintVictoryButtons(nil)
		return
	end
	paintVictoryButtons(condition.Type)
	if condition.Value then killTarget = condition.Value end
end

--========== vv Team management vv ==========--

psPlusRows[#psPlusRows + 1] = createButton("Auto-Balance Teams", "Balance", function()
	invoke("Host: Auto Balance Teams")
end)

psPlusRows[#psPlusRows + 1] = createTextInput("Remove Team", "Remove", function(text)
	invoke("Host: Remove Team", text)
end)

-- Assign: "<player> <team>" in one box, or just "<player>" to unassign. A pair
-- of dropdowns would be better, but Roblox has no native dropdown and building
-- two scrolling pickers is a bigger UI task than this pass covers — noted in
-- tasks.md as the intended follow-up.
psPlusRows[#psPlusRows + 1] = createTextInput("Assign (player team)", "Assign", function(text)
	local playerName, teamName = text:match("^(%S+)%s*(.*)$")
	if not playerName then return end

	local target = nil
	for _, otherPlayer in ipairs(Players:GetPlayers()) do
		if otherPlayer.Name:lower() == playerName:lower() then
			target = otherPlayer
			break
		end
	end
	if not target then return end

	invoke("Host: Assign Team", {
		Player = target,
		TeamName = (teamName ~= "" and teamName or nil),
	})
end)

--========== ^^ Team management ^^ ==========--
--========== ^^ Row wiring ^^ ==========--
--========== vv Entry point + open/close vv ==========--

-- Default placeholder icon (same rbxassetid:// scheme as settingsIcon/
-- emotesIcon in UISetup.local.luau) — swap for a real Host Panel icon later.
local hostPanelIcon = TopBarPlusModule.new()
hostPanelIcon:setImage("rbxassetid://15117261700")
hostPanelIcon:setImageScale(.85)
hostPanelIcon:setEnabled(false) -- hidden until refreshLockedState confirms host access
hostPanelIcon:bindEvent("selected", function()
	screenGui.Enabled = true
end)
hostPanelIcon:bindEvent("deselected", function()
	screenGui.Enabled = false
end)

local function refreshLockedState()
	local result = invoke("Am I Host", nil)
	hostPanelIcon:setEnabled(result.IsHost == true)

	for _, row in ipairs(psPlusRows) do
		setRowLocked(row, result.IsPSPlus ~= true)
	end

	-- Sync every row's visual state to the ACTUAL live ServerSettings values —
	-- without this, every row would always show its hardcoded construction-time
	-- default regardless of a previously-loaded preset or a co-host's changes,
	-- and the first drag/click could silently jump the real value in the wrong
	-- direction from what the host believed they were toggling.
	if not result.IsHost then return end
	local live = invoke("Get Server Settings", nil)
	if not live.Success then return end

	syncDamageMultiplier(live.DamageMultiplier)
	syncSpeedMultiplier(live.SpeedMultiplier)
	syncRoundTimer(live.RoundTimerEnabled)
	syncCombatPads(live.CombatPadsEnabled)
	syncGravity(live.GravityOverride or 196.2)
	syncFriendlyFire(live.FriendlyFireDisabled)
	syncNoKnockback(live.NoKnockback)
	syncInfiniteCooldowns(live.InfiniteCooldowns)
	syncRoundBased(live.RoundBased)
	syncAutoRestart(live.AutoRestart)
	syncVictoryCondition(live.VictoryCondition)
end

closeButton.Activated:Connect(function()
	screenGui.Enabled = false
	hostPanelIcon:deselect()
end)

-- Kept for the shared "Settings"/"ShopKeep"-style open/close convention, in
-- case something else ever needs to open/close this panel externally — keeps
-- the topbar icon's own selected/deselected visual in sync when that happens.
CharacterHandlerEvent.OnClientEvent:Connect(function(data, data2)
	if data == "Host Panel" then
		screenGui.Enabled = data2
		if data2 then hostPanelIcon:select() else hostPanelIcon:deselect() end
	end
end)

CharacterHandlerBindable.Event:Connect(function(data, data2)
	if data == "Host Panel" then
		screenGui.Enabled = data2
		if data2 then hostPanelIcon:select() else hostPanelIcon:deselect() end
	end
end)

-- Host status can only change (co-host promoted/demoted, PS+ purchased
-- mid-session) infrequently, so a light poll rather than a dedicated remote
-- event — but the 30s poll runs on private servers only, where host status is
-- a normal thing to gain mid-session. A public server gets a single check
-- (almost always "no") plus the dev-unlock re-check below, so ordinary players
-- never generate repeating RemoteFunction traffic for a panel they can't open.
task.spawn(function()
	refreshLockedState()
	if game.PrivateServerId == "" then return end
	while task.wait(30) do
		refreshLockedState()
	end
end)

-- Dev-console unlock re-check (public servers). Entering the passcode flips
-- HostPermissions.IsDevHost server-side, but the single check above has already
-- run by then, so without this the icon wouldn't appear until a rejoin.
--
-- The dev console's Access flow lives in a Studio-authored script inside the
-- DevConsole ScreenGui (not in this repo), so there's no client event here to
-- hook and no new RemoteEvent to add without Studio work. Instead this watches
-- for the console GUI being opened — a cheap, purely local signal — and
-- re-checks a few times afterward to catch the unlock. Listed developers are
-- the only players for whom this can ever resolve to true, and it costs a
-- handful of calls only for someone who actually opened the console.
if game.PrivateServerId == "" then
	local PlayerGuiRef = player:WaitForChild("PlayerGui")

	local function watchForUnlock()
		-- Re-check on a short decaying window rather than once: the passcode is
		-- typed by hand, so the unlock lands some seconds after the GUI opens.
		for _ = 1, 10 do
			task.wait(3)
			refreshLockedState()
			if hostPanelIcon.isEnabled then return end
		end
	end

	PlayerGuiRef.ChildAdded:Connect(function(child)
		if child.Name == "DevConsole" then
			task.spawn(watchForUnlock)
		end
	end)

	-- Already open (or re-parented before this script ran).
	if PlayerGuiRef:FindFirstChild("DevConsole") then
		task.spawn(watchForUnlock)
	end
end

--========== ^^ Entry point + open/close ^^ ==========--
