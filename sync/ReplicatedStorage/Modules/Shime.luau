--!strict

--[[
	Name: Shime
	Version: 1.0.1
	Description: Shime is a module that allows you to easily create a shimmer effect on any GuiObject.
	By: @WinnersTakesAll on Roblox & @RyanLua on GitHub

	Creator Marketplace: https://create.roblox.com/marketplace/asset/12959615382
	GitHub: https://github.com/RyanLua/Shime

	Wiki: https://github.com/RyanLua/Shime/wiki
	Getting Started: https://github.com/RyanLua/Shime/wiki/Getting-Started
	Documentation: https://github.com/RyanLua/Shime/wiki/Documentation
]]

--[[
	Copyright 2023 RyanLua
	
	Licensed under the Apache License, Version 2.0 (the "License");
	you may not use this file except in compliance with the License.
	You may obtain a copy of the License at
	
		http://www.apache.org/licenses/LICENSE-2.0
	
	Unless required by applicable law or agreed to in writing, software
	distributed under the License is distributed on an "AS IS" BASIS,
	WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
	See the License for the specific language governing permissions and
	limitations under the License.
]]

--[[
	Name: Slackboy; Discord: 395670671193145346
	Version: New
	Date: 3/26/2026
	
	Updated and made better by me so that It uses color gradiant of the initial object and can update glint color
]]
local Shime = {}
Shime.__index = Shime

local TweenService = game:GetService("TweenService")

-- Add this helper function at the very top of the script
local function getLighterColor(baseColor: Color3): Color3
	-- Blends the base color toward white by 60% to create a "highlight" version
	return baseColor:Lerp(Color3.new(1, 1, 1), 0.6)
end

-- Create a shimmer frame and return it
local function createShimmer(parent: GuiObject): Frame
	-- Get the lightened version of the parent color
	local shimmerColor = getLighterColor(parent.BackgroundColor3)

	-- Create a new frame to hold the shimmer
	local frame = Instance.new("Frame")
	frame.Name = "UIShimmer"

	-- CHANGE: Inherit the parent's color (lightened)
	frame.BackgroundColor3 = shimmerColor

	frame.BackgroundTransparency = 0
	frame.ClipsDescendants = true
	frame.Size = UDim2.new(1, 0, 1, 0)
	frame.AnchorPoint = Vector2.new(0.5, 0.5)
	frame.Position = UDim2.new(0.5, 0, 0.5, 0)
	frame.BorderSizePixel = 0
	frame.Visible = false
	frame.Parent = parent
	
	local UICorner = Instance.new("UICorner")
	UICorner.CornerRadius = UDim.new(0, 100)
	UICorner.Parent = frame

	-- Update the corner radius of the frame when the UICorner or Parent changes
	local function updateCornerRadius()
		if not frame or not frame.Parent then return end
		local parentCorner = frame.Parent:FindFirstChildOfClass("UICorner")
		if parentCorner then
			-- Ensure shimmer has a corner if the parent does
			local corner = frame:FindFirstChildOfClass("UICorner") or Instance.new("UICorner")
			corner.CornerRadius = parentCorner.CornerRadius
			corner.Parent = frame
		end
	end
	frame:GetPropertyChangedSignal("Parent"):Connect(updateCornerRadius)
	updateCornerRadius()

	-- [Padding Offset logic remains exactly the same here]
	-- ... (keep your existing updatePaddingOffset logic) ...

	-- Create a new gradient for the frame
	local gradient = Instance.new("UIGradient")
	gradient.Rotation = 15

	-- CHANGE: Set gradient color to match the lightened parent color
	gradient.Color = ColorSequence.new(shimmerColor)

	gradient.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 1),
		NumberSequenceKeypoint.new(0.15, 1),
		NumberSequenceKeypoint.new(0.5, 0.4), -- Slightly more opaque for better visibility
		NumberSequenceKeypoint.new(0.85, 1),
		NumberSequenceKeypoint.new(1, 1),
	})
	gradient.Offset = Vector2.new(-1, 0)
	gradient.Parent = frame

	return frame
end

-- Playback state of the shimmer
Shime.PlaybackState = nil

