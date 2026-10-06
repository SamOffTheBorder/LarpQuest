local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")

local StatusEffectCatalog = require(RS.Modules.Index.StatusEffectCatalog)

local player = Players.LocalPlayer

local EffectTimer = {}

-- entries[effectName] = {label, gradient, connection, startTime, duration}
local entries = {}
-- Insertion-ordered list of active effect names — StatusEffectContainer has
-- no UIListLayout (rotated/tilted labels don't lay out correctly under one:
-- UIListLayout positions by each element's unrotated bounding box, so a
-- tilted label overlaps/misaligns its neighbors). Position is computed by
-- hand below instead, mirroring UIListLayout(FillDirection = Vertical,
-- HorizontalAlignment = Center, VerticalAlignment = Center)'s own behavior —
-- the whole stack grows outward from the container's vertical middle rather
-- than pinning to the top edge.
local order = {}

-- Gap between stacked labels, as a fraction of a single label's own height
-- (scale, not pixels) — stays proportional if TemplateLabel is resized later.
local STACK_GAP_SCALE = 0.2

local function getContainer()
	local playerGui = player:WaitForChild("PlayerGui")
	local playerUI = playerGui:WaitForChild("PlayerUI")
	local container = playerUI:WaitForChild("StatusEffectContainer")
	return container
end

-- Recomputes every active label's Position so the stack is vertically
-- centered in the container, top-to-bottom in insertion order, growing
-- outward from the middle (same shape as a centered UIListLayout).
local function relayout()
	local count = #order
	if count == 0 then return end

	local labelHeightScale = entries[order[1]].label.Size.Y.Scale
	local stepScale = labelHeightScale * (1 + STACK_GAP_SCALE)
	local totalHeightScale = labelHeightScale * count + STACK_GAP_SCALE * labelHeightScale * (count - 1)
	local startYScale = 0.5 - totalHeightScale / 2 + labelHeightScale / 2

	for i, effectName in ipairs(order) do
		local entry = entries[effectName]
		local label = entry.label
		local yScale = startYScale + stepScale * (i - 1)
		label.Position = UDim2.new(label.Position.X.Scale, label.Position.X.Offset, yScale, 0)
	end
end

local function buildColorSequence(effectColor, alpha)
	-- alpha is 0 at the start (fully effect-colored) and climbs to 1 as the
	-- effect runs out (fully white) — the swipe boundary sweeps from Time=1
	-- down to Time=0, so the white region grows in from the end. Keypoints
	-- must be strictly increasing in Time, so the boundary keypoints get
	-- nudged off the very ends to stay legal at alpha == 0/1.
	local boundary = math.clamp(1 - alpha, 0.001, 0.999)
	local trailing = math.max(0, boundary - 0.001)
	local leading = math.min(1, boundary + 0.001)

	return ColorSequence.new({
		ColorSequenceKeypoint.new(0, effectColor),
		ColorSequenceKeypoint.new(trailing, effectColor),
		ColorSequenceKeypoint.new(leading, Color3.new(1, 1, 1)),
		ColorSequenceKeypoint.new(1, Color3.new(1, 1, 1)),
	})
end

local function teardown(entry)
	if entry.connection then
		entry.connection:Disconnect()
	end
	entry.label:Destroy()
end

function EffectTimer.Start(effectName, duration)
	if not duration or duration <= 0 then return end

	local effectData = StatusEffectCatalog.Index[effectName]
	local effectColor = (effectData and effectData.Color) or Color3.new(1, 1, 1)

	local existing = entries[effectName]
	if existing then
		-- Refresh: restart the same label's swipe from full instead of
		-- stacking a duplicate entry.
		existing.startTime = time()
		existing.duration = duration
		existing.gradient.Color = buildColorSequence(effectColor, 0)
		return
	end

	local container = getContainer()
	local template = container:WaitForChild("TemplateLabel")
	local label = template:Clone()
	label.Name = effectName
	label.Text = effectName
	label.Visible = true

	local gradient = label:FindFirstChildOfClass("UIGradient")
	if not gradient then
		gradient = Instance.new("UIGradient")
		gradient.Parent = label
	end
	gradient.Color = buildColorSequence(effectColor, 0)

	label.Parent = container

	local entry = {
		label = label,
		gradient = gradient,
		startTime = time(),
		duration = duration,
	}

	entry.connection = RunService.RenderStepped:Connect(function()
		local alpha = (time() - entry.startTime) / entry.duration
		if alpha >= 1 then
			teardown(entry)
			entries[effectName] = nil
			table.remove(order, table.find(order, effectName))
			relayout()
			return
		end
		entry.gradient.Color = buildColorSequence(effectColor, alpha)
	end)

	entries[effectName] = entry
	table.insert(order, effectName)
	relayout()
end

function EffectTimer.Stop(effectName)
	local entry = entries[effectName]
	if not entry then return end
	teardown(entry)
	entries[effectName] = nil
	table.remove(order, table.find(order, effectName))
	relayout()
end

return EffectTimer
