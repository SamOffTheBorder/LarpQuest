local Players = game:GetService("Players")

local ServerSettings = require(script.Parent.ServerSettings)

-- Round-based match loop for private servers (PS+). Owns the round clock, the
-- per-round kill tally, victory evaluation, intermission, and the soft reset
-- between rounds.
--
-- REBUILT 2026-09-03. The original 2026-08-11 module was lost: both the on-disk
-- file and the live Studio ModuleScript were overwritten byte-for-byte with
-- Server/DevAccess.luau, so the documented "re-pull the real Source from Studio
-- in Edit mode" recovery was not available -- there was no surviving copy on
-- either side. This is a reconstruction from the behavior contract recorded in
-- openspec/changes/private-servers/tasks.md (tasks 3.11-3.13 and the "3.11-3.14
-- design notes" section) plus the three live call sites. Every design note from
-- that section is implemented below and marked where it applies; the tuning
-- constants are first-pass numbers per that same section and still untuned.
--
-- Session-only, no persistence -- same reasoning as TeamManager.
local RoundManager = {}

-- First-pass numbers, never validated in a live playtest (tasks.md: "untuned
-- first-pass numbers"). Tune from real sessions, not from speculation.
local ROUND_LENGTH = 180
local INTERMISSION = 10
local MIN_PLAYERS = 2

-- Elimination re-freeze retry window. GripCarryRagdollManager respawns everyone
-- ~5s after death with no knowledge of rounds, and Ragdoll.Respawn's tail
-- clears ForceAction after LoadCharacter resolves -- which can land after
-- CharacterAdded fires. Re-asserting the freeze across this window covers that
-- race. Flagged in tasks.md as needing real playtest timing.
local ELIMINATION_REFREEZE_WINDOW = 3

local Events = game:GetService("ReplicatedStorage"):WaitForChild("Events")
local GlobalAnnouncement: RemoteEvent = Events:WaitForChild("GlobalAnnouncement")

-- Round state. All session-scoped; a round never outlives the server.
local roundActive = false
local roundNumber = 0
local roundEndsAt = 0
local loopToken = 0 -- invalidates an in-flight round/intermission thread on stop

-- Per-round kill tally, keyed by UserId.
--
-- RoundManager keeps its own count rather than reading PlayerInfo.Kills: that
-- counter is wrapped in `if game.PrivateServerId == "" then` (task 4.1) so it
-- never increments in a private server -- the only place round mode runs -- and
-- it is a lifetime persisted stat besides.
local kills = {}

-- UserId -> true for players knocked out of the current round.
local eliminated = {}
-- UserId -> RBXScriptConnection, the CharacterAdded hook enforcing elimination.
local eliminationHooks = {}

local function broadcast(text: string)
	-- Confined to this server instance, same as ShopHandler's announcement
	-- branch -- deliberately not MessagingService.
	GlobalAnnouncement:FireAllClients(text, "Round")
end

local function setFrozen(player: Player, frozen: boolean)
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if not root then return end
	root.Anchored = frozen
end

-- Players still in contention this round.
local function activePlayers(): {Player}
	local active = {}
	for _, player in ipairs(Players:GetPlayers()) do
		if not eliminated[player.UserId] then
			table.insert(active, player)
		end
	end
	return active
end

local function clearEliminationHook(userId: number)
	local hook = eliminationHooks[userId]
	if hook then
		hook:Disconnect()
		eliminationHooks[userId] = nil
	end
end

-- Elimination has to be ENFORCED, not just recorded (tasks.md design note):
-- GripCarryRagdollManager respawns everyone ~5s after death regardless of round
-- state, so without this hook an "eliminated" player walks back in at full
-- health and keeps fighting while activePlayers() still counts them out -- and
-- the round could then announce a winner it considered dead.
local function enforceElimination(player: Player)
	clearEliminationHook(player.UserId)

	local function freezeOnSpawn()
		setFrozen(player, true)
		-- Re-assert across the retry window: Ragdoll.Respawn's tail may clear
		-- ForceAction (and with it any anchoring) after this fires.
		task.spawn(function()
			local deadline = os.clock() + ELIMINATION_REFREEZE_WINDOW
			while os.clock() < deadline do
				if not roundActive or not eliminated[player.UserId] then return end
				setFrozen(player, true)
				task.wait(0.5)
			end
		end)
	end

	if player.Character then
		freezeOnSpawn()
	end
	eliminationHooks[player.UserId] = player.CharacterAdded:Connect(freezeOnSpawn)
end

local function eliminate(player: Player)
	if eliminated[player.UserId] then return end
	eliminated[player.UserId] = true
	enforceElimination(player)
end

-- Soft reset between rounds: full health, cleared guard meter, moved to a
-- spawn point.
--
-- Skips mid-death players (tasks.md design note): writing AliveData and
-- teleporting a character that Ragdoll.Death has already queued for
-- LoadCharacter accomplishes nothing, and the incoming respawn restores clean
-- state anyway.
local function resetPlayer(player: Player)
	local character = player.Character
	if not character then return end

	local aliveData = character:FindFirstChild("AliveData")
	local dying = aliveData and aliveData:FindFirstChild("Dying")
	if dying and dying.Value then return end

	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		humanoid.Health = humanoid.MaxHealth
	end

	if aliveData then
		local blockVolume = aliveData:FindFirstChild("BlockVolume")
		local maxBlockVolume = aliveData:FindFirstChild("MaxBlockVolume")
		if blockVolume and maxBlockVolume then
			blockVolume.Value = maxBlockVolume.Value
		end
	end

	local root = character:FindFirstChild("HumanoidRootPart")
	local map = workspace:FindFirstChild("Map")
	local spawnFolder = map and map:FindFirstChild("SpawnPoints")
	if root and spawnFolder then
		local points = spawnFolder:GetChildren()
		if #points > 0 then
			root.CFrame = points[math.random(1, #points)].CFrame + Vector3.new(0, 3, 0)
		end
	end
end

-- Returns (resolved, winner). A nil winner on a resolved round is a draw.
local function evaluateVictory(expired: boolean): (boolean, Player?)
	local condition = ServerSettings.VictoryCondition
	local remaining = activePlayers()

	-- One player left resolves the round regardless of the configured
	-- condition -- there is no one left to keep playing against.
	if #remaining == 1 then
		return true, remaining[1]
	end
	if #remaining == 0 then
		return true, nil -- everyone out simultaneously: a draw
	end

	if condition and condition.Type == "FirstToKills" and condition.Value then
		for _, player in ipairs(remaining) do
			if (kills[player.UserId] or 0) >= condition.Value then
				return true, player
			end
		end
	end

	if not expired then
		return false, nil
	end

	-- Timer expiry. The survivor check above already ran, so for
	-- LastManStanding a multi-survivor timeout is a DRAW, not a win for
	-- remaining[1] -- awarding it there would decide the round on
	-- Players:GetPlayers() ordering (tasks.md design note). Checked BEFORE the
	-- top-fragger fallback, which would otherwise make this branch unreachable
	-- after any kill at all.
	if condition and condition.Type == "LastManStanding" then
		return true, nil
	end

	-- Otherwise the top fragger takes it; a tie at the top is a draw.
	local best, bestCount, tied = nil, -1, false
	for _, player in ipairs(remaining) do
		local count = kills[player.UserId] or 0
		if count > bestCount then
			best, bestCount, tied = player, count, false
		elseif count == bestCount then
			tied = true
		end
	end
	if tied then return true, nil end
	return true, best
end

local function releaseEveryone()
	for userId in pairs(eliminationHooks) do
		clearEliminationHook(userId)
	end
	for _, player in ipairs(Players:GetPlayers()) do
		setFrozen(player, false)
	end
	eliminated = {}
end

local endRound, startRound

function endRound(winner: Player?)
	if not roundActive then return end
	roundActive = false

	-- Unfreeze UNCONDITIONALLY, before the AutoRestart branch (tasks.md design
	-- note). The next startRound is not guaranteed to run -- it bails under
	-- MIN_PLAYERS, which is precisely how LastManStanding rounds end -- so
	-- unfreezing only on the idle path would strand eliminated players frozen
	-- with nothing left to release them.
	releaseEveryone()

	if winner then
		broadcast(string.format("Round %d: %s wins!", roundNumber, winner.Name))
	else
		broadcast(string.format("Round %d ended in a draw.", roundNumber))
	end

	if not ServerSettings.AutoRestart then
		-- Free play resumes rather than holding players frozen at a scoreboard,
		-- which would strand the server if the host left (task 3.12).
		return
	end

	local token = loopToken
	task.spawn(function()
		broadcast(string.format("Next round in %ds.", INTERMISSION))
		task.wait(INTERMISSION)
		if token ~= loopToken or not ServerSettings.RoundBased then return end
		startRound()
	end)
end

function startRound()
	if roundActive then return end
	if #Players:GetPlayers() < MIN_PLAYERS then
		broadcast("Waiting for more players to start a round.")
		return
	end

	roundNumber += 1
	roundActive = true
	kills = {}
	eliminated = {}
	roundEndsAt = os.clock() + ROUND_LENGTH

	for _, player in ipairs(Players:GetPlayers()) do
		resetPlayer(player)
	end

	broadcast(string.format("Round %d -- begin!", roundNumber))

	local token = loopToken
	task.spawn(function()
		while roundActive and token == loopToken do
			task.wait(1)
			if not roundActive or token ~= loopToken then return end

			-- The round clock ALWAYS runs; RoundTimerEnabled only controls
			-- whether clients see it (tasks.md design note). Otherwise the
			-- default config a host lands in by flipping Round-Based on --
			-- timer off, no victory condition -- produces a round with no exit
			-- path at all.
			local remainingTime = math.max(0, roundEndsAt - os.clock())
			if ServerSettings.RoundTimerEnabled then
				-- Nothing renders this yet; no round timer/score HUD exists.
				-- Adding one to UIHandler is the natural follow-up.
				GlobalAnnouncement:FireAllClients(
					string.format("Round %d -- %ds", roundNumber, math.floor(remainingTime)),
					"Round State"
				)
			end

			local resolved, winner = evaluateVictory(remainingTime <= 0)
			if resolved then
				endRound(winner)
				return
			end
		end
	end)
end

-- Called from CombatManager on EVERY kill in EVERY server, round-based or not,
-- so the no-round fast path must stay a single table lookup.
--
-- `victim` is eliminated even when `killer` is nil: an unattributed death
-- (environment, self-inflicted) still knocks the victim out for
-- LastManStanding even though it credits nobody.
function RoundManager.RegisterKill(killer: Player?, victim: Player?)
	if not roundActive then return end

	if killer and not eliminated[killer.UserId] then
		kills[killer.UserId] = (kills[killer.UserId] or 0) + 1
	end

	if victim then
		eliminate(victim)
	end

	local resolved, winner = evaluateVictory(false)
	if resolved then
		endRound(winner)
	end
end

-- Drives the loop from "Host: Set Round Based" and from preset load. Enabling
-- starts round 1 immediately (if enough players are present); disabling stops
-- the loop and unfreezes everyone.
function RoundManager.SetEnabled(enabled: boolean)
	-- Bump first either way: this invalidates any in-flight round or
	-- intermission thread, so a queued restart cannot revive a loop that was
	-- just turned off (or double up with a fresh one).
	loopToken += 1

	if enabled then
		if roundActive then return end
		roundNumber = 0
		startRound()
	elseif roundActive then
		endRound(nil)
	else
		releaseEveryone()
	end
end

function RoundManager.IsRoundActive(): boolean
	return roundActive
end

Players.PlayerRemoving:Connect(function(player)
	clearEliminationHook(player.UserId)
	kills[player.UserId] = nil
	eliminated[player.UserId] = nil

	-- A player leaving can itself resolve the round (the last opponent quits).
	if roundActive then
		local resolved, winner = evaluateVictory(false)
		if resolved then
			endRound(winner)
		end
	end
end)

return RoundManager
