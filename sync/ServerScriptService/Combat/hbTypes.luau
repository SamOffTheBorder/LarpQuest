local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")
local StructureManager = require(game.ServerScriptService.Combat.StructureManager)
local ServerSettings = require(game.ServerScriptService.Server.ServerSettings)

local Events = RS:WaitForChild("Events")
local ReplicatorClient : RemoteEvent = Events.ReplicatorClient

local hbTypes = {}

-- Allowlist of hbTypes functions a CLIENT is permitted to invoke through this
-- remote. Everything in this module is a field on the same table, so the
-- unrestricted `hbTypes[hbType](...)` this used to do handed clients a call
-- into ANY function here — including the damage-dealing hitbox resolvers
-- (magnitudeCheck, hbCheck, applyAimAssist, ...) with fully attacker-chosen
-- arguments. These three are the only ones clients legitimately send, and all
-- three are pure VFX replication. Server-side callers are unaffected: they call
-- hbTypes.foo() directly and never go through this remote.
local CLIENT_ALLOWED_HB_TYPES = {
	replicateToClient = true,
	replicateToSingleClient = true,
	replicateToAllClients = true,
}

ReplicatorClient.OnServerEvent:Connect(function(player, hbType : string, properties, active : boolean, status, distance) --Used in order to send out VFX to clients From a specific client
	-- Also guards the raw-index crash: a nonexistent hbType used to error on the
	-- server thread, so any client could spam malformed names to generate errors.
	if type(hbType) ~= "string" or not CLIENT_ALLOWED_HB_TYPES[hbType] then return end
	if type(properties) ~= "table" then return end

	local character = player.Character
	if not character then return end

	hbTypes[hbType] (character, properties, active, status, distance)
end)

function hbTypes.replicateToSingleClient(character, properties, active, status)
	local player = Players:GetPlayerFromCharacter(character)
	if not player then return end
	
	local props = table.clone(properties)
	props.active = active
	props.status = status
	props.character = character
	if not character and not character:FindFirstChild("HumanoidRootPart") then return end
	ReplicatorClient:FireClient(player, props.ModuleName, props.FunctionName, props)
end

function hbTypes.replicateToClient(character, properties, active : boolean, status, distance)
	local props = table.clone(properties)
	props.active = active or properties.active
	props.status = status or properties.status
	props.character = character
	for _, player in pairs(Players:GetPlayers()) do
		if not player and not player.Character and not player.Character:FindFirstChild("HumanoidRootPart") then return end
		if player and player.Character and player.Character:FindFirstChild("HumanoidRootPart") and (player.Character.HumanoidRootPart.Position - character.HumanoidRootPart.Position).Magnitude < (distance or 300) then
			ReplicatorClient:FireClient(player, props.ModuleName, props.FunctionName, props)
		end
	end
end

function hbTypes.replicateToTargets(character, properties, active, status)
	
	local props = table.clone(properties)
	props.active = active
	props.status = status
	props.character = character
	--if Players:GetPlayerFromCharacter(character) then
	--	ReplicatorClient:FireClient(Players:GetPlayerFromCharacter(character), props.ModuleName, props.FunctionName, props)
	--end
	
	for i = 1, #props.hitTargets, 1 do		
		if not props.hitTargets[i] and not props.hitTargets[i]:FindFirstChild("HumanoidRootPart") then return end
		if Players:GetPlayerFromCharacter(props.hitTargets[i]) then
			ReplicatorClient:FireClient(Players:GetPlayerFromCharacter(props.hitTargets[i]), props.ModuleName, props.FunctionName, props)
		end
	end
end

function hbTypes.replicateToAllClients(character, properties, active, status) --Should be used for global events like terrain changes and stuff

	local props = table.clone(properties)
	props.active = active
	props.character = character
	props.status = status

	ReplicatorClient:FireAllClients(props.ModuleName, props.FunctionName, props)
end

