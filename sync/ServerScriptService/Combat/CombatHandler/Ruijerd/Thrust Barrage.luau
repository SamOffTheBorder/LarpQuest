local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local ThrustBarrageAnimation : Animation = script.Instigator

local hbPart = Instance.new("Part")
hbPart.Name = "ThrustBarrageHB"
hbPart.CollisionGroup = "Entity"
hbPart.CanCollide = false
hbPart.CanQuery = true
hbPart.Transparency = 1
hbPart.Color = Color3.new(1,0,0)
hbPart.Size = Vector3.new(3, 3, 8)

local properties = {
	action = "Thrust Barrage",
	category = "MeleeDefaults",
	ModuleName = "Spear",
	FunctionName = "ThrustBarrage",
	blockBreaker = false,
	parriable = true,
	nullParry = true,
	damage = 1.75
}

local ThrustBarrage = {}

--[[
local function rapid(character, hb)
	local hits = workspace:GetPartsInPart(hb)
	local hitTargets = {}

	for _, part in ipairs(hits) do
		local char = part:FindFirstAncestorOfClass("Model")
		if char and char ~= character and string.find(part.Name, "HB")  then
			if not table.find(hitTargets, char) then
				table.insert(hitTargets, char)
				
			end
		end
	end
	if #hitTargets > 0 then CombatManager.handleMeleeTagged(character, hitTargets, properties) end
end
]]

local function rapid(character, hb)
	local hitTargets = hbTypes.hbCheck(character, hb, properties)
	if #hitTargets > 0 then  
		return CombatManager.handleMeleeTaggedAOE(character, hitTargets, properties)
	end
end

function ThrustBarrage.Activate(character)

	character.AliveData.SkillActive.Value = true
	character.AliveData.Combat.Value = true
	
	local hb = hbPart:Clone()
	hb.Parent = workspace.FX
	hb.CFrame = character.HumanoidRootPart.CFrame * CFrame.new(0, 0, -4)
	
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = character.HumanoidRootPart
	weld.Part1 = hb
	weld.Name = "ThrustBarrageHBWeld"
	weld.Parent = character.HumanoidRootPart
	
	local track : AnimationTrack = character.Humanoid.Animator:LoadAnimation(ThrustBarrageAnimation)
	track:AdjustSpeed(1.35)

	if character.AliveData.Stun.Value then track:Stop(); character.AliveData.SkillActive.Value = false; character.AliveData.Combat.Value = false return end

	-- Activate() previously fell through to an unconditional task.wait(5)
	-- after track:Play(), regardless of what the "Attack" marker callback
	-- below did — so a stun/interrupt landing during the windup (between
	-- Play() and the marker firing) left SkillActive/Combat stuck true for
	-- the remaining wait, locking the player out of every other action
	-- (Equip/M1/Heavy/other skills all gate on SkillActive) for up to 5s
	-- regardless of the actual stun duration. `done` now bridges the
	-- marker-callback's cleanup (or a mid-windup interrupt) back to this
	-- function so it returns as soon as the skill actually ends.
	local done = false

	local windupWatcher
	windupWatcher = character.AliveData.Stun:GetPropertyChangedSignal("Value"):Connect(function()
		if not done and character.AliveData.Stun.Value then
			done = true
			track:Stop()
			track:Destroy()
			hb:Destroy()
			weld:Destroy()
			character.AliveData.SkillActive.Value = false
			character.AliveData.Combat.Value = false
		end
	end)

	track:GetMarkerReachedSignal("Attack"):Connect(function(marker)
		if done then return end
		windupWatcher:Disconnect()
		hbTypes.replicateToClient(character, properties, true)
		--Start Rapid

		-- Lets the player end the barrage early by pressing the technique key
		-- again (routed through CombatHandler.server's "Cancel Skill" ->
		-- CombatManager.TryCancelSkill). Registered here (not at Activate's
		-- start) so a cancel can't land during the windup, before the barrage
		-- has actually started — canceled just flips a flag the repeat/until
		-- below already polls every tick via SkillActive.
		local canceled = false
		CombatManager.RegisterCancelableSkill(character, function()
			canceled = true
		end)

		local report
		local i = 30
		repeat
			report = rapid(character, hb)
			i -= 1
			task.wait(.125)
		until i < 1 or canceled or not character.AliveData.SkillActive.Value or character.AliveData.Stun.Value or character.AliveData.HeavyStun.Value or character.AliveData.Parried.Value or report == "Parry" or report == "Counter"

		CombatManager.UnregisterCancelableSkill(character)
		character.AliveData.SkillActive.Value = false
		character.AliveData.Combat.Value = false
		hbTypes.replicateToClient(character, properties, false)
		hb:Destroy()
		weld:Destroy()

		track:Stop()
		track:Destroy()

		done = true
	end)

	track:Play()
	-- Race the animation actually ending against the 5s ceiling, instead of
	-- always sleeping the full 5s — Activate now returns (unblocking the
	-- CombatServer RemoteFunction) as soon as the skill is done or canceled.
	local waited = 0
	while not done and waited < 5 do
		task.wait(.1)
		waited = waited + .1
	end
	windupWatcher:Disconnect()

	-- If neither the "Attack" marker nor the Stun watcher ever fired (e.g. the
	-- animation failed to load/replicate its markers), both of those were the
	-- only paths that clear SkillActive/Combat — falling through here with
	-- `done` still false left SkillActive stuck true forever, silently
	-- blocking every ability (1/2/3) and M1/Heavy afterward, since they all
	-- gate on SkillActive. Same failure shape the Skewering Impact fix
	-- already covers via forceCleanup; mirrored here as a timeout backstop.
	if not done then
		done = true
		track:Stop()
		track:Destroy()
		hb:Destroy()
		weld:Destroy()
		character.AliveData.SkillActive.Value = false
		character.AliveData.Combat.Value = false
	end

	return
end

return ThrustBarrage
