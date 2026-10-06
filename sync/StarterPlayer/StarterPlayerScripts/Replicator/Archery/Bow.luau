local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local itemIndex = require(RS.Modules.Index.Items)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local Default = RS.Assets.Archery.Default
local cam = game.Workspace.Camera
local FOVChecker

local SFX = {
	Damage = "rbxassetid://17593059931",
	Block = "rbxassetid://17593058964",
	BlockBreaker = "rbxassetid://18879924932",
	Parry = "rbxassetid://15817917163",
	BackflipShot = "rbxassetid://113104323288426",
	StormVolleyDrawback = "rbxassetid://96521729005798",
	StormVolleyArrowRain = "rbxassetid://86452430892876",
}

local VFX = {
	["Arrow"] = Default.Arrow,
	["ArrowStreak"] = Default.ArrowStreak,
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = 1
SoundTemplate.RollOffMaxDistance = 100

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local BowModule = {}



--local function returnToPool(arrow, activeArrows, arrowPool)
--	for i, v in ipairs(activeArrows) do
--		if v == arrow then
--			table.remove(activeArrows, i)
--			break
--		end
--	end

--	if arrow:FindFirstChild("BodyVelocity") then
--		arrow.BodyVelocity:Destroy()
--	end

--	--arrow.Transparency = 1
--	table.insert(arrowPool, arrow)
--end

local function returnToPool(arrow, activeArrows, arrowPool)
	-- First check if tables exist
	if not activeArrows or not arrowPool or not arrow then
		if arrow then arrow:Destroy() end
		return
	end

	-- Safe removal from activeArrows
	for i = #activeArrows, 1, -1 do
		if activeArrows[i] == arrow then
			table.remove(activeArrows, i)
			break
		end
	end

	-- Clean up physics
	if arrow and arrow.Parent then
		local bv = arrow:FindFirstChild("BodyVelocity")
		if bv then bv:Destroy() end
	end

	-- Safe insertion to pool
	if arrow and arrow.Parent then
		table.insert(arrowPool, arrow)
	else
		-- If arrow is invalid, create a new one for the pool
		local newArrow = VFX.Arrow:Clone()
		newArrow.Parent = workspace.FX
		newArrow.Anchored = false
		newArrow.CanCollide = false
		table.insert(arrowPool, newArrow)
	end
end

local stormVolleyPart = Instance.new("Part")
stormVolleyPart.Name = "StormVolleyPart"
stormVolleyPart.Anchored = true
stormVolleyPart.Transparency = 1
stormVolleyPart.CanCollide = false

function BowModule.StormVolley(Properties)
	if Properties.active then
		local Sound = SoundTemplate:Clone()
		Sound.Name = "StormVolleyDrawbackSFX"
		Sound.Parent = Properties.character.HumanoidRootPart
		Sound.SoundId = SFX.StormVolleyDrawback
		Sound.TimePosition = .05
		playSFX(Sound)
		Debris:AddItem(Sound, 3)
	else
		local clonePart = stormVolleyPart:Clone()
		clonePart.Parent = workspace.FX

		local targetPos = Properties.targetPosition
		clonePart.Position = targetPos
		local character = Properties.character

		local Sound = SoundTemplate:Clone()
		Sound.Name = "StormVolleyArrowRainSFX"
		Sound.Parent = clonePart
		Sound.SoundId = SFX.StormVolleyArrowRain
		Sound.Volume = 3
		playSFX(Sound)
		Debris:AddItem(Sound, 3)

		local poolSize = 25
		local spawnHeight = 40 -- Height above ground where arrows spawn
		local fallSpeed = 150 -- Speed of falling arrows
		local duration = 3 -- Duration of the storm
		local spawnInterval = 0.15 -- Time between arrow spawns
		local arrowPool = {}
		local activeArrows = {}

		-- Create arrow pool
		for i = 1, poolSize do
			local arrowClone = VFX.Arrow:Clone()
			arrowClone.Parent = workspace.FX
			arrowClone.Anchored = false
			arrowClone.CanCollide = false
			--arrowClone.Transparency = 1 -- Start invisible
			table.insert(arrowPool, arrowClone)
		end

		-- Function to spawn a falling arrow
		local function spawnFallingArrow()
			if #arrowPool == 0 then return end

			local arrow = table.remove(arrowPool, 1)

			-- Calculate random position within EXACT hitbox bounds
			local halfWidth = Properties.hbPart.Size.X / 2
			local halfLength = Properties.hbPart.Size.Z / 2

			local randomOffset = Vector3.new(
				(math.random() * 2 - 1) * halfWidth,  -- -halfWidth to +halfWidth
				0,
				(math.random() * 2 - 1) * halfLength   -- -halfLength to +halfLength
			)

			-- Ensure position stays within hitbox bounds
			local spawnPos = targetPos + Vector3.new(
				math.clamp(randomOffset.X, -halfWidth, halfWidth),
				spawnHeight,
				math.clamp(randomOffset.Z, -halfLength, halfLength)
			)

			arrow.CFrame = CFrame.new(spawnPos) * CFrame.Angles(math.rad(90), 0, 0)

			-- Rest of your existing code...
			local bodyVelocity = Instance.new("BodyVelocity")
			bodyVelocity.Velocity = Vector3.new(0, -fallSpeed, 0)
			bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)
			bodyVelocity.Parent = arrow

			arrow.Touched:Connect(function(part)
				if part.Name ~= "Arrow" and not string.find(part.Name, "Arrow") then
					returnToPool(arrow, activeArrows, arrowPool)
				end
			end)

			table.insert(activeArrows, arrow)
		end

		-- Start spawning arrows
		local startTime = os.clock()
		local spawnLoop = task.spawn(function()
			while os.clock() - startTime < duration do
				spawnFallingArrow()
				task.wait(spawnInterval)
			end
		end)

		-- Clean up after duration
		task.delay(duration, function()
			if spawnLoop then task.cancel(spawnLoop) end

			-- Return all active arrows to pool
			for _, arrow in ipairs(activeArrows) do
				returnToPool(arrow)
			end

			-- Destroy all arrows in pool
			for _, arrow in ipairs(arrowPool) do
				arrow:Destroy()
			end
			clonePart:Destroy()
		end)

		---- Handle bow transparency
		--for i, v in ipairs(Properties.character[Properties.itemName].Handle.Arrow:GetChildren()) do
		--	if v:IsA("BasePart") then
		--		v.Transparency = 1
		--	end
		--end

		--return {
		--	Cleanup = function()
		--		if spawnLoop then task.cancel(spawnLoop) end
		--		for _, arrow in ipairs(activeArrows) do
		--			arrow:Destroy()
		--		end
		--		for _, arrow in ipairs(arrowPool) do
		--			arrow:Destroy()
		--		end
		--	end
		--}
	end
end

function BowModule.BackflipShot(Properties)
	local Sound = SoundTemplate:Clone()
	Sound.Name = "BackflipShotSFX"
	Sound.Parent = Properties.character.HumanoidRootPart
	Sound.SoundId = SFX.BackflipShot
	Sound.Volume = .6
	Sound.TimePosition = .05
	Sound.PlaybackSpeed = 1.5
	playSFX(Sound)
	Debris:AddItem(Sound, 2)
end

return BowModule
