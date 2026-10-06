--[[
	Stone Bullet Ability (scaled/charged variant) — a true traveling projectile
	that raycasts each frame and can hit both players and terrain, built on
	Fireball.luau's exact shape (server-owned Heartbeat stepping + raycast,
	not the wand-swing-style instant hitbox check that Stone Bullet's normal
	M1 uses via Combat/CombatHandler/Misc/M1.luau's MagicM1).

	This is a SEPARATE cast path from normal M1 Stone Bullet — that path
	(M1.luau's MagicM1/MagicM1Start/MagicM1NullFire, dispatching to
	StarterPlayerScripts/Replicator/Magic/Earth.luau's EarthModule.StoneBullet)
	is completely untouched by this file. This module is invoked directly
	(Sets["Stone Bullet"].Activate(character), the same auto-loaded
	Sets[filename] mechanism Fireball/every other technique script uses —
	see Combat/CombatHandler/init.legacy.luau's module loader), not through
	CombatServer's technique-slot dispatch and not through M1.luau.

	Hold-timing follows Soul Piercer's QuickTime pattern (Combat/CombatHandler/
	Ruijerd/Soul Piercer.luau): the server calls CombatServer:InvokeClient
	(action "Stone Bullet Charge") and blocks waiting for the client to
	respond with how long the input was actually held, capped at
	MAX_CHARGE_TIME by the client itself and re-clamped here regardless — the
	server never trusts a duration from the client beyond that ceiling. The
	client-side OnClientInvoke branch for "Stone Bullet Charge" (mirroring
	GeneralTool.local.luau's existing "Ability Confirmation" branch and
	abilityConfirmation() helper) is NOT part of this change — the actual
	key/input this Ability fires from is still deferred (see design.md) — but
	this server function is already built to call out for it the moment
	that's wired up.

	A tap that releases before MIN_CAST_TIME still takes MIN_CAST_TIME to
	resolve (it does not fire early) and still fires at the guaranteed
	baseline chargeScale of 1 — R is always slower than a normal Magic M1 and
	always block-breaks, never a way to "whiff" a weaker cast by releasing
	too early. Holding past MIN_CAST_TIME keeps charging up toward
	MAX_CHARGE_SCALE.
]]

local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local itemIndex = require(RS.Modules.Index.Items)

local Events = RS:WaitForChild("Events")
local CombatServer : RemoteFunction = Events.CombatServer

-- Same equipped-weapon resolution M1.luau's Magic functions already use —
-- damage still scales off whatever Earth wand the caster actually has
-- equipped, matching how normal M1 Stone Bullet already reads Damage
-- per-weapon. Range is intentionally NOT read this way — see baseRange below.
local function getPrimaryWeapon(character)
	local weapons = ToolManager.dataBase.modelNames[character]
	if weapons and #weapons > 0 then
		return weapons[1]
	end
	return nil
end

local MAX_CHARGE_SCALE = 6 -- "up to 6x its original size" — also scales range and damage
local MAX_CHARGE_TIME = 5 -- seconds held to reach MAX_CHARGE_SCALE
local MIN_CAST_TIME = 1 -- floor on how fast this Ability can ever resolve — always slower than a normal Magic M1, even on the fastest possible tap

-- Charge grows non-linearly: early hold time earns scale quickly, but each
-- further step toward MAX_CHARGE_SCALE takes proportionally longer to reach
-- than the last (an exponent > 1 on the 0-1 hold fraction back-loads the
-- curve — e.g. reaching 3x takes much less than half of MAX_CHARGE_TIME,
-- while the last leg from ~4x to 6x eats the remainder of the hold window).
local CHARGE_CURVE_EXPONENT = 2.2

-- Base range is fixed to "Hand Cast"'s own HBCasting.Range, NOT read from
-- whatever wand the caster currently has equipped — the Ability's reach is a
-- constant baseline regardless of which Earth wand is worn. (Damage still
-- reads from the equipped wand below, per direct instruction — only range is
-- pinned this way.)
local BASE_RANGE = itemIndex.Index["Hand Cast"].HBCasting.Range

-- ModuleName/FunctionName always resolve to Earth.luau's EarthModule.StoneBulletCritical
-- (a single function branching on Properties.status — status 1 = charge
-- start, 2 = launch, 3 = impact — matching this file's own status-branching
-- convention for every other spell, and kept fully separate from normal M1's
-- EarthModule.StoneBullet, which is untouched).
local properties = {
	action = "StoneBulletCritical",
	category = "Earth", -- lets handleMeleeTaggedAOE's ReplicatorClient dispatch through, so a
	-- hit character actually gets EarthModule.Damage/Block/BlockBreaker/Parry's
	-- rock-impact hit VFX + Rock Impact SFX (previously this was `false`,
	-- which fully skipped that dispatch — only the impact terrain VFX below
	-- ever played, on both terrain AND character hits).
	ModuleName = "Earth",
	FunctionName = "StoneBulletCritical",
	blockBreaker = true, -- even a minimum-charge tap block breaks, distinguishing this from a normal M1 poke
	parriable = true,
	nullParry = false,
}

local hbPartSphereBase = Instance.new("Part")
hbPartSphereBase.Shape = Enum.PartType.Ball
hbPartSphereBase.Name = "StoneBulletCriticalHB"
hbPartSphereBase.CollisionGroup = "Entity"
hbPartSphereBase.CanCollide = false
hbPartSphereBase.CanQuery = true
hbPartSphereBase.Transparency = 1
hbPartSphereBase.Anchored = true
hbPartSphereBase.Color = Color3.new(0.541176, 0.352941, 0.176471)

-- Base sphere size before chargeScale — mirrors Fireball's own hbPartSphere
-- constant (Vector3.new(12,12,12)), smaller here since Stone Bullet's base
-- HBCasting.Range is also generally smaller than Fireball's.
local BASE_HB_SIZE = 3

local MaxTime = 5 -- hard safety cap on travel time regardless of range/chargeScale, same role as Fireball's MaxTime
local Speed = 140
local Gravity = 20 -- flatter arc than Fireball's 40 — a charged bullet reads more like a fired shot than a lobbed fireball

local StoneBulletServer = {}

-- character is required; data is optional — a direction override for callers
-- that already know it (e.g. a future input-wiring change with mouse-aim).
-- When omitted, aim falls back to the caster's facing at fire time (see
-- below), matching normal Magic M1's own forward-facing-only convention.
function StoneBulletServer.Activate(character, data)
	local playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	if not playerItem or not itemIndex.Index[playerItem] then
		warn("[Stone Bullet Ability] No equipped Magic weapon found for " .. character.Name)
		return
	end

	-- Damage still scales off whatever Earth wand is actually equipped —
	-- only range is pinned to the Hand Cast baseline (BASE_RANGE, above).
	local baseDamage = itemIndex.Index[playerItem].Damage

	-- Set for the entire charge-hold window (cleared only after the shot is
	-- actually fired, below) — unlike Fireball's brief windup, this Ability's
	-- "casting" state genuinely spans however long the player holds the
	-- charge, since InvokeClient blocks this coroutine for that whole time.
	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true

	local hrp = character:WaitForChild("HumanoidRootPart")
	local player = Players:GetPlayerFromCharacter(character)

	-- Charge-start VFX: tells clients to begin the growing charge orb on the
	-- wand tip right as the hold begins, before the blocking InvokeClient
	-- wait below — status 1 in EarthModule.StoneBulletCritical.
	hbTypes.replicateToAllClients(character, {
		ModuleName = "Earth",
		FunctionName = "StoneBulletCritical",
		itemName = playerItem,
	}, true, 1)

	-- Hold-timing: block waiting for the client to report how long the
	-- charge input was actually held (Soul Piercer's QuickTime pattern —
	-- see the file header comment). No player (e.g. an NPC/dummy caster,
	-- or the client invoke failing/timing out) falls back to the guaranteed
	-- minimum-charge cast rather than erroring or hanging forever.
	local heldTime = 0
	local clientAimDirection = nil
	if player then
		local ok, result = pcall(function()
			return CombatServer:InvokeClient(player, "Stone Bullet Charge", MAX_CHARGE_TIME)
		end)
		-- Result is now a table ({heldTime, direction}, not a bare number) —
		-- the client's " Charge" branch in GeneralTool.local.luau also reports
		-- the mouse-aim direction captured at release (Fireball-style arm
		-- tracking via projectileManager(), started in MagicCritical()).
		if ok and typeof(result) == "table" and typeof(result.heldTime) == "number" then
			heldTime = result.heldTime
			if typeof(result.direction) == "Vector3" then
				clientAimDirection = result.direction
			end
		end
	end
	-- Server-side ceiling regardless of what the client reported — the
	-- client is only ever trusted up to MAX_CHARGE_TIME.
	heldTime = math.clamp(heldTime, 0, MAX_CHARGE_TIME)

	-- MIN_CAST_TIME is a floor on total resolve time, not on chargeScale —
	-- a tap still only earns the guaranteed baseline (chargeScale 1), it
	-- just can't resolve any faster than this even if released instantly.
	if heldTime < MIN_CAST_TIME then
		task.wait(MIN_CAST_TIME - heldTime)
	end

	-- Non-linear curve: raising the held fraction to CHARGE_CURVE_EXPONENT
	-- back-loads growth, so the last leg toward MAX_CHARGE_SCALE takes
	-- proportionally longer to earn than the first — "taking longer the
	-- more it scales up past the initial point."
	local heldFraction = math.clamp(heldTime / MAX_CHARGE_TIME, 0, 1)
	local chargeScale = 1 + (heldFraction ^ CHARGE_CURVE_EXPONENT) * (MAX_CHARGE_SCALE - 1)

	-- Aim direction: prefers the mouse-aim direction the client reported at
	-- charge-release (Fireball-style arm tracking — see clientAimDirection
	-- above), falls back to an explicit data.direction override, then finally
	-- the caster's facing at release time (the old forward-facing-only
	-- convention, still used for non-player casters or if the client's
	-- charge response didn't include one).
	local direction = clientAimDirection or (data and data.direction)
	if typeof(direction) ~= "Vector3" or direction.Magnitude < 0.01 then
		direction = hrp.CFrame.LookVector
	else
		direction = direction.Unit
	end

	-- Soft aim-assist: nudges toward a nearby target already close to the raw
	-- aim line (see hbTypes.applyAimAssist) — most helpful under shift-lock,
	-- where the camera/aim ray is pinned behind the shoulder instead of free
	-- to track a moving target.
	direction = hbTypes.applyAimAssist(character, hrp.Position, direction)

	local newProps = table.clone(properties)
	newProps.damage = baseDamage * (chargeScale * .8)
	newProps.chargeScale = chargeScale
	newProps.splashEffectRadius = BASE_HB_SIZE * chargeScale
	newProps.itemName = playerItem -- EarthModule.StoneBulletCritical's launch branch (status 2) needs this to find the wand's TipAttachment
	newProps.direction = direction -- the resolved mouse-aim fire direction — without
	-- this the client's launch branch (status 2) had no way to know it and fell
	-- back to hardcoded HumanoidRootPart.CFrame.LookVector, so the visible bolt
	-- always flew toward the character's body facing instead of the mouse.

	-- Launch: charge-start VFX already played client-side the moment the
	-- hold began (status 1, above) — this is the server-confirmed release
	-- moment, status 2 in EarthModule.StoneBulletCritical.
	hbTypes.replicateToAllClients(character, newProps, true, 2)

	local projectile = { Position = hrp.Position + direction * 2 }

	local hbSphere = hbPartSphereBase:Clone()
	hbSphere.Size = Vector3.new(1, 1, 1) * (BASE_HB_SIZE * chargeScale)
	hbSphere.Parent = workspace.FX

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { character, workspace.FX }

	local range = (BASE_RANGE * 1.5) * chargeScale
	local Vel = direction * Speed

	local startTime = time()
	local traveled = 0
	local connection
	connection = RunService.Heartbeat:Connect(function(dt)
		if time() - startTime > MaxTime or traveled >= range then
			connection:Disconnect()
			Debris:AddItem(hbSphere, .1)
			hbTypes.replicateFromPoint(projectile.Position, {
				ModuleName = "Earth",
				FunctionName = "StoneBulletCritical",
				position = projectile.Position,
				chargeScale = chargeScale,
			}, true, 3)
			return
		end

		local step = Vel * dt - Vector3.new(0, Gravity, 0) * dt * dt
		local result = workspace:Raycast(projectile.Position, step, params)
		if result then
			connection:Disconnect()
			hbSphere.Position = result.Position

			local hitTargetsImpact = hbTypes.hbCheck(character, hbSphere, newProps)
			local hitCharacter = #hitTargetsImpact > 0
			if hitCharacter then
				CombatManager.handleMeleeTaggedAOE(character, hitTargetsImpact, newProps)
			end

			-- Always fire the impact VFX regardless of whether a character was
			-- hit — a shot that only reaches a wall/terrain still needs the
			-- StoneBullet ScaledHit burst ("hit terrain like other
			-- projectiles"), matching Fireball's own always-fire splash call.
			-- hitCharacter tells the client whether to also erupt a terrain
			-- crater (only for wall/ground hits, not on top of the character
			-- that was already given Damage/Block/etc. VFX above).
			hbTypes.replicateFromPoint(result.Position, {
				ModuleName = "Earth",
				FunctionName = "StoneBulletCritical",
				position = result.Position,
				chargeScale = chargeScale,
				hitCharacter = hitCharacter,
				direction = direction, -- the shot's own travel direction — "away from
				-- the caster" for the crater eruption is just this vector continued
				-- outward from the impact point, not a fresh calculation
			}, true, 3)

			Debris:AddItem(hbSphere, .1)
		else
			traveled += step.Magnitude
			projectile.Position += step
			Vel -= Vector3.new(0, Gravity, 0) * dt
		end
	end)

	character.AliveData.SkillActive.Value = false
	character.AliveData.M1.Value = false
end

return StoneBulletServer