function hbTypes.replicateFromPoint(pointPosition, properties, active, status, distance)
	local props = table.clone(properties)
	props.active = active
	props.status = status
	props.pointPosition = pointPosition
	
	for _, player in pairs(Players:GetChildren()) do
		if not player and not player.Character and not player.Character:FindFirstChild("HumanoidRootPart") then return end
		if distance == false or ((player.Character.HumanoidRootPart.Position - pointPosition).Magnitude < (distance or 300)) then
			ReplicatorClient:FireClient(player, props.ModuleName, props.FunctionName, props)
		end
	end
end

--========== ^^ Replication ^^ ==========--
--========== vv Hit Box Types vv ==========--

-- Line-of-sight against destructible structures (domes/walls/future cover).
-- Include-filtered to workspace.Structures ONLY, so this is a no-op everywhere
-- else in the game: empty folder -> Include filter matches nothing -> every
-- query is "visible". Structures occlude both directions (attacker -> target
-- and target -> attacker are the same ray reversed), consistent with design
-- Decision 5 (sealed both ways).
local structuresRaycastParams = RaycastParams.new()
structuresRaycastParams.FilterType = Enum.RaycastFilterType.Include
structuresRaycastParams.FilterDescendantsInstances = { workspace.Structures }

function hbTypes.structureLineOfSight(fromPosition : Vector3, toPosition : Vector3)
	local direction = toPosition - fromPosition
	local result = workspace:Raycast(fromPosition, direction, structuresRaycastParams)
	if not result then
		return true, nil
	end
	return false, result.Instance
end

-- Applies a directional hit's damage to whichever panel occluded it, then
-- passes any overkill on to `target` through the NORMAL resolution chain
-- (CombatManager.handleMeleeTaggedTarget) so block, parry, i-frames, and
-- friendly fire all still apply to the overkill the same way they would to a
-- direct hit (task 4.1). Deliberately does NOT change magnitudeCheck's return
-- shape or touch any of its ~15 call sites across the roster — this is a
-- second, separate call into combat resolution, not a rerouted first one.
--
-- CombatManager requires hbTypes at module scope, so requiring CombatManager
-- back at hbTypes' own module scope would be circular; required lazily here
-- instead, by which point both modules are already fully loaded.
--
-- No-ops if the hit part isn't a tracked panel (already destroyed between the
-- raycast and this call) or if the attacker's properties table declares no
-- damage.
function hbTypes.applyStructureHit(attacker, target, hitPart, properties, hitPosition)
	if not hitPart or not properties or not properties.damage then return end

	local handle, panel = StructureManager.resolvePart(hitPart)
	if not handle or not panel then return end

	local classMultiplier = StructureManager.classMultiplier(properties)
	local effectiveDamage = properties.damage * classMultiplier * ServerSettings.DamageMultiplier
	local overkill = StructureManager.applyDamage(handle, panel, effectiveDamage, hitPosition)

	if overkill and overkill > 0 and target then
		-- Undo the class-multiplier/DamageMultiplier scaling before handing this
		-- back to handleMeleeTaggedTarget: it applies ServerSettings.DamageMultiplier
		-- itself (CombatManager.luau's calculateDmg call sites), and re-scaling by
		-- the structure's class multiplier a second time would double-count it.
		local overkillProps = table.clone(properties)
		overkillProps.damage = overkill / (classMultiplier * ServerSettings.DamageMultiplier)
		local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
		CombatManager.handleMeleeTaggedTarget(attacker, target, overkillProps)
	end

	return overkill
end

-- Direct hit on a structure panel, independent of whether any entity is
-- behind it. Fixes a real gap: structureLineOfSight/applyStructureHit (above)
-- only ever run INSIDE the entity loop in magnitudeCheck and friends, which
-- means a panel only ever took damage when it happened to be occluding a shot
-- meant for a character behind it -- swinging or casting straight at a bare
-- panel with nobody standing behind it never triggered ANY check. This runs
-- once per attack (not once per entity), raycasting from `checkPosition`
-- along `forwardDirection` out to `range` against workspace.Structures only,
-- so a panel takes damage from being struck directly, the way a wall should.
--
-- Safe to call unconditionally even with no structure standing: an empty
-- workspace.Structures means the raycast never hits anything, so this is a
-- no-op exactly like structureLineOfSight is.
function hbTypes.checkDirectStructureHit(character, checkPosition, forwardDirection, range, properties)
	if not properties.damage or not range or range <= 0 then return end

	local result = workspace:Raycast(checkPosition, forwardDirection * range, structuresRaycastParams)
	if not result then return end

	-- result.Position is the true surface impact point -- passed through so the
	-- client carves its damage geometry exactly where the swing/shot landed.
	hbTypes.applyStructureHit(character, nil, result.Instance, properties, result.Position)
end

-- M1's hit detection is entirely client-reported (the client does its own
-- GetPartsInPart overlap against "HB"-named parts and sends the resulting
-- character list as `hbData`; nothing server-side re-checks that geometry).
-- That means structure panels -- which never have an "HB" part and were never
-- going to appear in the client's reported hbData regardless -- were
-- completely invisible to M1 damage. `damageProperties` (when the caller has
-- it available) lets this run one small SERVER-OWNED raycast toward the
-- swing direction against workspace.Structures only, so a panel takes real
-- M1 damage without trusting anything new from the client -- the client
-- can't claim to have hit a panel that isn't actually there, since the
-- raycast is authoritative.
function hbTypes.magnitudeRangeCheck(character, hbData, range, props, damageProperties)
	if damageProperties then
		hbTypes.checkDirectStructureHit(
			character,
			character.HumanoidRootPart.Position,
			character.HumanoidRootPart.CFrame.LookVector,
			range,
			damageProperties
		)
	end

	for i = #hbData, 1, -1 do
		if ((hbData[i].HumanoidRootPart.Position - character.HumanoidRootPart.Position).magnitude > range) or (props.NoRagdollM1 and hbData[i].AliveData.Ragdoll.Value) then
			table.remove(hbData, i)
		end
	end
	return hbData
