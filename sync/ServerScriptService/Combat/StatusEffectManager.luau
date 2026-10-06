local Debris = game:GetService("Debris")

local StatusEffectCatalog = require(game.ReplicatedStorage.Modules.Index.StatusEffectCatalog)
local hbTypes = require(game.ServerScriptService.Combat.hbTypes)

local cylinder = Instance.new("Part")
cylinder.Shape = Enum.PartType.Cylinder
cylinder.Orientation = Vector3.new(0, 0, 90)
cylinder.Color = Color3.new(0.278431, 0.772549, 1)
cylinder.Anchored = true
cylinder.Size = Vector3.new(2, 10, 10)
cylinder.Transparency = 1
cylinder.CanCollide = false
cylinder.CanTouch = true
cylinder.CanQuery = false

local StatusEffectManager = {}

StatusEffectManager.currentAffectedEntities = {}

StatusEffectManager.generalFuncs = {
	Damage = function(target, properties) --Properties are from the initial skill/technique/magic that called this function
		local targetData = StatusEffectManager.currentAffectedEntities[target]
		local effectData = StatusEffectCatalog.Index[properties.effectName]
		local Humanoid : Humanoid = target:FindFirstChild("Humanoid")
		-- Humanoid:TakeDamage(properties.effectDamage or effectData.Damage)
		-- vv for Constant Damage vv
		if not targetData or not Humanoid then return end

		hbTypes.replicateToAllClients(target, {ModuleName = "StatusEffects", FunctionName = properties.effectName, Duration = targetData.EffectsActive[properties.effectName].LingerTimer}, true)
		
		task.spawn(function()	
			while targetData.EffectsActive[properties.effectName].LingerTimer > 0 do
				if not Humanoid then return end
				task.wait(effectData.TickTime)
				if effectData.EffectType == "Constant" then
					Humanoid:TakeDamage(properties.effectDamage or effectData.Damage)
				elseif  effectData.EffectType == "Percentage" then
					Humanoid:TakeDamage(Humanoid.MaxHealth * (properties.effectDamage or effectData.Damage))
				end
				if not targetData.EffectsActive[properties.effectName].InsideSplashArea then
					targetData.EffectsActive[properties.effectName].LingerTimer -= effectData.TickTime
				end
				
			end
			
			targetData.EffectsActive[properties.effectName] = nil
			hbTypes.replicateToAllClients(target, {ModuleName = "StatusEffects", FunctionName = properties.effectName}, false)
		end)
		--[[
		for i = effectData.LingerTime, 0, -effectData.TickTime do
			task.wait(effectData.TickTime)
			if effectData.EffectType == "Constant" then
				Humanoid:TakeDamage(properties.effectDamage or effectData.Damage)
			elseif  effectData.EffectType == "Percentage" then
				Humanoid:TakeDamage(Humanoid.MaxHealth * (properties.effectDamage or effectData.Damage))
			end
		end
		]]
	end,
	
	Speed = function(target, properties)
		local effectData = StatusEffectCatalog.Index[properties.effectName]
		local speedObject : NumberValue = target.AliveData:FindFirstChild("Speed")
		
	end,
	
	Stun = function(target, properties)
		local effectData = StatusEffectCatalog.Index[properties.effectName]
	end,
	
	AffectedEffectCheck = function(target, properties)
		local targetData = StatusEffectManager.currentAffectedEntities[target]
		local newEffectName = properties.effectName
		
		local Humanoid : Humanoid = target:FindFirstChild("Humanoid")
		
		if not Humanoid then return end
		
		if not targetData or not targetData.EffectsActive then
			return "apply"  -- No existing effects, apply new one
		end
		
		local newEffectCatalog = StatusEffectCatalog.Index[newEffectName]
		local cancelledSomething = false
		-- 1. FIRST: Check if new effect cancels any existing effects
		if newEffectCatalog and newEffectCatalog.EffectCancelation then
			for _, cancelName in ipairs(newEffectCatalog.EffectCancelation) do
				if cancelName ~= "" and cancelName ~= "Null" then
					if targetData.EffectsActive[cancelName] then
						-- Cancel the existing effect
						targetData.EffectsActive[cancelName] = nil
						--print(string.format("%s cancelled %s on %s", 
						--	newEffectName, cancelName, target.Name))
						cancelledSomething = true
						hbTypes.replicateToAllClients(target, {ModuleName = "StatusEffects", FunctionName = cancelName}, false)
					end
				end
			end
		end
		
		if cancelledSomething then
			return "cancelled"
		end
		-- 2. THEN: Check if same effect already exists
		if targetData.EffectsActive[newEffectName] then
			return "refresh"  -- Same effect, refresh timer
		end

		-- 3. FINALLY: No conflicts, apply new effect
		return "apply"
	end,
	
	--[[
	AffectedEffectCheck = function(target, properties)
		
		local targetData = StatusEffectManager.currentAffectedEntities[target]
		local newEffectName = properties.effectName
		
		for existingEffectName, effectData in pairs(targetData.EffectsActive) do
			if existingEffectName == newEffectName then
				return "Refresh" -- Effect already active
			end

			local newEffectCatalog = StatusEffectCatalog.Index[properties.effectName]

			if newEffectCatalog and newEffectCatalog.EffectCancelation then
				for _, cancelName in ipairs(newEffectCatalog.EffectCancelation) do
					if cancelName ~= "" and cancelName ~= "Null" then
						if targetData.EffectsActive[cancelName] then
							-- New effect cancels an existing effect
							targetData.EffectsActive[cancelName] = nil
						end
					end
				end
			end
		end
		
		return false
	end,
	]]
}

