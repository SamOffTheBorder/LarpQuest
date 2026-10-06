local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Players = game:GetService("Players")

local player = Players.LocalPlayer
local PlayerGui = player:WaitForChild("PlayerGui")

local GlobalAnnouncement : RemoteEvent = RS.Events:WaitForChild("GlobalAnnouncement")

local DISPLAY_TIME = 10
local FADE_TIME = 0.5

local screenGui = Instance.new("ScreenGui")
screenGui.Name = "GlobalAnnouncementGUI"
screenGui.ResetOnSpawn = false
screenGui.IgnoreGuiInset = true
screenGui.DisplayOrder = 50
screenGui.Parent = PlayerGui

local banner = Instance.new("Frame")
banner.Name = "Banner"
banner.AnchorPoint = Vector2.new(0.5, 0)
banner.Position = UDim2.new(0.5, 0, 0, -80) -- offscreen above; tweened down on show
banner.Size = UDim2.new(0.6, 0, 0, 70)
banner.BackgroundColor3 = Color3.fromRGB(20, 20, 25)
banner.BackgroundTransparency = 0.1
banner.BorderSizePixel = 0
banner.Visible = false
banner.Parent = screenGui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 10)
corner.Parent = banner

local stroke = Instance.new("UIStroke")
stroke.Color = Color3.fromRGB(255, 215, 0)
stroke.Thickness = 2
stroke.Parent = banner

local senderLabel = Instance.new("TextLabel")
senderLabel.Name = "Sender"
senderLabel.Size = UDim2.new(1, -20, 0, 22)
senderLabel.Position = UDim2.new(0, 10, 0, 6)
senderLabel.BackgroundTransparency = 1
senderLabel.Font = Enum.Font.GothamBold
senderLabel.TextScaled = true
senderLabel.TextXAlignment = Enum.TextXAlignment.Center
senderLabel.TextColor3 = Color3.fromRGB(255, 215, 0)
senderLabel.Parent = banner

local messageLabel = Instance.new("TextLabel")
messageLabel.Name = "Message"
messageLabel.Size = UDim2.new(1, -20, 0, 34)
messageLabel.Position = UDim2.new(0, 10, 0, 30)
messageLabel.BackgroundTransparency = 1
messageLabel.Font = Enum.Font.Gotham
messageLabel.TextScaled = true
messageLabel.TextWrapped = true
messageLabel.TextXAlignment = Enum.TextXAlignment.Center
messageLabel.TextColor3 = Color3.fromRGB(255, 255, 255)
messageLabel.Parent = banner

local hideToken = 0

local function showAnnouncement(text, sender)
	hideToken += 1
	local myToken = hideToken

	senderLabel.Text = "[Admin: " .. tostring(sender) .. "]"
	messageLabel.Text = tostring(text)

	banner.Visible = true
	banner.BackgroundTransparency = 0.1
	senderLabel.TextTransparency = 0
	messageLabel.TextTransparency = 0
	stroke.Transparency = 0
	banner.Position = UDim2.new(0.5, 0, 0, -80)

	local slideIn = TS:Create(banner, TweenInfo.new(0.4, Enum.EasingStyle.Back, Enum.EasingDirection.Out), {
		Position = UDim2.new(0.5, 0, 0, 20)
	})
	slideIn:Play()

	task.delay(DISPLAY_TIME, function()
		if myToken ~= hideToken then return end -- a newer announcement replaced this one

		local slideOut = TS:Create(banner, TweenInfo.new(FADE_TIME, Enum.EasingStyle.Quad, Enum.EasingDirection.In), {
			Position = UDim2.new(0.5, 0, 0, -80)
		})
		local fadeOut = TS:Create(banner, TweenInfo.new(FADE_TIME), {BackgroundTransparency = 1})
		TS:Create(senderLabel, TweenInfo.new(FADE_TIME), {TextTransparency = 1}):Play()
		TS:Create(messageLabel, TweenInfo.new(FADE_TIME), {TextTransparency = 1}):Play()
		TS:Create(stroke, TweenInfo.new(FADE_TIME), {Transparency = 1}):Play()
		slideOut:Play()
		fadeOut:Play()

		fadeOut.Completed:Wait()
		if myToken == hideToken then
			banner.Visible = false
		end
	end)
end

GlobalAnnouncement.OnClientEvent:Connect(showAnnouncement)