-- Create a new Shimmer object
function Shime.new(
	parent: GuiObject,
	time: number?,
	style: Enum.EasingStyle?,
	direction: Enum.EasingDirection?,
	repeatCount: number?,
	reverses: boolean?,
	delayTime: number?
)
	-- Parameter validation
	assert(typeof(parent) == "Instance" and parent:IsA("GuiObject"), "Invalid parent argument. Expected GuiObject.")

	time = time or 1
	assert(typeof(time) == "number", "Invalid time argument. Expected number.")

	style = style or Enum.EasingStyle.Linear
	assert(
		typeof(style) == "EnumItem" and style.EnumType == Enum.EasingStyle,
		"Invalid style argument. Expected EasingStyle enum."
	)

	direction = direction or Enum.EasingDirection.InOut
	assert(
		typeof(direction) == "EnumItem" and direction.EnumType == Enum.EasingDirection,
		"Invalid direction argument. Expected EasingDirection enum."
	)

	repeatCount = repeatCount or -1
	assert(typeof(repeatCount) == "number", "Invalid repeatCount argument. Expected number.")

	reverses = reverses or false
	assert(typeof(reverses) == "boolean", "Invalid reverses argument. Expected boolean.")

	delayTime = delayTime or 0
	assert(typeof(delayTime) == "number", "Invalid delayTime argument. Expected number.")

	local self = setmetatable({}, Shime)

	-- Constants for the shimmer animation
	local EASING_TIME = time or 1 -- Time for shimmer animation
	local EASING_STYLE = style or Enum.EasingStyle.Linear -- Easing style for shimmer animation
	local EASING_DIRECTION = direction or Enum.EasingDirection.InOut -- Easing direction for easing style
	local REPEAT_COUNT = repeatCount or -1 -- Repeat amount for shimmer (negative number means infinite)
	local REVERSES = reverses or false -- Reverse direction of shimmer when it reaches the end
	local DELAY_TIME = delayTime or 0 -- Delay between each shimmer

	-- Create the shimmer frame and animation
	local shimmer = createShimmer(parent)
	self._frame = shimmer
	self._gradient = shimmer:FindFirstChildOfClass("UIGradient")
	self._corner = shimmer:FindFirstChildOfClass("UICorner")

	-- Create the tween
	self._tween = TweenService:Create(
		self._gradient,
		TweenInfo.new(EASING_TIME, EASING_STYLE, EASING_DIRECTION, REPEAT_COUNT, REVERSES, DELAY_TIME),
		{ Offset = Vector2.new(1, 0) }
	)

	-- Setup tween completion callback. Under default constants this will never be called as the tween will repeat infinitely
	self._tween.Completed:Connect(function()
		self:_TweenCompleted()
	end)

	return self
end

-- Setup tween completion callback
function Shime:_TweenCompleted()
	self._frame.Visible = false
	self.PlaybackState = Enum.PlaybackState.Completed
end

-- Get the shimmer frame
function Shime:GetFrame(): Frame
	return self._frame
end

-- Get the shimmer gradient
function Shime:GetGradient(): UIGradient
	return self._gradient
end

-- Get the ui corner of the shimmer frame
function Shime:GetCorner(): UICorner
	return self._corner
end

-- Start shimmering
function Shime:Play()
	self.PlaybackState = Enum.PlaybackState.Begin
	self._frame.Visible = true
	self._tween:Play()
	self.PlaybackState = Enum.PlaybackState.Playing
end

-- Pause shimmering
function Shime:Pause()
	if self.PlaybackState == Enum.PlaybackState.Playing then
		self._tween:Pause()
		self.PlaybackState = Enum.PlaybackState.Paused
	end
end

-- Cancel shimmering
function Shime:Cancel()
	self._tween:Cancel()
	self._frame.Visible = false
	self.PlaybackState = Enum.PlaybackState.Cancelled
end

function Shime:UpdateColor()
	if not self._frame or not self._frame.Parent then return end

	-- Recalculate the lighter color based on the parent's NEW color
	local newShimmerColor = getLighterColor(self._frame.Parent.BackgroundColor3)

	-- Apply it to the frame and the gradient
	self._frame.BackgroundColor3 = newShimmerColor
	if self._gradient then
		self._gradient.Color = ColorSequence.new(newShimmerColor)
	end
end

return Shime
