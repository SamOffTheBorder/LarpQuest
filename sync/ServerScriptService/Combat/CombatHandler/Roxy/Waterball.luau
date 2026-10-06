--[[
	Waterball Ability (charged/scaled variant) — a true traveling projectile
	that raycasts each frame, built on Fireball.luau's shape and following
	Stone Bullet.luau's exact charge-hold pattern (this file's structure
	mirrors it almost line for line; see that file's own header comment for
	the full rationale).

	This is the "Magic Critical" cast path (CombatHandler.server.luau routes
	"Magic Critical" to Sets[ItemIndex.Index[equippedWeapon].DefaultSpell]
	.Activate — Mistral's DefaultSpell is "Waterball", so this file, named
	Waterball.luau, IS that Sets["Waterball"] entry). It is a SEPARATE cast
	path from normal M1 Waterball, which stays fully generic through
	M1.luau's MagicM1/MagicM1Start/MagicM1Cancel, dispatching client-side to
	Replicator/Magic/Water.luau's WaterModule.Waterball — untouched by this file.

	Unlike Stone Bullet Critical's full per-emitter VFX rescaling (Trails,
	live spin/standoff math, dedicated scaled-impact assets), Waterball's
	asset tree (Ball/Charge/Release attachments, plain ParticleEmitters, no
	Trails) doesn't support that rig, so this uses a simpler "scale" — the
	charge orb's Size tweens up over the hold, chargeScale scales damage/
	hitbox size/range, and the launched projectile's own Size is scaled to
	match at fire time. No per-emitter NumberSequence rescaling.
]]

local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local ChatService = game:GetService("Chat")

local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)
local ToolManager = require(game.ServerScriptService.PlayerData.ToolManager)
local InventoryManager = require(game.ServerScriptService.PlayerData.InventoryManager)
local itemIndex = require(RS.Modules.Index.Items)
local MagicIndex = require(RS.Modules.Index.MagicSpells)

local Events = RS:WaitForChild("Events")
local CombatServer : RemoteFunction = Events.CombatServer

local function getPrimaryWeapon(character)
	local weapons = ToolManager.dataBase.modelNames[character]
	if weapons and #weapons > 0 then
		return weapons[1]
	end
	return nil
end

local MAX_CHARGE_SCALE = 4 -- Waterball scales less aggressively than Stone Bullet's 6x — a water spell reads better as "swells up," not "grows enormous"
local MAX_CHARGE_TIME = 5 -- seconds held to reach MAX_CHARGE_SCALE
local MIN_CAST_TIME = 1 -- floor on how fast this Ability can ever resolve, mirrors Stone Bullet.luau
local CHARGE_CURVE_EXPONENT = 2.2 -- same back-loaded curve as Stone Bullet.luau

