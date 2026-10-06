-- ServerScriptService.Server.LeaderboardManager
-- Cross-server "Top Kills" leaderboard. Kills live per-player in ProfileService
-- (DataManager/PlayerData.PlayerInfo.Kills), which is NOT readable across
-- servers — so this keeps a separate OrderedDataStore (UserId -> kill count)
-- that every server writes to periodically and reads from to render the sign.
-- Standings can lag live kills by up to WRITE_INTERVAL seconds; that's the
-- deliberate tradeoff for far fewer DataStore calls than writing on every kill.

local Players = game:GetService("Players")
local DataStoreService = game:GetService("DataStoreService")
local Workspace = game:GetService("Workspace")

local LeaderboardStore = DataStoreService:GetOrderedDataStore("GlobalKillLeaderboard")

local TOP_COUNT = 50
local WRITE_INTERVAL = 180 -- how often each active player's score gets pushed
local REFRESH_INTERVAL = 90 -- how often every server re-reads the top list and redraws signs

local LeaderboardManager = {}

-- Tracks the last value written per player this session, so an unchanged kill
-- count (most 3-minute windows, for most players) doesn't cost a DataStore call
local lastWritten = {}

local function getKillsValue(player)
	local playerInfo = player:FindFirstChild("PlayerData") and player.PlayerData:FindFirstChild("PlayerInfo")
	return playerInfo and playerInfo:FindFirstChild("Kills")
end

function LeaderboardManager.SubmitScore(player)
	local killsValue = getKillsValue(player)
	if not killsValue then return end

	local kills = killsValue.Value
	if lastWritten[player] == kills then return end -- no change since last write

	local ok, err = pcall(function()
		LeaderboardStore:SetAsync(tostring(player.UserId), kills)
	end)

	if ok then
		lastWritten[player] = kills
	else
		warn("[LeaderboardManager] Failed to submit score for " .. player.Name .. ": " .. tostring(err))
	end
end

local function submitAllActivePlayers()
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(LeaderboardManager.SubmitScore, player)
	end
end

-- === Sign rendering ===

local ROW_HEIGHT = 36
local ROW_PADDING = 4
local SIDE_INSET = 0.06 -- fraction of row width kept clear on the left/right edges

local ROW_FONT = Enum.Font.AmaticSC
local DEFAULT_TEXT_COLOR = Color3.fromRGB(40, 40, 40) -- dark text reads on the white row background
local MEDAL_COLORS = {
	[1] = Color3.fromRGB(212, 175, 55),  -- gold
	[2] = Color3.fromRGB(205, 127, 50),  -- bronze
	[3] = Color3.fromRGB(192, 192, 192), -- silver
}

local function clearRows(scrollingFrame)
	for _, child in ipairs(scrollingFrame:GetChildren()) do
		if child:IsA("Frame") and child.Name == "Row" then
			child:Destroy()
		end
	end
end

local function buildRow(scrollingFrame, rank, name, kills)
	local row = Instance.new("Frame")
	row.Name = "Row"
	row.Size = UDim2.new(1, 0, 0, ROW_HEIGHT)
	row.Position = UDim2.new(0, 0, 0, (rank - 1) * (ROW_HEIGHT + ROW_PADDING))
	row.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
	row.BorderSizePixel = 0
	row.Parent = scrollingFrame

	local rankLabel = Instance.new("TextLabel")
	rankLabel.Name = "Rank"
	rankLabel.Size = UDim2.new(0.15, 0, 1, 0)
	rankLabel.Position = UDim2.new(SIDE_INSET, 0, 0, 0)
	rankLabel.BackgroundTransparency = 1
	rankLabel.Font = ROW_FONT
	rankLabel.TextScaled = true
	rankLabel.TextColor3 = MEDAL_COLORS[rank] or DEFAULT_TEXT_COLOR
	rankLabel.Text = "#" .. rank
	rankLabel.Parent = row

	local nameLabel = Instance.new("TextLabel")
	nameLabel.Name = "PlayerName"
	nameLabel.Size = UDim2.new(0.55, 0, 1, 0)
	nameLabel.Position = UDim2.new(0.15 + SIDE_INSET, 0, 0, 0)
	nameLabel.BackgroundTransparency = 1
	nameLabel.Font = ROW_FONT
	nameLabel.TextScaled = true
	nameLabel.TextXAlignment = Enum.TextXAlignment.Left
	nameLabel.TextColor3 = DEFAULT_TEXT_COLOR
	nameLabel.Text = name
	nameLabel.Parent = row

	local killsLabel = Instance.new("TextLabel")
	killsLabel.Name = "KillCount"
	killsLabel.Size = UDim2.new(0.25, 0, 1, 0)
	killsLabel.Position = UDim2.new(0.7, 0, 0, 0)
	killsLabel.BackgroundTransparency = 1
	killsLabel.Font = ROW_FONT
	killsLabel.TextScaled = true
	killsLabel.TextXAlignment = Enum.TextXAlignment.Right
	killsLabel.TextColor3 = DEFAULT_TEXT_COLOR
	killsLabel.Text = tostring(kills)
	killsLabel.Parent = row
end

local function findAllSignFrames()
	local frames = {}
	local leaderBoardFolder = Workspace:FindFirstChild("Stalls")
		and Workspace.Stalls:FindFirstChild("LeaderBoard")
	if not leaderBoardFolder then return frames end

	for _, sign in ipairs(leaderBoardFolder:GetChildren()) do
		local scrollingFrame = sign:FindFirstChild("Main")
			and sign.Main:FindFirstChild("SurfaceGui")
			and sign.Main.SurfaceGui:FindFirstChild("ScrollingFrame")
		if scrollingFrame then
			table.insert(frames, scrollingFrame)
		end
	end

	return frames
end

function LeaderboardManager.RefreshSigns()
	local signFrames = findAllSignFrames()
	if #signFrames == 0 then return end

	local pages
	local ok, err = pcall(function()
		pages = LeaderboardStore:GetSortedAsync(false, TOP_COUNT)
	end)

	if not ok then
		warn("[LeaderboardManager] Failed to read leaderboard: " .. tostring(err))
		return
	end

	local topEntries = pages:GetCurrentPage()

	for _, scrollingFrame in ipairs(signFrames) do
		clearRows(scrollingFrame)
	end

	for rank, entry in ipairs(topEntries) do
		local userId = tonumber(entry.key)
		local nameOk, displayName = pcall(Players.GetNameFromUserIdAsync, Players, userId)
		if not nameOk then
			displayName = "Player_" .. tostring(userId)
		end

		for _, scrollingFrame in ipairs(signFrames) do
			buildRow(scrollingFrame, rank, displayName, entry.value)
		end
	end

	for _, scrollingFrame in ipairs(signFrames) do
		scrollingFrame.CanvasSize = UDim2.new(0, 0, 0, #topEntries * (ROW_HEIGHT + ROW_PADDING))
	end
end

task.spawn(function()
	while true do
		task.wait(WRITE_INTERVAL)
		submitAllActivePlayers()
	end
end)

task.spawn(function()
	while true do
		LeaderboardManager.RefreshSigns() -- once immediately, then every REFRESH_INTERVAL
		task.wait(REFRESH_INTERVAL)
	end
end)

Players.PlayerRemoving:Connect(function(player)
	LeaderboardManager.SubmitScore(player)
	lastWritten[player] = nil
end)

game:BindToClose(function()
	submitAllActivePlayers()
	task.wait(2) -- give SetAsync calls a moment to land before the server closes
end)

return LeaderboardManager
