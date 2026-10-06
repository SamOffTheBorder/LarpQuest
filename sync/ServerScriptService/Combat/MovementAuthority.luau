--[[
	MovementAuthority — shared arbiter for who controls a character's
	HumanoidRootPart at any given moment.

	This is a thin API over CombatManager.activeForces, NOT a replacement for
	it and NOT a second table. CharacterFling already reads and writes
	activeForces[character] = {Priority, ID} on every tick; by using that same
	table with the same shape and the same comparison rule, anything that
	claims through this module automatically arbitrates against flings too —
	with zero edits to CombatManager. See openspec/changes/movement-authority/
	design.md Decision 1 for the full reasoning.

	Protocol (mirrors CharacterFling's existing inline logic):
		claim:    if existing.Priority > mine then deny end
		hold:     each tick, if activeForces[char].ID ~= myToken then stop end
		release:  if activeForces[char].ID == myToken then activeForces[char] = nil end

	Priority ladder (openspec/changes/movement-authority/design.md Decision 3):
		1 = default/unspecified flings (CharacterFling's existing default)
		2 = Dash()
		3 = Techniques (e.g. Backstep Stab)
		4+ = reserved for hard knockback / ragdoll flings
]]

local Players = game:GetService("Players")
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)

local MovementAuthority = {}

-- Single place to retune the ladder (design.md Risk 4).
MovementAuthority.Priority = {
	Fling = 1,
	Dash = 2,
	Technique = 3,
	HardKnockback = 4,
}

-- Token identity: {character, id}. Not just the raw id, so IsHolder/Release
-- don't need a separate character argument and can't be misapplied to the
-- wrong character by an id collision across characters.
local Token = {}
Token.__index = Token

--[[
	Replicated notification channel (design.md Decision 4) so the client-side
	Dash() loop can learn a server-side source (a technique or fling) has
	preempted it — the authoritative table lives on the server, so the client
	can't read activeForces directly.

	MovementOwner is authored in the Studio AliveData template alongside Dash,
	Stun and the rest, so it exists on the server and replicates down to clients
	automatically. That is load-bearing, not incidental: it was originally
	created at runtime instead, and because the client dash created its own copy
	too, the client read a StringValue the server never wrote and never saw
	itself preempted. The lazy creation below is now only a fallback for
	characters missing the templated value (e.g. NPC rigs); the normal path finds
	the replicated one and never creates anything.
]]
local function getOrCreateMovementOwnerValue(character: Model): StringValue?
	local aliveData = character:FindFirstChild("AliveData")
	if not aliveData then return nil end

	local value = aliveData:FindFirstChild("MovementOwner")
	if not value then
		value = Instance.new("StringValue")
		value.Name = "MovementOwner"
		value.Value = ""
		value.Parent = aliveData
	end
	return value :: StringValue
end

--[[
	Claim(character, source, priority) -> token | nil

	Denies only when an existing claim has STRICTLY greater priority — equal
	priority preempts, matching CharacterFling's existing "newer force of the
	same weight wins" behavior exactly (CombatManager.luau's inline check uses
	`activeForce.Priority > currentPriority`).
]]
function MovementAuthority.Claim(character: Model, source: string, priority: number): typeof(setmetatable({}, Token))?
	if not character then return nil end

	local activeForces = CombatManager.activeForces
	local existing = activeForces[character]
	if existing and existing.Priority > priority then
		return nil
	end

	local id = os.clock()
	activeForces[character] = { Priority = priority, ID = id, Source = source }

	local ownerValue = getOrCreateMovementOwnerValue(character)
	if ownerValue then
		ownerValue.Value = source
	end

	return setmetatable({ character = character, id = id }, Token)
end

--[[
	IsHolder(token) -> boolean

	The per-frame check a running movement loop uses to detect preemption —
	same pattern CharacterFling's own safety net already uses internally
	(`activeForces[character].ID ~= flingID`).
]]
function MovementAuthority.IsHolder(token): boolean
	if not token then return false end

	local activeForces = CombatManager.activeForces
	local current = activeForces[token.character]
	return current ~= nil and current.ID == token.id
end

--[[
	Release(token)

	Idempotent and ID-guarded: releasing a token that has already been
	preempted (or already released) is a no-op and can never clear a newer
	holder's claim.
]]
function MovementAuthority.Release(token)
	if not token then return end

	local activeForces = CombatManager.activeForces
	local current = activeForces[token.character]
	if current and current.ID == token.id then
		activeForces[token.character] = nil

		local aliveData = token.character:FindFirstChild("AliveData")
		local ownerValue = aliveData and aliveData:FindFirstChild("MovementOwner")
		if ownerValue then
			ownerValue.Value = ""
		end
	end
end

-- Auto-release on death/removal (design.md Decision 6) so a crashed or
-- interrupted mover can never permanently wedge a character's movement.
--
-- Scoped to player characters via Players.PlayerAdded/CharacterAdded rather
-- than watching a workspace container directly — this change's two migrated
-- sources (Dash, Backstep Stab) are both player-only, and player characters
-- are parented under workspace.Entities alongside NPCs (PlayerJoin/
-- init.legacy.luau:191), not directly under workspace, so a workspace-
-- children listener would need the same Entities-aware logic anyway with
-- none of the API guarantees Players.PlayerAdded/CharacterAdded already give
-- for player respawns. NPCs are not watched here (design.md Open Question 3
-- tracks whether they need to participate later); they don't dash or use
-- Backstep Stab, so they can't leak a claim from either migrated source.
local function watchCharacterForAutoRelease(character: Model)
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		humanoid.Died:Connect(function()
			CombatManager.activeForces[character] = nil
		end)
	end

	character.AncestryChanged:Connect(function(_, parent)
		if not parent then
			CombatManager.activeForces[character] = nil
		end
	end)
end

local function onPlayerAdded(player: Player)
	player.CharacterAdded:Connect(watchCharacterForAutoRelease)
	if player.Character then
		watchCharacterForAutoRelease(player.Character)
	end
end

Players.PlayerAdded:Connect(onPlayerAdded)
for _, player in ipairs(Players:GetPlayers()) do
	onPlayerAdded(player)
end

return MovementAuthority
