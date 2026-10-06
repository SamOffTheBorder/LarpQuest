local Teams = game:GetService("Teams")
local Players = game:GetService("Players")

-- Session-only, no persistence — a private server's teams don't need to
-- survive a server restart (design.md, PS+ team settings).
local TeamManager = {}

-- Cycled in order so the first few teams get visually distinct, readable
-- colors instead of BrickColor.random(), which can hand out two near-identical
-- greys and makes friendly-fire teams hard to tell apart at a glance.
local TEAM_COLORS = {
	BrickColor.new("Bright red"),
	BrickColor.new("Bright blue"),
	BrickColor.new("Bright green"),
	BrickColor.new("Bright yellow"),
	BrickColor.new("Bright violet"),
	BrickColor.new("Bright orange"),
}

function TeamManager.CreateTeam(name: string, color: Color3?): Team?
	if Teams:FindFirstChild(name) then return nil end

	local team = Instance.new("Team")
	team.Name = name
	if color then
		team.TeamColor = BrickColor.new(color)
	else
		-- First UNUSED palette entry, not an index off the team count: after any
		-- removal the count no longer tracks which colors are taken, so counting
		-- would hand the new team a color already in play. Two same-colored
		-- teams are worse than merely ugly here — FriendlyFireDisabled keys off
		-- team identity, so players would have no way to tell who they can hit.
		local used = {}
		for _, existing in ipairs(Teams:GetTeams()) do
			used[existing.TeamColor.Name] = true
		end

		local chosen = nil
		for _, candidate in ipairs(TEAM_COLORS) do
			if not used[candidate.Name] then
				chosen = candidate
				break
			end
		end

		-- Palette exhausted (more than #TEAM_COLORS teams) — fall back to random
		-- rather than refusing to create the team.
		team.TeamColor = chosen or BrickColor.random()
	end
	team.AutoAssignable = false
	team.Parent = Teams

	return team
end

function TeamManager.RemoveTeam(name: string): boolean
	local team = Teams:FindFirstChild(name)
	if not team or not team:IsA("Team") then return false end

	-- Players on a destroyed Team are left with a dangling reference otherwise;
	-- the friendly-fire check in CombatManager compares Team identity, so a
	-- stale one would silently keep suppressing damage between ex-teammates.
	for _, player in ipairs(Players:GetPlayers()) do
		if player.Team == team then
			player.Team = nil
			player.Neutral = true
		end
	end

	team:Destroy()
	return true
end

-- teamName == nil removes the player from their team entirely (back to neutral),
-- which is how the host panel's "None" option unassigns someone.
function TeamManager.AssignPlayer(player: Player, teamName: string?): boolean
	if teamName == nil then
		player.Team = nil
		player.Neutral = true
		return true
	end

	local team = Teams:FindFirstChild(teamName)
	if not team or not team:IsA("Team") then return false end
	player.Team = team
	player.Neutral = false
	return true
end

-- Names + current membership, for the host panel's team rows.
function TeamManager.ListTeams(): {{Name: string, Members: {string}}}
	local list = {}
	for _, team in ipairs(Teams:GetTeams()) do
		local members = {}
		for _, player in ipairs(Players:GetPlayers()) do
			if player.Team == team then
				table.insert(members, player.Name)
			end
		end
		table.insert(list, {Name = team.Name, Members = members})
	end
	return list
end

-- Reassigns EVERY player to spread the server evenly across the existing teams.
-- This deliberately discards existing manual assignments — "balance" here means
-- an even split from scratch, which is what a host clicking it between rounds
-- wants; preserving prior assignments would make repeat clicks no-ops whenever
-- the split was already lopsided by choice.
function TeamManager.AutoBalance(): boolean
	local teams = Teams:GetTeams()
	if #teams == 0 then return false end

	local counts = {}
	for _, team in ipairs(teams) do
		counts[team] = 0
	end

	for _, player in ipairs(Players:GetPlayers()) do
		local smallest, smallestCount = nil, math.huge
		for _, team in ipairs(teams) do
			if counts[team] < smallestCount then
				smallest, smallestCount = team, counts[team]
			end
		end
		if smallest then
			player.Team = smallest
			player.Neutral = false
			counts[smallest] += 1
		end
	end

	return true
end

return TeamManager
