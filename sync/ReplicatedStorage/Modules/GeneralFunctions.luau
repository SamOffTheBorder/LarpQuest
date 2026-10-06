local TS = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local player = game.Players.LocalPlayer
local Cutscenes = RS.Animations.Cutscene
local SpriteSheets = RS.UI.SpriteSheets

local camera = workspace.Camera

local PlayerSettings = require(RS.Modules.Index.PlayerSettings)
local SurfaceResolver = require(RS.Modules.SurfaceResolver)

local GeneralFunctionModule = {}

local player = game.Players.LocalPlayer
local camera = workspace.Camera

local moduleConnections = {}

local SFX = {
	Impact = "rbxassetid://77976844187167"
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .8
SoundTemplate.RollOffMaxDistance = 150

local pinpoint = Instance.new("Part")
pinpoint.CanCollide = false
pinpoint.CanTouch = false

local GeneralFunctionModule = {}

GeneralFunctionModule.moduleSettings = {
	fovChanging = false,
	fovCancel = false,
	currentFOVTask = nil, -- Track the running coroutine
	craterPieces = 24,
	wallCraterPieces = 18,
	timeToPeak = .05, --eruptingRocks function
	-- Keep crater ring pieces and erupting rocks from selecting a distant lower
	-- floor when the impact is near a ledge.
	maxCraterSurfaceDrop = 6,
}

local warperFramerate = 42 -- Do i need to explain this? (Caps at 60 cuz roblox bad) (additionally, this does not support frame skipping)

function GeneralFunctionModule.VisualizeRay(origin, direction)
	local distance = direction.Magnitude
	local debugPart = Instance.new("Part")

	debugPart.Name = "RayVisual"
	debugPart.Anchored = true
	debugPart.CanCollide = false
	debugPart.CanQuery = false -- Important: So the ray doesn't hit its own visual!
	debugPart.Material = Enum.Material.Neon
	debugPart.Color = Color3.fromRGB(255, 0, 0)

	-- Position the part at the center of the ray's path
	debugPart.Size = Vector3.new(0.2, 0.2, distance)
	debugPart.CFrame = CFrame.lookAt(origin + direction/2, origin + direction)

	debugPart.Parent = workspace.FX
	Debris:AddItem(debugPart, 10)
end

function GeneralFunctionModule.CameraShake(originPoint, intensity, duration)
	if not PlayerSettings.InputSettings.CameraShake then return end
	
	local shakeIntensity = intensity or 3
	local totalDuration = duration or 0.25
	local humanoid = player.Character and player.Character:FindFirstChild("Humanoid")
	
	if not humanoid then return end
	
	task.spawn(function()
		if originPoint then	
			local EpicenterIntensity = 1
			local distance = (player.Character.HumanoidRootPart.Position - originPoint).Magnitude	
			if originPoint then
				EpicenterIntensity = math.clamp(1 - (distance / 100)^0.35, 0, 1)
				print("EpiCenterIntensity for, ", player.Character.Name, ": ", EpicenterIntensity)
				if EpicenterIntensity < .1 then 
					return 
				--elseif EpicenterIntensity > .9 then
				end
			end
			
			shakeIntensity *= EpicenterIntensity
			totalDuration *= EpicenterIntensity
		end
		
		local originalOffset = humanoid.CameraOffset
		local currentTime = 0

		-- Use a RenderStepped connection or a tight loop
		while currentTime < totalDuration do
			local dt = RunService.RenderStepped:Wait() -- Sync with frame rate
			currentTime = currentTime + dt

			-- Calculate how much of the shake is left (1 at start, 0 at end)
			local fade = 1 - (currentTime / totalDuration)

			-- Pick a NEW random offset every frame
			local randomOffset = Vector3.new(
				math.random(-100, 100) / 100 * shakeIntensity * fade,
				math.random(-100, 100) / 100 * shakeIntensity * fade,
				math.random(-100, 100) / 100 * shakeIntensity * fade
			)

			humanoid.CameraOffset = originalOffset + randomOffset
		end

		-- Reset to exactly where it was
		humanoid.CameraOffset = originalOffset
	end)
end

function GeneralFunctionModule.GIF()
	local AnimationFrameWrapper = SpriteSheets.RadialRainbow:Clone()
	local AnimatedSprite = AnimationFrameWrapper.Sheet:Clone()
	-- Set the sprite sheet size to match the grid
	
	local viewportSize = workspace.CurrentCamera.ViewportSize
	local maxSize = math.max(viewportSize.X, viewportSize.Y) -- Get the largest screen dimension

	AnimationFrameWrapper.Size = UDim2.new(0, maxSize, 0, maxSize) -- Make it a perfect square
	AnimationFrameWrapper.AnchorPoint = Vector2.new(0.5, 0.5)      -- Center the anchor
	AnimationFrameWrapper.Position = UDim2.new(0.5, 0, 0.5, 0)     -- Lock to middle of screen
	
	local t = tick()
	local lastFrame = 1
	local frames = 12  -- Total frames to show
	local rows = 3    -- Rows in the sprite sheet
	local columns = 4 -- Columns in the sprite sheet
	
	AnimatedSprite.Size = UDim2.new(columns, 0, rows, 0)
	
	AnimatedSprite.Parent = AnimationFrameWrapper
	AnimationFrameWrapper.Parent = player.PlayerGui.WrapperGUI
	
	-- Connect to RenderStepped for continuous updates
	local connection
	connection = RunService.RenderStepped:Connect(function()
		if tick()-t >= 1/warperFramerate then
			-- Calculate current frame position
			local frameIndex = lastFrame
			if frameIndex > frames then
				frameIndex = 1
				lastFrame = 1
			end

			-- Calculate row and column (1-based)
			local row = math.ceil(frameIndex / columns)
			local column = frameIndex - ((row - 1) * columns)

			-- Ensure we don't go out of bounds
			row = math.clamp(row, 1, rows)
			column = math.clamp(column, 1, columns)

			-- Position the sprite (negative because we're moving the image behind the mask)
			AnimatedSprite.Position = UDim2.new(-(column - 1), 0, -(row - 1), 0)

			-- Increment for next frame
			lastFrame = lastFrame + 1
			t = tick()
		end
	end)

	-- Return cleanup function
	return AnimationFrameWrapper, function()
		if connection then
			connection:Disconnect()
		end
		AnimationFrameWrapper:Destroy()
	end
end

function GeneralFunctionModule.FOVChanger(endFOV, rate)
	if GeneralFunctionModule.moduleSettings.fovChanging then 
		GeneralFunctionModule.moduleSettings.fovCancel = true
		task.wait() 
	end

	GeneralFunctionModule.moduleSettings.fovChanging = true

	if camera.FieldOfView < endFOV then
		for i = camera.FieldOfView, endFOV, rate do
			if GeneralFunctionModule.moduleSettings.fovCancel then 
				print("CANCELED ZOOM OUT")
				GeneralFunctionModule.moduleSettings.fovCancel = false
				GeneralFunctionModule.moduleSettings.fovChanging = false -- RESET STATE BEFORE RETURNING
				return 
			end
			camera.FieldOfView = i
			task.wait(rate * .001)
		end
	else
		for i = camera.FieldOfView, endFOV, -rate do -- Notice the -rate here so it actually counts down!
			if GeneralFunctionModule.moduleSettings.fovCancel then 
				print("CANCELED ZOOM IN")
				GeneralFunctionModule.moduleSettings.fovCancel = false 
				GeneralFunctionModule.moduleSettings.fovChanging = false -- RESET STATE BEFORE RETURNING
				return 
			end
			camera.FieldOfView = i
			task.wait(rate * .001)
		end
	end

	GeneralFunctionModule.moduleSettings.fovChanging = false
end

function GeneralFunctionModule.Crater(properties)
	if not properties.Rotation or not properties.Result then
		warn("Missing required properties for Crater effect")
		return
	end

	-- Use separate radii for oval shapes
	local XRadius = properties.XRadius or properties.Radius
	local ZRadius = properties.ZRadius or properties.Radius
	local Rotation = properties.Rotation
	local Result = properties.Result
	local craterPieces = GeneralFunctionModule.moduleSettings.craterPieces

	local groundParams = RaycastParams.new()
	groundParams.FilterType = Enum.RaycastFilterType.Exclude
	groundParams.FilterDescendantsInstances = {workspace.FX, workspace.Entities}

	local groundHit = workspace:Raycast(Result.Position + Vector3.new(0, 20, 0), Vector3.new(0, -100, 0), groundParams)
	if not groundHit then
		warn("[Crater] No ground found under crater center Ã¢â‚¬â€ skipping effect")
		return
	end

	local groundPosition = groundHit.Position
	local groundNormal = groundHit.Normal
	
	local pinpointClone = pinpoint:Clone()
	pinpointClone.Anchored = true
	pinpointClone.Parent = workspace.FX
	pinpointClone.Transparency = 1
	pinpointClone.Position = groundPosition

	local Sound = SoundTemplate:Clone()
	Sound.Parent = pinpointClone
	Sound.Volume = 1.5
	Sound.SoundId = SFX.Impact
	Sound:Play()

	Debris:AddItem(Sound, 3)

	for i = 0, craterPieces - 1 do
		local piece = Instance.new("Part")
		piece.Parent = workspace.FX
		piece.Size = Vector3.new(
			(2 * math.pi * ((XRadius + ZRadius) / 2)) / craterPieces,
			math.random(XRadius * 0.1 * 10, XRadius * 0.3 * 10) / 10,
			math.random(ZRadius * 0.1 * 10, ZRadius * 0.3 * 10) / 10
		)
		piece.Anchored = true
		piece.CanQuery = false
		piece.CanCollide = false
		piece.CanTouch = false

		local angle = (i - 1) * (2 * math.pi / craterPieces)
		local offset = Vector3.new(math.cos(angle) * XRadius, 0, math.sin(angle) * ZRadius)
		local startPos = groundPosition + offset

		local ringHit = workspace:Raycast(startPos + Vector3.new(0, 20, 0), Vector3.new(0, -100, 0), groundParams)
		if not ringHit then
			piece:Destroy()
			continue
		end

		-- Random tilt and yaw for variation
		local randomTilt = math.rad(math.random(-8, 8))   -- forward/back tilt
		local randomYaw  = math.rad(math.random(-15, 15)) -- rotation around vertical

		piece.CFrame = CFrame.new(ringHit.Position, ringHit.Position + groundNormal)
			* CFrame.Angles(math.rad(90), 0, 0)
			* CFrame.Angles(math.rad(Rotation), 0, 0)
			* CFrame.Angles(randomTilt, randomYaw, 0)

		piece.Material = ringHit.Material
		piece.Color = ringHit.Instance.Color

		local startUp = piece.Position + groundNormal * 4
		piece.Position = startUp

		TS:Create(piece, TweenInfo.new(0.2, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out), {
			Position = ringHit.Position
		}):Play()

		task.spawn(function()
			Debris:AddItem(piece, 4)
			task.wait(2)
			TS:Create(piece, TweenInfo.new(1, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out), {
				Position = piece.Position + Vector3.new(0, -8, 0)
			}):Play()
		end)
	end
end

function GeneralFunctionModule.WallCrater(properties)
	if not properties.Rotation or not properties.Result then
		warn("Missing required properties for WallCrater")
		return
	end

	local XRadius = properties.XRadius or properties.Radius
	local ZRadius = properties.ZRadius or properties.Radius
	local Rotation = properties.Rotation
	local Result = properties.Result
	local character = properties.character
	local craterPieces = GeneralFunctionModule.moduleSettings.wallCraterPieces

	local wallParams = RaycastParams.new()
	wallParams.FilterType = Enum.RaycastFilterType.Exclude
	wallParams.FilterDescendantsInstances = {workspace.FX, workspace.Entities, character}

	-- Use the wall position as crater center (not character position)
	local wallPosition = Result.Position
	local characterPosition = character.HumanoidRootPart.Position
	local wallNormal = Result.Normal

	if not wallPosition or not wallNormal then
		warn("[WallCrater] Missing wall position or wall normal in Result")
		return
	end

	-- Create a coordinate system aligned to the wall's surface
	local upVector = Vector3.new(0, 1, 0)
	if math.abs(wallNormal:Dot(upVector)) > 0.9 then
		upVector = Vector3.new(1, 0, 0) -- Avoid gimbal lock if wall is near vertical
	end
	local rightVector = wallNormal:Cross(upVector).Unit
	local upOnWall = rightVector:Cross(wallNormal).Unit

	for i = 0, craterPieces - 1 do
		local piece = Instance.new("Part")
		piece.Parent = workspace.FX

		-- Make parts more blocky with more defined, chunky sizes
		local blockWidth = math.random(10, 15) / 10  -- 1.0 to 1.5 studs
		local blockHeight = math.random(7, 12) / 10  -- 0.7 to 1.2 studs
		local blockDepth = math.random(7, 12) / 10   -- 0.7 to 1.2 studs

		piece.Size = Vector3.new(blockWidth, blockHeight, blockDepth)
		piece.Anchored = true
		piece.CanQuery = false
		piece.CanCollide = false
		piece.CanTouch = false

		-- Position offset relative to the wall position (crater center)
		local angle = (i - 1) * (2 * math.pi / craterPieces)
		local offset = (rightVector * math.cos(angle) * XRadius) + (upOnWall * math.sin(angle) * ZRadius)
		local pieceWorldPos = wallPosition + offset

		-- Cast a ray from this position towards the wall to find where it should stick
		local rayStart = pieceWorldPos - wallNormal * 5 -- Start behind the wall
		local rayEnd = pieceWorldPos + wallNormal * 10   -- End in front of the wall
		local rayDirection = (rayEnd - rayStart).Unit * 15

		local pieceHit = workspace:Raycast(rayStart, rayDirection, wallParams)

		local finalPosition, surfaceNormal, material, color
		if pieceHit then
			finalPosition = pieceHit.Position
			surfaceNormal = pieceHit.Normal
			material = pieceHit.Material
			color = pieceHit.Instance.Color
		else
			-- Fallback: position the piece at the calculated world position
			finalPosition = pieceWorldPos
			surfaceNormal = wallNormal
			material = Enum.Material.Concrete
			color = Color3.new(0.5, 0.5, 0.5)
		end

		-- Random tilts for variation (less extreme for more blocky look)
		local randomTilt1 = math.rad(math.random(-5, 5))
		local randomTilt2 = math.rad(math.random(-5, 5))

		-- Align chunk to wall surface
		piece.CFrame = CFrame.fromMatrix(finalPosition, rightVector, upOnWall)
			* CFrame.Angles(math.rad(Rotation), 0, 0)
			* CFrame.Angles(randomTilt1, randomTilt2, 0)

		piece.Material = material or Enum.Material.Concrete
		piece.Color = color or Color3.new(0.5, 0.5, 0.5)

		-- Direction from character to this piece (for consistent tween direction relative to character)
		local characterTopiece = (finalPosition - characterPosition).Unit

		-- Start the piece closer to the character (pulled inward)
		local startIn = finalPosition - characterTopiece * 3
		piece.Position = startIn

		-- Tween out to final position (away from character, into the wall)
		TS:Create(piece, TweenInfo.new(0.2, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out), {
			Position = finalPosition
		}):Play()

		task.spawn(function()
			Debris:AddItem(piece, 4)
		end)
	end
end

function GeneralFunctionModule.UniversalCrater(properties)
	-- Settings --
	--[[
		properties.Round
		properties.Length
		properties.Width
		properties.Result
		properties.Rotation
		properties.Radius
		properties.Tilt
		properties.EruptionForce
		properties.ForwardForce
		properties.RockCount
		properties.LookVector
		properties.CraterPieces
		properties.MaxHeight
		properties.MinHeight
		properties.Position
		properties.character
	]]
	local Result = properties.Result
	
	-- 1. Initial Raycast if Result is missing (to find the surface)
	if not Result then
		local rayStart = (properties.Position or (properties.character and properties.character.HumanoidRootPart.Position)) + Vector3.new(0, 2, 0)
		local rayDist = Vector3.new(0, -25, 0)
		local Params = RaycastParams.new()
		Params.FilterType = Enum.RaycastFilterType.Exclude
		Params.FilterDescendantsInstances = {workspace.FX}
		if properties.character then table.insert(Params.FilterDescendantsInstances, properties.character) end
		Result = workspace:Raycast(rayStart, rayDist, Params)
	end
	
	if not Result then return end

	-- 2. Extract Properties
	local XRadius = properties.XRadius or properties.Radius or 8
	local ZRadius = properties.ZRadius or properties.Radius or 8
	local Rotation = properties.Rotation or 3
	local character = properties.character or nil
	local isRound = (properties.Round == nil) and true or properties.Round
	
	-- 3. Surface Evaluation
	local surfaceNormal = Result.Normal
	
	-- The old thresholds sent true vertical walls into the ground branch while
	-- the wall branch only covered a band of slopes. Ground debris belongs only
	-- to upward-facing surfaces; near-vertical faces use the wall branch.
	local triggerGround = surfaceNormal.Y > 0.3
	local triggerWall = not triggerGround

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = {workspace.FX, workspace.Entities}
	if character then table.insert(params.FilterDescendantsInstances, character) end

	-- 4. Global Anchor and Sound
	local pinpointClone = pinpoint:Clone()
	pinpointClone.Anchored = true
	pinpointClone.Parent = workspace.FX
	pinpointClone.Transparency = 1
	pinpointClone.Position = Result.Position
	
	local Sound = SoundTemplate:Clone()
	Sound.Parent = pinpointClone
	Sound.Volume = 1.5
	Sound.SoundId = SFX.Impact
	Sound:Play()
	Debris:AddItem(Sound, 3)
	Debris:AddItem(pinpointClone, 4)

	-- Round craters use the same connected-surface resolver as SurfaceSplash.
	-- Each radial sample walks along the struck surface and folds around every
	-- local edge it encounters, so the ring remains continuous across inner and
	-- outer corners instead of being generated independently on mismatched planes.
	do
		local craterPieces = properties.craterPieces
			or properties.CraterPieces
			or GeneralFunctionModule.moduleSettings.craterPieces
			or 24
		local reference = math.abs(surfaceNormal.Y) > 0.99
			and Vector3.new(1, 0, 0)
			or Vector3.new(0, 1, 0)
		local surfaceRight = surfaceNormal:Cross(reference)
		if surfaceRight.Magnitude <= 1e-4 then
			surfaceRight = surfaceNormal:Cross(Vector3.new(0, 0, 1))
		end
		surfaceRight = surfaceRight.Unit
		local surfaceForward = surfaceRight:Cross(surfaceNormal).Unit
		local lineDirection
		local lineRight
		local surfacePatches
		if not isRound then
			local requestedDirection = properties.LookVector
				or (character and character:FindFirstChild("HumanoidRootPart") and character.HumanoidRootPart.CFrame.LookVector)
				or surfaceForward
			lineDirection = requestedDirection - surfaceNormal * requestedDirection:Dot(surfaceNormal)
			if lineDirection.Magnitude <= 1e-4 then
				lineDirection = surfaceForward
			else
				lineDirection = lineDirection.Unit
			end
			lineRight = surfaceNormal:Cross(lineDirection).Unit
		else
			surfacePatches = SurfaceResolver.Discover(
				Result.Position,
				surfaceNormal,
				math.max(XRadius, ZRadius),
				params,
				{ClimbsSurfaces = true, MaxPatches = 8}
			)
		end

		if surfaceNormal.Y > 0.3 then
			GeneralFunctionModule.eruptingRocks(properties)
		end

		local craterPlacements = {}
		if isRound and surfacePatches and #surfacePatches > 0 then
			local maximumPieces = properties.MaxSurfaceCraterPieces
				or math.max(craterPieces, math.min(craterPieces * 3, 72))
			local remainingBudget = math.max(0, maximumPieces - craterPieces)
			local desiredOthers = 0
			local desiredCounts = {}
			local maximumRadius = math.max(XRadius, ZRadius)

			for patchIndex, patch in ipairs(surfacePatches) do
				if patchIndex == 1 and patch.Anchor then
					desiredCounts[patchIndex] = craterPieces
				else
					local coverage = math.clamp(patch.AvailableRadius / maximumRadius, 0, 1)
					local desired = math.max(6, math.floor(craterPieces * 0.65 * coverage + 0.5))
					desiredCounts[patchIndex] = desired
					desiredOthers += desired
				end
			end

			for patchIndex, patch in ipairs(surfacePatches) do
				local patchCount = desiredCounts[patchIndex]
				if not (patchIndex == 1 and patch.Anchor) and desiredOthers > remainingBudget then
					patchCount = math.max(4, math.floor(patchCount * remainingBudget / desiredOthers))
				end
				for indexOnPatch = 0, patchCount - 1 do
					table.insert(craterPlacements, {
						patch = patch,
						index = indexOnPatch,
						count = patchCount,
					})
				end
			end
		end
		local placementCount = #craterPlacements > 0 and #craterPlacements or craterPieces

		for i = 1, placementCount do
			if properties.Delayed then task.wait() end

			local samplePosition
			local pieceHit
			local surfaceTravel
			local sampledPatch = false
			local pieceRingCount = craterPieces
			local pieceXRadius = XRadius
			local pieceZRadius = ZRadius
			if craterPlacements[i] then
				sampledPatch = true
				local assignment = craterPlacements[i]
				local patch = assignment.patch
				local angle = assignment.index * (2 * math.pi / assignment.count)
				local radiusScale = patch.AvailableRadius / math.max(XRadius, ZRadius)
				pieceRingCount = assignment.count
				pieceXRadius = XRadius * radiusScale
				pieceZRadius = ZRadius * radiusScale
				samplePosition = patch.Center
					+ patch.Right * math.cos(angle) * pieceXRadius
					+ patch.Forward * math.sin(angle) * pieceZRadius
				pieceHit = SurfaceResolver.ProbePatch(
					patch,
					samplePosition,
					params,
					{ClimbsSurfaces = true}
				)
				if pieceHit then
					surfaceTravel = pieceHit.Position - patch.Center
					surfaceTravel -= pieceHit.Normal * surfaceTravel:Dot(pieceHit.Normal)
				end
			elseif isRound then
				local angle = (i - 1) * (2 * math.pi / craterPieces)
				samplePosition = Result.Position
					+ surfaceRight * math.cos(angle) * XRadius
					+ surfaceForward * math.sin(angle) * ZRadius
			else
				local lineLength = properties.Length or (XRadius * 2)
				local lineWidth = properties.Width or ZRadius or 6
				samplePosition = Result.Position
					+ lineDirection * (math.random() * lineLength)
					+ lineRight * ((math.random() - 0.5) * lineWidth)
			end
			if not pieceHit and not sampledPatch then
				pieceHit, surfaceTravel = SurfaceResolver.Resolve(
					Result.Position,
					samplePosition,
					surfaceNormal,
					params,
					{
						ClimbsSurfaces = true,
						MaxTransitions = 12,
					}
				)
			end

			if pieceHit then
				local piece = Instance.new("Part")
				piece.Anchored = true
				piece.CanQuery = false
				piece.CanCollide = false
				piece.CanTouch = false
				piece.Material = pieceHit.Material
				if pieceHit.Instance:IsA("BasePart") then
					piece.Color = pieceHit.Instance.Color
				else
					piece.Color = workspace.Terrain:GetMaterialColor(pieceHit.Material)
				end

				local sizeMod = 0.9 + math.random() * 0.25
				local extrusionScale = 0.55 + 0.45 * math.max(pieceHit.Normal.Y, 0)
				piece.Size = Vector3.new(
					((2 * math.pi * ((pieceXRadius + pieceZRadius) / 2)) / pieceRingCount) * sizeMod,
					pieceXRadius * (0.1 + math.random() * 0.2) * sizeMod * extrusionScale,
					pieceZRadius * (0.1 + math.random() * 0.2) * sizeMod
				)

				local pieceNormal = pieceHit.Normal.Unit
				local radialDirection = surfaceTravel
				if not radialDirection or radialDirection.Magnitude <= 1e-4 then
					local fromImpact = pieceHit.Position - Result.Position
					radialDirection = fromImpact - pieceNormal * fromImpact:Dot(pieceNormal)
				end
				if radialDirection.Magnitude <= 1e-4 then
					radialDirection = surfaceForward
				else
					radialDirection = radialDirection.Unit
				end
				local tangentDirection = pieceNormal:Cross(radialDirection)
				if tangentDirection.Magnitude <= 1e-4 then
					tangentDirection = surfaceRight
				else
					tangentDirection = tangentDirection.Unit
				end

				local surfaceSpin = Rotation + math.random(-4, 4)
				if properties.Tilt then
					surfaceSpin += math.random(-properties.Tilt, properties.Tilt)
				end
				local finalPosition = pieceHit.Position + pieceNormal * (piece.Size.Y * 0.5 + 0.02)
				piece.CFrame = CFrame.fromMatrix(finalPosition, tangentDirection, pieceNormal, radialDirection)
					* CFrame.Angles(0, math.rad(surfaceSpin), 0)
					* CFrame.Angles(math.rad(math.random(-4, 4)), 0, math.rad(math.random(-4, 4)))
				piece.Parent = workspace.FX

				local startOffset = pieceNormal.Y > 0.3 and 4 or -0.75
				piece.Position = finalPosition + pieceNormal * startOffset
				local easingStyle = pieceNormal.Y > 0.3 and Enum.EasingStyle.Cubic or Enum.EasingStyle.Cubic
				local easingDirection = pieceNormal.Y > 0.3 and Enum.EasingDirection.In or Enum.EasingDirection.Out
				TS:Create(piece, TweenInfo.new(0.12, easingStyle, easingDirection), {
					Position = finalPosition,
				}):Play()

				task.delay(10, function()
					if not piece.Parent then return end
					TS:Create(piece, TweenInfo.new(1, Enum.EasingStyle.Cubic, Enum.EasingDirection.In), {
						Position = piece.Position - pieceNormal * 2,
					}):Play()
					Debris:AddItem(piece, 1)
				end)
			end
		end

		return
	end

	-- ==========================================
	-- 5. WALL CRATER LOGIC
	-- ==========================================
	if triggerWall then
		-- Use the same count and size model as the ground ring so a crater keeps
		-- the same visual weight when it lands on a wall.
		local wallCraterPieces = properties.wallCraterPieces
			or properties.craterPieces
			or GeneralFunctionModule.moduleSettings.craterPieces
			or 24
		local wallPosition = Result.Position
		local wallNormal = surfaceNormal
		
		-- Create surface coordinate system
		local upVector = Vector3.new(0, 1, 0)
		if math.abs(wallNormal:Dot(upVector)) > 0.9 then upVector = Vector3.new(1, 0, 0) end
		local rightVector = wallNormal:Cross(upVector).Unit
		local upOnWall = rightVector:Cross(wallNormal).Unit

		local function probeWallRing(samplePosition)
			local direct = workspace:Raycast(
				samplePosition + wallNormal * 5,
				-wallNormal * 15,
				params
			)
			if direct
				and direct.Normal:Dot(wallNormal) >= 0.75
				and math.abs((direct.Position - wallPosition):Dot(wallNormal)) <= 1.5
			then
				return direct
			end

			-- If the ring crossed an edge, locate the neighboring face by casting
			-- back toward the center along the original surface plane.
			local travel = samplePosition - wallPosition
			if travel.Magnitude <= 0.01 then return nil end
			local edgeHit = workspace:Raycast(
				samplePosition + wallNormal * 0.05,
				-travel.Unit * (travel.Magnitude + 3),
				params
			)
			if not edgeHit or math.abs(edgeHit.Normal:Dot(wallNormal)) > 0.35 then
				return nil
			end

			local overflow = (samplePosition - edgeHit.Position):Dot(travel.Unit)
			if overflow <= 0.01 then return edgeHit end

			-- Inner and outer corners continue in opposite directions, so probe
			-- both and let the neighboring geometry select the valid continuation.
			for _, wrapDirection in ipairs({wallNormal, -wallNormal}) do
				local wrappedPosition = edgeHit.Position + wrapDirection * overflow
				local wrapped = workspace:Raycast(
					wrappedPosition + edgeHit.Normal * 5,
					-edgeHit.Normal * 15,
					params
				)
				if wrapped
					and wrapped.Normal:Dot(edgeHit.Normal) >= 0.75
					and math.abs((wrapped.Position - edgeHit.Position):Dot(edgeHit.Normal)) <= 1.5
				then
					return wrapped
				end
			end

			return nil
		end

		for i = 0, wallCraterPieces - 1 do
			if properties.Delayed then task.wait() end
			
			local piece = Instance.new("Part")
			piece.Parent = workspace.FX
			piece.Anchored = true
			piece.CanQuery = false
			piece.CanCollide = false
			piece.CanTouch = false

			local angle = (i - 1) * (2 * math.pi / wallCraterPieces)
			local offset = (rightVector * math.cos(angle) * XRadius) + (upOnWall * math.sin(angle) * ZRadius)
			local pieceWorldPos = wallPosition + offset

			local pieceHit = probeWallRing(pieceWorldPos)

			if pieceHit then
				piece.Material = pieceHit.Material
				piece.Color = pieceHit.Instance.Color

				local sizeMod = math.random(8, 14) / 10
				piece.Size = Vector3.new(
					((2 * math.pi * ((XRadius + ZRadius) / 2)) / wallCraterPieces) * sizeMod,
					(math.random(XRadius * 0.1 * 10, XRadius * 0.3 * 10) / 10) * sizeMod * 0.55,
					(math.random(ZRadius * 0.1 * 10, ZRadius * 0.3 * 10) / 10) * sizeMod
				)

				local pieceNormal = pieceHit.Normal
				local fromImpact = pieceHit.Position - wallPosition
				local radialOnFace = fromImpact - pieceNormal * fromImpact:Dot(pieceNormal)
				local radialDirection = radialOnFace.Magnitude > 0.01 and radialOnFace.Unit or upOnWall
				local tangentDirection = pieceNormal:Cross(radialDirection).Unit
				local surfaceSpin = Rotation + math.random(-10, 10)
				if properties.Tilt then
					surfaceSpin += math.random(-properties.Tilt, properties.Tilt)
				end

				-- Local Y is the surface normal, matching the ground crater's height
				-- axis. X follows the ring and Z points radially from the impact.
				local finalPosition = pieceHit.Position + pieceNormal * (piece.Size.Y * 0.5 + 0.02)
				piece.CFrame = CFrame.fromMatrix(finalPosition, tangentDirection, pieceNormal, radialDirection)
					* CFrame.Angles(0, math.rad(surfaceSpin), 0)
					* CFrame.Angles(math.rad(math.random(-8, 8)), 0, math.rad(math.random(-8, 8)))

				-- Emerge directly out of the struck face instead of sliding sideways
				-- according to the character's position.
				piece.Position = finalPosition - pieceNormal * 0.75
				
				TS:Create(piece, TweenInfo.new(0.1, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out), {Position = finalPosition}):Play()
				Debris:AddItem(piece, 10)
			else
				piece:Destroy()
			end
		end
	end

	-- ==========================================
	-- 6. GROUND CRATER LOGIC
	-- ==========================================
	if triggerGround then
		-- Result is already the surface struck by the ability. Re-raycasting below
		-- it is incorrect at a ledge because it can select a distant lower floor.
		local groundPosition = Result.Position
		local groundNormal = Result.Normal
		local maxSurfaceDrop = properties.MaxSurfaceDrop
			or GeneralFunctionModule.moduleSettings.maxCraterSurfaceDrop
		local craterPieces = properties.craterPieces or GeneralFunctionModule.moduleSettings.craterPieces or 24

			GeneralFunctionModule.eruptingRocks(properties)

			local streakAngles = {}
			if not isRound then
				local numStreaks = math.random(6, 12)
				for s = 1, numStreaks do table.insert(streakAngles, math.rad(math.random(0, 360))) end
			end

			for i = 1, craterPieces do
				if properties.Delayed then task.wait() end
				
				local piece = Instance.new("Part")
				piece.Parent = workspace.FX

				local offset
				if isRound then
					local angle = (i - 1) * (2 * math.pi / craterPieces)
					offset = Vector3.new(math.cos(angle) * XRadius, 0, math.sin(angle) * ZRadius)
				else
					-- ==========================================
					-- LINE CRATER LOGIC
					-- ==========================================
					local lookDir = properties.LookVector
					if not lookDir and character then
						lookDir = character.HumanoidRootPart.CFrame.LookVector
					elseif not lookDir then
						lookDir = Vector3.new(0, 0, -1) -- Fallback
					end

					-- Flatten the direction so the crater doesn't aim into the floor/sky
					lookDir = Vector3.new(lookDir.X, 0, lookDir.Z).Unit
					local rightDir = Vector3.new(0, 1, 0):Cross(lookDir).Unit

					local lineLength = properties.Length or (XRadius * 2)
					local lineWidth = properties.Width or ZRadius or 6

					-- Go forward along the LookVector, and slightly left/right for thickness
					local forwardDist = math.random() * lineLength 
					local sideDist = (math.random() - 0.5) * lineWidth

					offset = (lookDir * forwardDist) + (rightDir * sideDist)
				end

				local startPos = groundPosition + offset
				local ringHit = workspace:Raycast(
					startPos + Vector3.new(0, 20, 0),
					Vector3.new(0, -(20 + maxSurfaceDrop), 0),
					params
				)
				if ringHit and groundPosition.Y - ringHit.Position.Y > maxSurfaceDrop then
					ringHit = nil
				end

				if ringHit then
					local sizeMod = math.random(8, 14) / 10
					piece.Size = Vector3.new(
						((2 * math.pi * ((XRadius + ZRadius) / 2)) / craterPieces) * sizeMod,
						(math.random(XRadius * 0.1 * 10, XRadius * 0.3 * 10) / 10) * sizeMod,
						(math.random(ZRadius * 0.1 * 10, ZRadius * 0.3 * 10) / 10) * sizeMod
					)

					piece.Anchored = true
					piece.CanQuery = false
					piece.CanCollide = false
					piece.Material = ringHit.Material
					piece.Color = ringHit.Instance.Color

					piece.CFrame = CFrame.new(ringHit.Position, ringHit.Position + groundNormal)
						* CFrame.Angles(math.rad(90), 0, 0)
						* CFrame.Angles(math.rad(Rotation), 0, 0)
						* CFrame.Angles(math.rad(math.random(-15, 15)), math.rad(math.random(-180, 180)), 0)

					local finalPos = ringHit.Position
					piece.Position = finalPos + groundNormal * 4

					TS:Create(piece, TweenInfo.new(0.1, Enum.EasingStyle.Back, Enum.EasingDirection.In), {Position = finalPos}):Play()
					
					task.spawn(function()
						Debris:AddItem(piece, 10)
						task.wait(math.random(4, 6))
						TS:Create(piece, TweenInfo.new(math.random(3, 4), Enum.EasingStyle.Cubic, Enum.EasingDirection.In), {
							Position = piece.Position + Vector3.new(0, -8, 0)
						}):Play()
					end)
				else
					piece:Destroy()
			end
	end
	end
end

--[[
function GeneralFunctionModule.UniversalCrater(properties)
	local Result = properties.Result
	if not properties.Result then
		local rayStart = (properties.Position or properties.character.HumanoidRootPart.Position) + Vector3.new(0, 2, 0)
		local rayDist = Vector3.new(0, -25, 0)

		local Params = RaycastParams.new()
		Params.FilterType = Enum.RaycastFilterType.Exclude
		Params.FilterDescendantsInstances = {properties.character, workspace.FX}

		--properties.Result = workspace:Raycast(rayStart, rayDist, Params)
		Result = workspace:Raycast(rayStart, rayDist, Params)
	end
	
	if not Result then return end
	--if not properties.Rotation or not properties.Result then
	--	warn("Missing required properties for Crater effect")
	--	return
	--end

	-- Extract properties
	local XRadius = properties.XRadius or properties.Radius
	local ZRadius = properties.ZRadius or properties.Radius
	local Rotation = properties.Rotation or 3
	--local Result = properties.Result
	local character = properties.character or nil
	
	-- New Property: Default to true if not provided
	local isRound = (properties.Round == nil) and true or properties.Round

	-- Settings
	local craterPieces = properties.craterPieces or GeneralFunctionModule.moduleSettings.craterPieces
	local wallCraterPieces = properties.wallCraterPieces or GeneralFunctionModule.moduleSettings.wallCraterPieces

	-- Determine if it's a wall or ground based on surface normal
	local surfaceNormal = Result.Normal
	local isWall = math.abs(surfaceNormal.Y) < 0.3  -- If normal is not mostly vertical (Y < 0.3), it's a wall

	if isWall and not character then
		warn("[UniversalCrater] Wall crater requires character property")
		return
	end

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = {workspace.FX, workspace.Entities}
	if character then
		table.insert(params.FilterDescendantsInstances, character)
	end

	-- Create central anchor point
	local pinpointClone = pinpoint:Clone()
	pinpointClone.Anchored = true
	pinpointClone.Parent = workspace.FX
	pinpointClone.Transparency = 1
	pinpointClone.Position = Result.Position

	local Sound = SoundTemplate:Clone()
	Sound.Parent = pinpointClone
	Sound.Volume = 1.5
	Sound.SoundId = SFX.Impact
	Sound:Play()
	Debris:AddItem(Sound, 3)
	Debris:AddItem(pinpointClone, 4)

	if isWall then
		-- WALL CRATER LOGIC
		local wallPosition = Result.Position
		local wallNormal = surfaceNormal
		local characterPosition = character and character.HumanoidRootPart.Position or wallPosition

		-- Create a coordinate system aligned to the wall's surface
		local upVector = Vector3.new(0, 1, 0)
		if math.abs(wallNormal:Dot(upVector)) > 0.9 then
			upVector = Vector3.new(1, 0, 0) -- Avoid gimbal lock if wall is near vertical
		end
		local rightVector = wallNormal:Cross(upVector).Unit
		local upOnWall = rightVector:Cross(wallNormal).Unit

		for i = 0, wallCraterPieces - 1 do
			if properties.Delayed then
				task.wait()
			end
			print("Wall Pieces")
			local piece = Instance.new("Part")
			piece.Parent = workspace.FX

			-- Blocky wall crater pieces
			local blockWidth = math.random(7, 12) / 10  -- 1.0 to 1.5 studs
			local blockHeight = math.random(4, 7) / 10  -- 0.7 to 1.2 studs
			local blockDepth = math.random(4, 7) / 10   -- 0.7 to 1.2 studs

			piece.Size = Vector3.new(blockWidth, blockHeight, blockDepth)
			piece.Anchored = true
			piece.CanQuery = false
			piece.CanCollide = false
			piece.CanTouch = false

			-- Position offset in wall's 2D plane
			local angle = (i - 1) * (2 * math.pi / wallCraterPieces)
			local offset = (rightVector * math.cos(angle) * XRadius) + (upOnWall * math.sin(angle) * ZRadius)
			local pieceWorldPos = wallPosition + offset

			-- Raycast to find exact surface position
			local rayStart = pieceWorldPos - wallNormal * 5
			local rayEnd = pieceWorldPos + wallNormal * 10
			local rayDirection = (rayEnd - rayStart).Unit * 15

			local pieceHit = workspace:Raycast(rayStart, rayDirection, params)

			local finalPosition, surfaceNormal, material, color
			if pieceHit then
				finalPosition = pieceHit.Position
				surfaceNormal = pieceHit.Normal
				material = pieceHit.Material
				color = pieceHit.Instance.Color
			else
				finalPosition = pieceWorldPos
				surfaceNormal = wallNormal
				material = Enum.Material.Concrete
				color = Color3.new(0.5, 0.5, 0.5)
			end

			-- Random tilts for variation
			local randomTilt1 = math.rad(math.random(-5, 5))
			local randomTilt2 = math.rad(math.random(-5, 5))

			-- Align chunk to wall surface
			if properties.Tilt then
				Rotation = math.random((Rotation-properties.Tilt),(Rotation+properties.Tilt))
			else
				piece.CFrame = CFrame.fromMatrix(finalPosition, rightVector, upOnWall)
				* CFrame.Angles(math.rad(Rotation), 0, 0)
				* CFrame.Angles(randomTilt1, randomTilt2, 0)

				piece.Material = material
				piece.Color = color
			end
			

			-- Direction from character to piece
			local charToPiece = (finalPosition - characterPosition).Unit
			local startIn = finalPosition - charToPiece * 3
			piece.Position = startIn

			-- Tween out to final position
			TS:Create(piece, TweenInfo.new(0.1, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out), {
				Position = finalPosition
			}):Play()

			task.spawn(function()
				Debris:AddItem(piece, 10)
			end)
		end
	else
		-- GROUND CRATER LOGIC
		local groundHit = workspace:Raycast(Result.Position + Vector3.new(0, 20, 0), Vector3.new(0, -100, 0), params)
		if not groundHit then return end

		local groundPosition = groundHit.Position
		local groundNormal = groundHit.Normal

		GeneralFunctionModule.eruptingRocks(properties)

		-- Setup Streak Data
		local streakAngles = {}
		if not isRound then
			local numStreaks = math.random(6, 12)
			for s = 1, numStreaks do
				table.insert(streakAngles, math.rad(math.random(0 + #streakAngles * 10, 360)))
			end
		end

		for i = 1, craterPieces do
			if properties.Delayed then
				task.wait()
			end
			local piece = Instance.new("Part")
			piece.Parent = workspace.FX

			local offset
			if isRound then
				local angle = (i - 1) * (2 * math.pi / craterPieces)
				offset = Vector3.new(math.cos(angle) * XRadius, 0, math.sin(angle) * ZRadius)
			else
				-- ZIGZAG STREAK LOGIC
				local baseAngle = streakAngles[math.random(1, #streakAngles)]

				-- DistMult: use math.pow to bias pieces toward the center but allow some to go far
				local distMult = math.pow(math.random(), 0.7) * 1.2 

				-- Zigzag/Wander: The further out the piece is, the more it can deviate from the line
				local wander = math.rad(math.random(-15, 15)) * distMult
				local finalAngle = baseAngle + wander

				offset = Vector3.new(
					math.cos(finalAngle) * (XRadius * distMult),
					0,
					math.sin(finalAngle) * (ZRadius * distMult)
				)
			end

			local startPos = groundPosition + offset
			local ringHit = workspace:Raycast(startPos + Vector3.new(0, 20, 0), Vector3.new(0, -100, 0), params)

			if not ringHit then
				piece:Destroy()
				continue
			end

			-- Aesthetic Variation
			local sizeMod = math.random(8, 14) / 10 -- Randomize size per piece
			piece.Size = Vector3.new(
				((2 * math.pi * ((XRadius + ZRadius) / 2)) / craterPieces) * sizeMod,
				(math.random(XRadius * 0.1 * 10, XRadius * 0.3 * 10) / 10) * sizeMod,
				(math.random(ZRadius * 0.1 * 10, ZRadius * 0.3 * 10) / 10) * sizeMod
			)

			piece.Anchored = true
			piece.CanQuery = false
			piece.CanCollide = false
			piece.Material = ringHit.Material
			piece.Color = ringHit.Instance.Color

			local randomTilt = math.rad(math.random(-15, 15)) -- Increased randomness
			local randomYaw = math.rad(math.random(-180, 180)) -- Full rotation randomness

			piece.CFrame = CFrame.new(ringHit.Position, ringHit.Position + groundNormal)
				* CFrame.Angles(math.rad(90), 0, 0)
				* CFrame.Angles(math.rad(Rotation), 0, 0)
				* CFrame.Angles(randomTilt, randomYaw, 0)

			local finalPos = ringHit.Position
			piece.Position = finalPos + groundNormal * 4

			TS:Create(piece, TweenInfo.new(0.1, Enum.EasingStyle.Back, Enum.EasingDirection.In), {
				Position = finalPos
			}):Play()

			task.spawn(function()
				Debris:AddItem(piece, 10)
				task.wait(math.random(4, 6))
				TS:Create(piece, TweenInfo.new(math.random(3, 4), Enum.EasingStyle.Cubic, Enum.EasingDirection.In), {
					Position = piece.Position + Vector3.new(0, -8, 0)
				}):Play()
			end)
		end
	end
end
]]
function GeneralFunctionModule.eruptingRocks(properties)
	local Result = properties.Result
	if not properties.Result then
		local rayStart = (properties.Position or properties.character.HumanoidRootPart.Position) + Vector3.new(0, 2, 0)
		local rayDist = Vector3.new(0, -25, 0)

		local Params = RaycastParams.new()
		Params.FilterType = Enum.RaycastFilterType.Exclude
		Params.FilterDescendantsInstances = {properties.character, workspace.FX}

		--properties.Result = workspace:Raycast(rayStart, rayDist, Params)
		Result = workspace:Raycast(rayStart, rayDist, Params)
	end

	if not Result then return end

	-- Extract properties with defaults
	local centerPosition = properties.Position or Result.Position
	local lookVector = properties.LookVector
	local character = properties.Character

	-- If no position provided but character is available, calculate position and lookVector
	if properties.Character then
		local rootPart = character:FindFirstChild("HumanoidRootPart")
		if rootPart then
			lookVector = lookVector or rootPart.CFrame.LookVector
			if not centerPosition then
				local distance = properties.BehindDistance or 20
				centerPosition = rootPart.Position - lookVector * distance
			end
		else
			warn("Character missing HumanoidRootPart for eruptingRocks")
			return
		end
	end

	-- Default lookVector if none provided
	if not lookVector then
		lookVector = Vector3.new(0, 0, -1) -- Default forward direction
	end
	
	local XSize = properties.XSize or properties.Size or 10
	local ZSize = properties.ZSize or properties.Size or 10
	local rockCount = properties.RockCount or GeneralFunctionModule.moduleSettings.craterPieces or 20
	local maxSurfaceDrop = properties.MaxSurfaceDrop
		or GeneralFunctionModule.moduleSettings.maxCraterSurfaceDrop
	local maxHeight = properties.MaxHeight or 15
	local minHeight = properties.MinHeight or 8
	local eruptionForce = properties.EruptionForce or 25
	local forwardForce = properties.ForwardForce or 15

	-- Create coordinate system based on lookVector
	local forwardVector = lookVector.Unit
	local rightVector = Vector3.new(0, 1, 0):Cross(forwardVector).Unit
	if rightVector.Magnitude == 0 then
		rightVector = Vector3.new(1, 0, 0) -- Fallback if looking straight up/down
	end

	-- Raycast parameters
	local groundParams = RaycastParams.new()
	groundParams.FilterType = Enum.RaycastFilterType.Exclude
	local filterList = {workspace.FX, workspace.Entities}
	if character then
		table.insert(filterList, character)
	end
	groundParams.FilterDescendantsInstances = filterList

	-- Create rocks within the specified area aligned to lookVector
	for i = 1, rockCount do
		-- Random position within the XSize x ZSize area, but aligned to player's facing direction
		local forwardOffset = math.random(-XSize/2 * 100, XSize/2 * 100) / 100
		local rightOffset = math.random(-ZSize/2 * 100, ZSize/2 * 100) / 100

		-- Calculate spawn position using the player's coordinate system
		local spawnPos = centerPosition + (forwardVector * forwardOffset) + (rightVector * rightOffset) + Vector3.new(0, 20, 0)

		-- Raycast to find ground
		local groundHit = workspace:Raycast(spawnPos, Vector3.new(0, -50, 0), groundParams)
		if groundHit and centerPosition.Y - groundHit.Position.Y > maxSurfaceDrop then
			groundHit = nil
		end

		if groundHit then
			local rock = Instance.new("Part")
			rock.CollisionGroup = "NonCollideEntity"
			rock.Parent = workspace.FX

			-- Random rock size (more varied for natural look)
			local sizeMultiplier = math.random(60, 140) / 100 -- 0.6 to 1.4
			rock.Size = Vector3.new(
				math.random(80, 120) / 100 * sizeMultiplier, -- 0.8 to 1.2 * multiplier
				math.random(60, 100) / 100 * sizeMultiplier, -- 0.6 to 1.0 * multiplier  
				math.random(80, 120) / 100 * sizeMultiplier  -- 0.8 to 1.2 * multiplier
			)
			
			-- Rock properties
			rock.Shape = Enum.PartType.Block
			rock.TopSurface = Enum.SurfaceType.Smooth
			rock.BottomSurface = Enum.SurfaceType.Smooth
			rock.CanTouch = false
			rock.CanQuery = false

			-- Match ground material and color
			rock.Material = groundHit.Material
			rock.Color = groundHit.Instance.Color

			-- Add slight color variation for realism
			local colorVariation = math.random(-15, 15) / 100 -- Ã‚Â±15% variation
			rock.Color = Color3.new(
				math.clamp(rock.Color.R + colorVariation, 0, 1),
				math.clamp(rock.Color.G + colorVariation, 0, 1),
				math.clamp(rock.Color.B + colorVariation, 0, 1)
			)

			-- Start position slightly underground
			local startY = groundHit.Position.Y - rock.Size.Y/2
			rock.Position = Vector3.new(groundHit.Position.X, startY, groundHit.Position.Z)

			-- Random rotation for natural look
			rock.CFrame = rock.CFrame * CFrame.Angles(
				math.rad(math.random(0, 360)),
				math.rad(math.random(0, 360)),
				math.rad(math.random(0, 360))
			)

			-- Create BodyVelocity for physics-based movement
			local bodyVelocity = Instance.new("BodyVelocity")
			bodyVelocity.MaxForce = Vector3.new(math.huge, math.huge, math.huge)

			-- Calculate velocity components based on lookVector
			local targetHeight = math.random(minHeight * 100, maxHeight * 100) / 100
			local verticalVelocity = math.sqrt(3 * workspace.Gravity * targetHeight) + math.random(eruptionForce * 50, eruptionForce * 100) / 100

			-- Forward momentum in lookVector direction with some spread
			local forwardMomentum = math.random(forwardForce * 70, forwardForce * 130) / 100
			local spreadAngle = math.rad(math.random(-30, 30)) -- Ã‚Â±30 degree spread

			-- Apply spread by rotating around the up vector
			local spreadDirection = (forwardVector * math.cos(spreadAngle) + rightVector * math.sin(spreadAngle)).Unit

			-- Combine vertical and horizontal components
			bodyVelocity.Velocity = Vector3.new(0, verticalVelocity, 0) + spreadDirection * forwardMomentum
			bodyVelocity.Parent = rock

			-- Enable physics
			rock.Anchored = false

			-- Cleanup and effects
			task.spawn(function()
				-- Remove BodyVelocity after initial burst
				task.wait(0.3)
				if bodyVelocity then
					bodyVelocity:Destroy()
				end

				-- Add rotation while flying
				local bodyAngularVelocity = Instance.new("BodyAngularVelocity")
				bodyAngularVelocity.MaxTorque = Vector3.new(math.huge, math.huge, math.huge)
				bodyAngularVelocity.AngularVelocity = Vector3.new(
					math.random(-10, 10),
					math.random(-10, 10),
					math.random(-10, 10)
				)
				bodyAngularVelocity.Parent = rock

				-- Clean up after landing
				task.wait(math.random(1,3))
				if bodyAngularVelocity then
					bodyAngularVelocity:Destroy()
				end

				-- Fade out and destroy
				task.wait(math.random(200, 400) / 100) -- 2-4 seconds

				local fadeTime = 1.5
				local originalTransparency = rock.Transparency

				TS:Create(rock, TweenInfo.new(fadeTime, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out), {
					Transparency = 1,
					Position = rock.Position + Vector3.new(0, -2, 0) -- Sink slightly
				}):Play()

				Debris:AddItem(rock, fadeTime + 0.1)
			end)
		end

		-- Small delay between rock spawns for staggered eruption effect
		if i % 3 == 0 then -- Every 3rd rock
			task.wait(0.025) -- 25ms delay
		end
	end
end

function GeneralFunctionModule.smoothCameraTransition(character, transitionTime)
	if character ~= player.Character then return end
	
	player.Character.AliveData.CameraWork.Value = true

	local transitionTime = transitionTime or 0.8

	-- Store original camera state
	local originalCameraType = camera.CameraType
	local originalCameraSubject = camera.CameraSubject

	-- Ensure camera is in scriptable mode for smooth control
	camera.CameraType = Enum.CameraType.Scriptable

	-- Calculate target camera position based on character's current direction
	local characterCFrame = character.HumanoidRootPart.CFrame
	local characterLookVector = characterCFrame.LookVector
	local characterPosition = characterCFrame.Position

	-- Standard third-person camera offset
	local cameraOffset = Vector3.new(0, 5, 12) -- Height and distance
	local targetPosition = characterPosition - characterLookVector * cameraOffset.Z + Vector3.new(0, cameraOffset.Y, 0)

	-- Create target CFrame looking at character
	local targetCFrame = CFrame.new(targetPosition, characterPosition)

	-- Smooth tween to target position
	local tweenInfo = TweenInfo.new(
		transitionTime,
		Enum.EasingStyle.Exponential,
		Enum.EasingDirection.Out,
		0, false, 0
	)

	local tween = TS:Create(camera, tweenInfo, {CFrame = targetCFrame})
	tween:Play()

	-- Restore normal camera after transition
	tween.Completed:Connect(function()
		camera.CameraType = Enum.CameraType.Custom
		camera.CameraSubject = originalCameraSubject
		
		player.Character.AliveData.CameraWork.Value = false
	end)

	return tween
end

--[[
function GeneralFunctionModule.simpleCutscene(properties)
	print("Starting Simple Cutscene, Properties: ", properties)
	local cCFrame = workspace.CurrentCamera.CFrame
	local ft = 0
	local connection

	local frames = Cutscenes[properties.cutsceneName].Frames
	--local isInversed = properties.inversed or false -- New property

	camera.CameraType = Enum.CameraType.Scriptable

	connection = RunService.RenderStepped:Connect(function(DT)
		ft += DT * 60

		local nf = frames:FindFirstChild(tonumber(math.ceil(ft)))

		if nf then
			local offset = nf.Value

			if properties.inversed then
				print("SIMPLE CUTSCENE!!!!!!!!!!!!!!!!!!!!")
				-- We mirror the X (left/right) and Y (up/down) 
				-- while keeping Z (forward/back) the same to maintain the distance
				-- We also invert the rotation to face the same relative direction
				local p = offset.Position
				local x, y, z, R00, R01, R02, R10, R11, R12, R20, R21, R22 = offset:GetComponents()

				-- Invert X and Y positions and the rotation matrix for mirroring
				offset = CFrame.new(-x, -y, z) * offset.Rotation:Inverse()
			end

			camera.CFrame = properties.focusPoint.CFrame * offset
		else
			connection:Disconnect()
			camera.CameraType = Enum.CameraType.Custom
			camera.CFrame = cCFrame
		end
	end)
end
]]

local UserGameSettings = UserSettings():GetService("UserGameSettings") -- put near the top of GeneralFunctions

function GeneralFunctionModule.simpleCutscene(properties)
	local cCFrame = workspace.CurrentCamera.CFrame
	local ft = 0
	local connection

	local frames = Cutscenes[properties.cutsceneName].Frames
	local focusCFrame = properties.focusCFrame or properties.focusPoint.CFrame

	camera.CameraType = Enum.CameraType.Scriptable
	player.Character.AliveData.CameraWork.Value = true

	-- Neutralize shift lock LOCALLY (the server can't exit an active lock):
	-- AutoRotate off stops the humanoid honoring rotation at all, and the RenderStep
	-- override out-writes the PlayerModule, which re-asserts CameraRelative every frame
	local humanoid = player.Character:FindFirstChildOfClass("Humanoid")
	if humanoid then humanoid.AutoRotate = false end

	-- pcall both ways: BindToRenderStep errors if the name is already bound
	-- (overlapping cutscenes), and UnbindFromRenderStep errors if it isn't
	pcall(function() RunService:UnbindFromRenderStep("CutsceneShiftlockOverride") end)
	RunService:BindToRenderStep("CutsceneShiftlockOverride", Enum.RenderPriority.Camera.Value + 1, function()
		UserGameSettings.RotationType = Enum.RotationType.MovementRelative
	end)

	connection = RunService.RenderStepped:Connect(function(DT)
		ft += DT * 60

		local nf = frames:FindFirstChild(tonumber(math.ceil(ft)))

		if nf then
			camera.CFrame = focusCFrame * nf.Value
		else
			connection:Disconnect()
			camera.CameraType = Enum.CameraType.Custom
			camera.CFrame = cCFrame
			player.Character.AliveData.CameraWork.Value = false

			-- Restore shift lock behavior
			pcall(function() RunService:UnbindFromRenderStep("CutsceneShiftlockOverride") end)
			if humanoid and humanoid.Parent then
				-- Don't restore a snapshot Ã¢â‚¬â€ Animate owns AutoRotate via the Cutscene
				-- flag, so re-derive it: only stay off if a cutscene is still active
				humanoid.AutoRotate = not player.Character.AliveData.Cutscene.Value
			end
		end
	end)
end



--[[
function GeneralFunctionModule.simpleCutscene(properties)
	local cCFrame = workspace.CurrentCamera.CFrame
	local ft = 0
	local connection

	local frames = Cutscenes[properties.cutsceneName].Frames

	camera.CameraType = Enum.CameraType.Scriptable

	player.Character.AliveData.CameraWork.Value = true

	connection = RunService.RenderStepped:Connect(function(DT)
		ft += DT * 60

		local nf = frames:FindFirstChild(tonumber(math.ceil(ft)))

		if nf then
			camera.CFrame = properties.focusPoint.CFrame * nf.Value
		else
			connection:Disconnect()
			camera.CameraType = Enum.CameraType.Custom
			camera.CFrame = cCFrame
			player.Character.AliveData.CameraWork.Value = false
		end
	end)
end
]]


return GeneralFunctionModule