-- Base range pinned to Mistral's own HBCasting.Range — Roxy's only Water wand
-- today, but kept as a named constant (not read off whatever's equipped) for
-- the same reason Stone Bullet.luau pins to Hand Cast: the Ability's reach is
-- a constant baseline, only damage scales with the equipped weapon.
local BASE_RANGE = itemIndex.Index["Mistral"].HBCasting.Range

local properties = {
	action = "WaterballCritical",
	category = "Water", -- lets handleMeleeTaggedAOE's ReplicatorClient dispatch through to Water.luau's Damage/Block/Parry hit VFX
	ModuleName = "Water",
	FunctionName = "WaterballCritical",
	blockBreaker = true,
	parriable = true,
	nullParry = false,
}

local hbPartSphereBase = Instance.new("Part")
hbPartSphereBase.Shape = Enum.PartType.Ball
hbPartSphereBase.Name = "WaterballCriticalHB"
hbPartSphereBase.CollisionGroup = "Entity"
hbPartSphereBase.CanCollide = false
hbPartSphereBase.CanQuery = true
hbPartSphereBase.Transparency = 1
hbPartSphereBase.Anchored = true
hbPartSphereBase.Color = Color3.fromRGB(60, 140, 255)

local BASE_HB_SIZE = 5 -- matches the plain Waterball's own Radius

local MaxTime = 4
local Speed = 150
local Gravity = 40

local WaterballServer = {}

function WaterballServer.Activate(character, data)
	local playerItem = InventoryManager.dataBase.equippedItem[character] or getPrimaryWeapon(character)
	if not playerItem or not itemIndex.Index[playerItem] then
		warn("[Waterball Ability] No equipped Magic weapon found for " .. character.Name)
		return
	end

	local baseDamage = itemIndex.Index[playerItem].Damage

	character.AliveData.SkillActive.Value = true
	character.AliveData.M1.Value = true

	local hrp = character:WaitForChild("HumanoidRootPart")
	local player = Players:GetPlayerFromCharacter(character)

	-- Charge-start VFX: status 1 in WaterModule.WaterballCritical.
	hbTypes.replicateToAllClients(character, {
		ModuleName = "Water",
		FunctionName = "WaterballCritical",
		itemName = playerItem,
	}, true, 1)

	-- Full incantation, spoken in sections across the charge (the M1 gets the
	-- truncated two-section M1Chant instead — see M1.luau's sayM1ChantSection).
	-- Same Chat:Chat bubble CombatHandler.server.luau uses for ability casts.
	--
	-- The LAST entry of ChantSections is this spell's *release line* — the line
	-- said when the shot actually fires — not an ordinary scheduled beat. See
	-- MagicSpells.luau's ChantSections schema comment: that's a general
	-- convention for any Critical with a sectioned chant, not Waterball-only.
	-- So the scheduled thread below walks only sections 1 .. #sections-1; the
	-- closing line is owned by the launch path further down.
	--
	-- Why: an early release used to just cancel the thread, so a short hold
	-- said the opening sections and then fell silent — Roxy fired a spell she
	-- never finished naming. Now a short hold recites an abbreviated
	-- incantation that still lands on the spell's name.
	--
	-- Gap stays MAX_CHARGE_TIME / #sections (counting the release line) rather
	-- than being respread over the shorter list, so a full hold's pacing is
	-- bit-for-bit what it was before this change.
	local chargeCancelled = false
	local releaseLine = nil
	local releaseLineSaid = false
	do
		local sections = MagicIndex.Magic["Waterball"] and MagicIndex.Magic["Waterball"].ChantSections
		-- Positional, never a literal string match — any future spell's sections
		-- inherit this with no new code.
		releaseLine = sections and sections[#sections]

		-- No ChantSections (or a single-entry one that's nothing but its own
		-- release line) means no scheduled beats to run — the cast just stays
		-- silent until the launch path says the release line, if there is one.
		if sections and #sections > 1 then
			task.spawn(function()
				local gap = MAX_CHARGE_TIME / #sections
				for i = 1, #sections - 1 do
					if chargeCancelled then return end
					ChatService:Chat(character, sections[i])
					task.wait(gap)
				end

				-- Reached the end of the lead-in with the hold still going: say
				-- the release line on schedule so a full hold is unchanged, and
				-- flag it so the launch path doesn't repeat it. Both paths run
				-- concurrently (this thread vs. the main Activate coroutine),
				-- which is exactly why the flag exists.
				if chargeCancelled or releaseLineSaid then return end
				releaseLineSaid = true
				ChatService:Chat(character, releaseLine)
			end)
		end
	end

	-- Hold-timing: identical shape to Stone Bullet.luau's own block-and-wait.
	local heldTime = 0
	local clientAimDirection = nil
	if player then
		local ok, result = pcall(function()
			return CombatServer:InvokeClient(player, "Waterball Charge", MAX_CHARGE_TIME)
		end)
		if ok and typeof(result) == "table" and typeof(result.heldTime) == "number" then
			heldTime = result.heldTime
			if typeof(result.direction) == "Vector3" then
				clientAimDirection = result.direction
			end
		end
	end
	heldTime = math.clamp(heldTime, 0, MAX_CHARGE_TIME)

	-- Hold's over — stop any lead-in sections that haven't been said yet, so a
	-- short hold doesn't keep reciting after the shot has already launched.
	-- Sections already spoken stand as spoken: Chat:Chat renders a complete
	-- bubble instantly, so there's nothing in flight to truncate. What's cut
	-- is the remaining schedule.
	chargeCancelled = true

	if heldTime < MIN_CAST_TIME then
		task.wait(MIN_CAST_TIME - heldTime)
	end

	local heldFraction = math.clamp(heldTime / MAX_CHARGE_TIME, 0, 1)
	local chargeScale = 1 + (heldFraction ^ CHARGE_CURVE_EXPONENT) * (MAX_CHARGE_SCALE - 1)

	local direction = clientAimDirection or (data and data.direction)
	if typeof(direction) ~= "Vector3" or direction.Magnitude < 0.01 then
		direction = hrp.CFrame.LookVector
	else
		direction = direction.Unit
	end

	direction = hbTypes.applyAimAssist(character, hrp.Position, direction)

	local newProps = table.clone(properties)
	newProps.damage = baseDamage * (chargeScale * .8)
	newProps.chargeScale = chargeScale
	newProps.itemName = playerItem
	newProps.direction = direction

	-- Release line — the spell finally names itself, at FIRE time rather than
	-- at release time. A tap released at 0.2s still waits out MIN_CAST_TIME,
	-- so saying it on release would put the word a full second ahead of the
	-- projectile; said here, it lands with the shot.
	--
	-- releaseLineSaid guards the boundary case where a near-max hold let the
	-- scheduled thread reach it first — say it exactly once per cast.
	if releaseLine and not releaseLineSaid then
		releaseLineSaid = true
		ChatService:Chat(character, releaseLine)
	end

	-- Launch: status 2 in WaterModule.WaterballCritical.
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
				ModuleName = "Water",
				FunctionName = "WaterballCritical",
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

			hbTypes.replicateFromPoint(result.Position, {
				ModuleName = "Water",
				FunctionName = "WaterballCritical",
				position = result.Position,
				chargeScale = chargeScale,
				hitCharacter = hitCharacter,
				direction = direction,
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

return WaterballServer