local function isPlayerInTable(player, tbl)
	for _, p in pairs(tbl) do
		if p == player then
			return true
		end
	end
	return false
end

local function removePlayerFromTable(player, tbl)
	for i, p in pairs(tbl) do
		if p == player then
			table.remove(tbl, i)
			break
		end
	end
end

function StatusEffectManager.SplashArea(targetPosition, properties, surfaceNormal)
	local effectName = properties.effectName
	local effectData = StatusEffectCatalog.Index[effectName]

	-- Validate effect data
	if not effectData then return end
	
	print("SPLASH AREA PROPS: ", properties)
	
	local size = properties.splashEffectRadius or 10
	local normal = typeof(surfaceNormal) == "Vector3" and surfaceNormal.Magnitude > 1e-4
		and surfaceNormal.Unit
		or Vector3.new(0, 1, 0)
	
	-- Create splash area
	local SplashAreaPart = cylinder:Clone()
	SplashAreaPart.Size = Vector3.new((size)/4, size, size)
	local referenceUp = math.abs(normal:Dot(Vector3.new(0, 1, 0))) < 0.98
		and Vector3.new(0, 1, 0)
		or Vector3.new(0, 0, 1)
	local tangentUp = (referenceUp - normal * referenceUp:Dot(normal)).Unit
	local back = normal:Cross(tangentUp).Unit
	local volumeCenter = targetPosition + normal * (SplashAreaPart.Size.X * 0.5)
	-- Cylinder length is local X. Align that thin axis to the impact normal so
	-- the damaging volume lies against floors, slopes, walls, and ceilings.
	SplashAreaPart.CFrame = CFrame.fromMatrix(volumeCenter, normal, tangentUp, back)
	SplashAreaPart.Parent = workspace.FX
	print("SPLASH PART: ", SplashAreaPart)
	
	hbTypes.replicateFromPoint(targetPosition, {
		ModuleName = "StatusEffects",
		FunctionName = "SplashArea",
		EffectName = effectName,
		SplashAreaPart = SplashAreaPart,
		SplashEffectRadius = properties.splashEffectRadius,
		SurfacePosition = targetPosition,
		SurfaceNormal = normal,
	}, true)

	-- Track already affected targets to prevent spam
	local affectedTargets = {}
	local connection
	local connectionE

	connection = SplashAreaPart.Touched:Connect(function(part)
		-- Quick filter: Only humanoid-containing models
		local target = part:FindFirstAncestorOfClass("Model")
		if not target or not target:FindFirstChild("Humanoid") then return end
		--print("Target Entered Splash Part: ", target)
		
		-- Debounce: Check if already affected recently
		--if affectedTargets[target] then return end

		-- Mark as affected
		affectedTargets[target] = true

		-- Apply effect (ONCE per target)
		StatusEffectManager.Imposed({target}, properties)
		
		--if not StatusEffectManager.currentAffectedEntities[target] then
		--	StatusEffectManager.currentAffectedEntities[target] = {
		--		EffectsActive = {
		--			--LingerTimer = 0,
		--			--InsideSplashArea = false,
		--		}
		--	}
		--end
		
		StatusEffectManager.currentAffectedEntities[target].EffectsActive[effectName].InsideSplashArea = true

		-- Optional: Clear after delay to allow re-application
		--task.delay(0.25, function()
		--	affectedTargets[target] = nil
		--end)
	end)
	
	connectionE = SplashAreaPart.TouchEnded:Connect(function(part)
		local target = part:FindFirstAncestorOfClass("Model")
		if not target or not target:FindFirstChild("Humanoid") then return end
		--print("Target Left Splash Part: ", target)
		
		if StatusEffectManager.currentAffectedEntities[target].EffectsActive[effectName] then
			StatusEffectManager.currentAffectedEntities[target].EffectsActive[effectName].InsideSplashArea = false
			affectedTargets[target] = nil
			StatusEffectManager.Imposed({target}, properties)
		end
		
	end)
	
	task.wait(properties.splashLife or effectData.SplashLife or 5)
	
	print("Affected Targets: ", affectedTargets)
	for i, v in pairs(affectedTargets) do
		if StatusEffectManager.currentAffectedEntities[i].EffectsActive[effectName] then
			StatusEffectManager.currentAffectedEntities[i].EffectsActive[effectName].InsideSplashArea = false
			StatusEffectManager.Imposed({i}, properties)
		end
	end
	
	-- Clean up
	if connection then
		connection:Disconnect()
	end
	if connectionE then
		connectionE:Disconnect()
	end
	
	
	
	hbTypes.replicateFromPoint(targetPosition, {
		ModuleName = "StatusEffects",
		FunctionName = "SplashArea",
		EffectName = effectName,
		SplashAreaPart = SplashAreaPart,
		SplashEffectSize = properties.splashEffectRadius,
	}, false)

	Debris:AddItem(SplashAreaPart, 1)