end



function hbTypes.magnitudeCheck(character, properties, attackType : "Target or AOE", positionOverride)
	local live = workspace.Entities:GetChildren()
	local forwardDirection = character.HumanoidRootPart.CFrame.LookVector
	local abs = math.abs

	local checkPosition = positionOverride or character.HumanoidRootPart.Position
	local checkCFrame = positionOverride and CFrame.new(positionOverride) or character.HumanoidRootPart.CFrame

	-- Direct hit on a bare panel, independent of whether an entity is behind
	-- it (see checkDirectStructureHit's comment).
	--
	-- fullAOE takes the radial form instead: a single forward raycast would
	-- under-count a blast that engulfs several panels. applyCoverageDamage in
	-- the entity loop below is NOT sufficient on its own -- it only runs once
	-- per living entity, and only damages panels lying between the blast and
	-- that entity, so a radial attack detonated against a fortress with nobody
	-- inside it took nothing off the structure at all. Same gap 4.1a fixed for
	-- directional attacks, in the radial path.
	if properties.fullAOE then
		hbTypes.applyStructureRadial(character, checkPosition, properties.range, properties)
	else
		hbTypes.checkDirectStructureHit(character, checkPosition, forwardDirection, properties.range, properties)
	end

	local toReturnTabs = {}
	local entitiesWithDistances = {}

	for _, entity in pairs(live) do
		if entity == character and properties.targetUser == false then continue end
		local hrp = entity:FindFirstChild("HumanoidRootPart")
		if hrp and (entity.AliveData.Cutscene.Value == false or properties.MagnitudeCheckOverride) then
			-- Radial attacks (fullAOE) mitigate by coverage fraction (Decision 4) --
			-- some panels absorb, some damage leaks through -- rather than the
			-- binary blocked/visible check directional attacks use below. A blast
			-- origin inside a structure faces no panels on the line to a target
			-- outside it, so applyCoverageDamage naturally returns 1 (no
			-- mitigation) with no special-casing needed here.
			--
			-- reachedFraction < 1 is applied directly here (mirroring
			-- applyStructureHit's pattern) rather than threaded through the return
			-- value, since magnitudeCheck's return shape stays bare Models for all
			-- ~15 existing call sites (task 4.1/4.2 scope note). A
			-- partially-mitigated target is excluded from the normal return so the
			-- caller's own handleMeleeTaggedAOE loop doesn't ALSO apply the full,
			-- un-mitigated damage on top.
			if properties.fullAOE and properties.damage then
				local classMultiplier = StructureManager.classMultiplier(properties)
				local effectiveDamage = properties.damage * classMultiplier * ServerSettings.DamageMultiplier
				local reachedFraction = StructureManager.applyCoverageDamage(checkPosition, hrp.Position, effectiveDamage)
				if reachedFraction < 1 then
					if reachedFraction > 0 then
						local mitigatedProps = table.clone(properties)
						mitigatedProps.damage = (effectiveDamage * reachedFraction) / (classMultiplier * ServerSettings.DamageMultiplier)
						local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
						CombatManager.handleMeleeTaggedTarget(character, entity, mitigatedProps)
					end
					continue
				end
			else
				local visible, hitPart = hbTypes.structureLineOfSight(checkPosition, hrp.Position)
				if not visible then
					hbTypes.applyStructureHit(character, entity, hitPart, properties)
					continue
				end
			end

			-- Vector from character to target
			local toTarget = (hrp.Position - checkPosition).Unit

			-- Dot product for directional check
			local isInFront = forwardDirection:Dot(toTarget) > math.cos(math.rad(properties.angle or 60))
			if isInFront or properties.fullAOE then
				local distance = (hrp.Position - checkPosition).magnitude
				local isInRange = distance < properties.range
				local isWithinBox = true

				if properties.range then
					isWithinBox = isWithinBox and (checkCFrame:Inverse() * hrp.CFrame).Z < properties.range
				end

				if isInRange and isWithinBox then
					-- COLLECT ONLY — sorting/returning happens after the loop
					table.insert(entitiesWithDistances, {
						entity = entity,
						distance = distance,
					})
				end
			end
		end
	end

	-- Sort by distance (closest first)
	table.sort(entitiesWithDistances, function(a, b)
		return a.distance < b.distance
	end)

	if attackType == "Target" then --Handles singles: closest valid target, not first found
		return entitiesWithDistances[1] and entitiesWithDistances[1].entity or nil
	else --Handles AOE
		for _, data in ipairs(entitiesWithDistances) do
			table.insert(toReturnTabs, data.entity)
		end
		return toReturnTabs
	end
end


function hbTypes.magnitudeCheckWithYConstraint(character, properties, attackType, positionOverride)
	local live = workspace.Entities:GetChildren()
	local characterPosition = positionOverride or character.HumanoidRootPart.Position
	local forwardDirection = character.HumanoidRootPart.CFrame.LookVector
	local toReturnTabs = {}

	-- Default values
	local range = properties.range or 50
	local angle = properties.angle or 60
	local maxYDistance = properties.maxYDistance or 8
	local fullAOE = properties.fullAOE or false

	-- Direct hit on a bare panel, independent of whether an entity is behind
	-- it (see checkDirectStructureHit's comment).
	if not fullAOE then
		hbTypes.checkDirectStructureHit(character, characterPosition, forwardDirection, range, properties)
	end

	-- Convert angle to radians for dot product calculation
	local angleRad = math.rad(angle)
	local cosAngle = math.cos(angleRad)

	for _, entity in pairs(live) do
		local hrp = entity:FindFirstChild("HumanoidRootPart")
		if hrp and entity ~= character and entity.AliveData.IFrame.Value == false then
			local visible, hitPart = hbTypes.structureLineOfSight(characterPosition, hrp.Position)
			if not visible then
				hbTypes.applyStructureHit(character, entity, hitPart, properties)
				continue
			end

			local targetPosition = hrp.Position

			-- Calculate horizontal distance (ignoring Y)
			local horizontalDistance = math.sqrt(
				(targetPosition.X - characterPosition.X)^2 + 
					(targetPosition.Z - characterPosition.Z)^2
			)

			-- Calculate Y distance (vertical difference)
			local yDistance = math.abs(targetPosition.Y - characterPosition.Y)

			-- Check if target is within horizontal range
			local isInRange = horizontalDistance <= range

			-- Check if target is within Y distance constraint
			local isWithinYDistance = yDistance <= maxYDistance

			-- Check if target is within the angle cone (or full AOE)
			local isInAngle = fullAOE
			if not fullAOE then
				local toTarget = (Vector3.new(targetPosition.X, characterPosition.Y, targetPosition.Z) - 
					Vector3.new(characterPosition.X, characterPosition.Y, characterPosition.Z)).Unit
				local dotProduct = forwardDirection:Dot(toTarget)
				isInAngle = dotProduct >= cosAngle
			end

			-- Optional debug information
			if properties.debug and isInRange and isWithinYDistance then
				print(string.format("Target: %s, H-Dist: %.2f, Y-Dist: %.2f, In Angle: %s", 
					entity.Name, horizontalDistance, yDistance, tostring(isInAngle)))
			end

			-- Add target if all conditions are met
			if isInRange and isWithinYDistance and isInAngle then
				if attackType == "Target" then return entity end
				table.insert(toReturnTabs, entity)
			end
		end
	end

	return toReturnTabs
end

function hbTypes.magnitudeCheckTwo(character, properties, attackType)
	local checkPosition = character.HumanoidRootPart.Position - Vector3.new(0, 3, 0)

	-- Direct hit on a bare panel, independent of whether an entity is behind
	-- it (see checkDirectStructureHit's comment). magnitudeCheckTwo has no
	-- angle/cone concept of its own, so LookVector is the closest thing to a
	-- "swing direction" available here.
	hbTypes.checkDirectStructureHit(character, checkPosition, character.HumanoidRootPart.CFrame.LookVector, properties.range, properties)

	-- Check entities
	local toReturnTabs = {}
	for _, entity in pairs(workspace.Entities:GetChildren()) do
		local hrp = entity:FindFirstChild("HumanoidRootPart")
		if hrp and entity.AliveData.IFrame.Value == false and (hrp.Position - checkPosition).Magnitude <= properties.range then
			local visible, hitPart = hbTypes.structureLineOfSight(checkPosition, hrp.Position)
			if not visible then
				hbTypes.applyStructureHit(character, entity, hitPart, properties)
				continue
			end
			table.insert(toReturnTabs, entity)
		end
	end

	return toReturnTabs
end

function hbTypes.weldHB(character, hb, attackType : "Target or AOE", connection : boolean)
	if connection then
		
	else
		hbTypes.hbConnections[character]:Disconnect()
	end
end

-- Soft aim-assist for fired projectiles (Fireball/Stone Bullet Critical):
-- nudges a raw aim direction toward the nearest valid target's HumanoidRootPart
-- when it's already within a small cone of them, rather than leaving the shot
-- to fly exactly along the raw mouse ray. Most useful under shift-lock, where
-- the camera (and so the aim ray) is constrained to sit directly behind the
-- character's shoulder instead of swinging freely to track a moving target.
-- ASSIST_ANGLE is intentionally tight — this is meant to forgive a near-miss,
-- not aim the shot for the player.
local ASSIST_ANGLE = 6 -- degrees
local ASSIST_RANGE = 100

function hbTypes.applyAimAssist(character, origin, direction)
	local live = workspace.Entities:GetChildren()
	local cosAssistAngle = math.cos(math.rad(ASSIST_ANGLE))

	local bestTarget = nil
	local bestDot = cosAssistAngle

	for _, entity in pairs(live) do
		if entity ~= character then
			local hrp = entity:FindFirstChild("HumanoidRootPart")
			local aliveData = entity:FindFirstChild("AliveData")
			if hrp and aliveData and not aliveData.IFrame.Value then
				local toTarget = hrp.Position - origin
				local distance = toTarget.Magnitude
				if distance >= 0.01 and distance <= ASSIST_RANGE then
					local dot = direction:Dot(toTarget.Unit)
					if dot > bestDot then
						bestDot = dot
						bestTarget = hrp
					end
				end
			end
		end
	end

	if not bestTarget then return direction end
	return (bestTarget.Position - origin).Unit
end

-- Volume-based structure damage, for attacks whose hit detection is a real
-- hitbox PART rather than a magnitude/angle query -- Fireball, Purple
-- Fireball, Waterball, Stone Bullet, Thrust Barrage, Storm Volley, Skewering
-- Impact, Backstep Slice, Longsword of Light, Dazed Feint. Every one of those
-- resolves through hbCheck below, which matches targets by looking for parts
-- named "HB" inside a Model with AliveData. Structure panels have neither, so
-- before this they were completely invisible to that entire class of attack:
-- an AoE could detonate flush against a dome and take nothing off it.
--
-- The magnitudeCheck family's checkDirectStructureHit solves the same problem
-- with a single forward raycast, which is right for a directional attack but
-- wrong here -- a blast has volume, and one ray would hit exactly one panel of
-- a dome the explosion actually engulfs. This overlaps the SAME hitbox part
-- the attack already uses against workspace.Structures only, so the damaged
-- panels are exactly the ones the blast geometrically touches.
--
-- Each distinct panel takes the hit once, no matter how many of its parts the
-- overlap returns (dome wedges are multi-part -- see StructureManager's
-- partToPanel). Overkill is deliberately NOT forwarded to anyone: the entity
-- damage for this attack is resolved separately by hbCheck's own target list,
-- through the normal chain, so forwarding here would double-count.
--
-- Safe to call with nothing standing: an empty workspace.Structures means the
-- overlap returns nothing and this is a no-op, exactly like
-- structureLineOfSight and checkDirectStructureHit are.
local structuresOverlapParams = OverlapParams.new()
structuresOverlapParams.FilterType = Enum.RaycastFilterType.Include
structuresOverlapParams.FilterDescendantsInstances = { workspace.Structures }
structuresOverlapParams.MaxParts = 0

-- Closest point on `part`'s box to `fromPosition`, in world space. Used to
-- give volume-based (non-raycast) structure hits a believable impact point:
-- clamping the query position into the part's own local box and mapping it
-- back out lands on the face the blast actually pressed against.
local function closestPointOnPart(part, fromPosition)
	local localPoint = part.CFrame:PointToObjectSpace(fromPosition)
	local half = part.Size * 0.5
	local clamped = Vector3.new(
		math.clamp(localPoint.X, -half.X, half.X),
		math.clamp(localPoint.Y, -half.Y, half.Y),
		math.clamp(localPoint.Z, -half.Z, half.Z)
	)
	return part.CFrame:PointToWorldSpace(clamped)
end

-- Radial equivalent of checkDirectStructureHit, for fullAOE magnitudeCheck
-- attacks (Frost Nova, Lightning, Sword Kings Tempest, Superds Curse, Soul
-- Piercer, Earth Lance). Damages every panel within `radius` of the blast
-- centre, whether or not any entity is present to occlude -- see the call
-- site in magnitudeCheck for why the entity-loop coverage pass doesn't cover
-- this case.
--
-- Panels inside the blast take the hit directly here; the separate
-- applyCoverageDamage pass in the entity loop handles how much of the blast
-- REACHES each target through whatever is still standing between them. Those
-- are two different questions (what the blast breaks vs. what it mitigates
-- to), so both running is correct rather than double-counting: a panel
-- outside the radius but between blast and target still mitigates without
-- taking radial damage, and a panel inside the radius takes damage even with
-- no target behind it at all.
-- Shared body of both volume-based structure hits below. They differ ONLY in
-- how they gather candidate parts (a radius query vs. an overlap against the
-- attack's own hitbox part) and in what counts as the blast centre; the
-- resolve/dedup/damage half was byte-identical in both, which meant any fix
-- to the ordering or dedup semantics had to be made twice and could silently
-- diverge.
--
-- Collects distinct panels FIRST, then damages them, so a panel destroyed
-- mid-loop (or its neighbours killed by splash) can never be resolved and
-- struck a second time from another of its own parts in the same blast.
local function damagePanelsFromParts(parts, blastCentre, properties)
	if #parts == 0 then return end

	local classMultiplier = StructureManager.classMultiplier(properties)
	local effectiveDamage = properties.damage * classMultiplier * ServerSettings.DamageMultiplier

	local struck = {}
	local ordered = {}
	for _, part in ipairs(parts) do
		local handle, panel = StructureManager.resolvePart(part)
		if handle and panel and not struck[panel] then
			struck[panel] = true
			-- A blast has no single ray impact point, so the closest point on the
			-- struck part to the blast centre stands in for one: that IS the spot
			-- the explosion pressed hardest against, so carving there makes a
			-- wall erode facing the blast rather than from its own centre.
			table.insert(ordered, {
				handle = handle,
				panel = panel,
				hitPosition = closestPointOnPart(part, blastCentre),
			})
		end
	end

	for _, entry in ipairs(ordered) do
		-- Re-check hp: a panel collected above may since have been killed by a
		-- neighbour's splash earlier in this same loop. applyDamage already
		-- no-ops on a dead panel, but skipping keeps the intent explicit.
		if entry.panel.hp > 0 then
			StructureManager.applyDamage(entry.handle, entry.panel, effectiveDamage, entry.hitPosition)
		end
	end
end

function hbTypes.applyStructureRadial(character, origin, radius, properties)
	if not properties or not properties.damage or not radius or radius <= 0 then return end

	damagePanelsFromParts(
		workspace:GetPartBoundsInRadius(origin, radius, structuresOverlapParams),
		origin,
		properties
	)
end

function hbTypes.applyStructureAOE(character, hb, properties)
	if not hb or not properties or not properties.damage then return end

	damagePanelsFromParts(
		workspace:GetPartsInPart(hb, structuresOverlapParams),
		hb.Position,
		properties
	)
end

function hbTypes.hbCheck(character, hb, properties)
	-- Structure damage runs off the same hitbox volume, before target
	-- collection. `properties` is optional so the ~10 existing call sites that
	-- don't pass it keep working unchanged; the ones that do pass it get panel
	-- damage with no other behaviour change.
	if properties then
		hbTypes.applyStructureAOE(character, hb, properties)
	end

	local hits = workspace:GetPartsInPart(hb)
	local hitTargets = {}
	for _, part in ipairs(hits) do
		local char = part:FindFirstAncestorOfClass("Model")
		if char and char ~= character and string.find(part.Name, "HB") and char.AliveData.IFrame.Value == false  then
			if not table.find(hitTargets, char) then
				table.insert(hitTargets, char)
			end
		end
	end
	return hitTargets
end

function hbTypes.findTargetInPart(part : Part)
	--if part ~= "HumanoidRootPart" then return end
	local char = part:FindFirstAncestorOfClass("Model")
	if not char or not char:FindFirstChild("AliveData") then return end
	if part.Name ~= "HB" and char.AliveData.IFrame.Value == false then return end
	return part.Parent
end

function hbTypes.headShotOrBodyShotInPart(part : Part)
	local char = part:FindFirstAncestorOfClass("Model")
	if not char or not char:FindFirstChild("AliveData") then return end

	if not string.find(part.Name, "HB") or char.AliveData.IFrame.Value == true then return end

	return char, part.Name
end

return hbTypes