end

function StatusEffectManager.Imposed(targets, properties)
	for i = 1, #targets, 1 do
		
		if not StatusEffectManager.currentAffectedEntities[targets[i]] then
			StatusEffectManager.currentAffectedEntities[targets[i]] = {
				EffectsActive = {
					--LingerTimer = 0,
					--InsideSplashArea = false,
				}
			}
		end
		
		local target = targets[i]
		local targetData = StatusEffectManager.currentAffectedEntities[target]
		local effectName = properties.effectName
		local effectData = StatusEffectCatalog.Index[effectName]
		
		task.spawn(function()
			local Humanoid : Humanoid = target:FindFirstChild("Humanoid")
			if not Humanoid then return end
			local check = StatusEffectManager.generalFuncs.AffectedEffectCheck(target, properties)
			
			if check == "cancelled" then
				print("Effect Canceled")
				return
			elseif check == "refresh" then
				targetData.EffectsActive[effectName] = {
					LingerTimer = 0,
					InsideSplashArea = false,
				}
				local lingerTime = properties.effectLingerTime or effectData.LingerTime

				if targetData.EffectsActive[effectName].LingerTimer < lingerTime then
					targetData.EffectsActive[effectName].LingerTimer = lingerTime
				end

				-- VFX (fire particles, burn light, etc.) from the original apply's
				-- generalFuncs.Damage is still running and isn't re-triggered here,
				-- but EffectTimer's swipe needs to restart on refresh, so ping
				-- clients with the refreshed duration only.
				hbTypes.replicateToAllClients(target, {ModuleName = "StatusEffects", FunctionName = effectName, Duration = targetData.EffectsActive[effectName].LingerTimer, Refresh = true}, true)
				return
			elseif check == "apply" then
				targetData.EffectsActive[effectName] = {
					LingerTimer = 0,
					InsideSplashArea = false,
				}
				targetData.EffectsActive[effectName].LingerTimer = properties.effectLingerTime or effectData.LingerTime or 0
			end
			-- Always apply the effect function
			if effectData then
				StatusEffectManager.generalFuncs[effectData.Effect](target, properties)
			end

		end)
	end
end

return StatusEffectManager
