local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")

local GeneralFunctions = require(RS.Modules.GeneralFunctions)
local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local player = game.Players.LocalPlayer

local SFX = {
	Impact = "rbxassetid://77976844187167"
}

local VFX = {
	StoneDummy = RS.Assets.General.StoneDummy,
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .8
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 150

-- Applies this client's Moveset SFX preference at the moment of playback (read
-- live, so changing the setting affects the next sound immediately) instead of
-- baking it into every clone's Volume individually
local function playSFX(sound : Sound)
	sound.Volume = sound.Volume * (PlayerSettings.InputSettings.MovesetSFX or 1)
	sound:Play()
end

local pinpoint = Instance.new("Part")
pinpoint.CanCollide = false
pinpoint.CanTouch = false

local MiscModule = {}

-- CLIENT SIDE (Enhanced for multi-wall craters)
function MiscModule.wallBounce(Properties)
	local character = Properties.character
	local wallSurfaces = Properties.wallSurfaces or {}
	local craterCenter = Properties.craterCenter or character.HumanoidRootPart.Position

	-- If no wall surfaces provided, fall back to single wall detection
	if #wallSurfaces == 0 then
		local characterPosition = character.HumanoidRootPart.Position
		local raycastParams = RaycastParams.new()
		raycastParams.FilterType = Enum.RaycastFilterType.Exclude
		raycastParams.FilterDescendantsInstances = {workspace.FX, workspace.Entities, character}

		-- Try to find at least one wall
		local directions = {
			character.HumanoidRootPart.CFrame.LookVector,
			-character.HumanoidRootPart.CFrame.LookVector,
			character.HumanoidRootPart.CFrame.RightVector,
			-character.HumanoidRootPart.CFrame.RightVector,
		}

		for _, direction in ipairs(directions) do
			local rayResult = workspace:Raycast(characterPosition, direction * 15, raycastParams)
			if rayResult and rayResult.Instance.CollisionGroup == "Wall" then
				table.insert(wallSurfaces, {
					position = rayResult.Position,
					normal = rayResult.Normal,
					distance = (rayResult.Position - characterPosition).Magnitude,
					instance = rayResult.Instance
				})
				break
			end
		end
	end

	if Properties.character == player.Character then
		GeneralFunctions.CameraShake(nil, 1, .25)
	end

	-- Create craters for each wall surface found
	if #wallSurfaces > 0 then
		-- Group surfaces by similar normals to avoid duplicate craters
		local surfaceGroups = {}
		local groupThreshold = 0.8 -- Dot product threshold for similar normals

		for _, surface in ipairs(wallSurfaces) do
			local addedToGroup = false

			-- Try to add to existing group
			for _, group in ipairs(surfaceGroups) do
				local avgNormal = group.averageNormal
				local dot = surface.normal:Dot(avgNormal)

				if dot > groupThreshold then
					-- Add to this group and update average
					local count = #group.surfaces
					group.averageNormal = (avgNormal * count + surface.normal) / (count + 1)
					group.averagePosition = (group.averagePosition * count + surface.position) / (count + 1)
					table.insert(group.surfaces, surface)
					addedToGroup = true
					break
				end
			end

			-- Create new group if not added to existing one
			if not addedToGroup then
				table.insert(surfaceGroups, {
					averageNormal = surface.normal,
					averagePosition = surface.position,
					surfaces = {surface}
				})
			end
		end

		-- Create crater for each surface group
		for _, group in ipairs(surfaceGroups) do
			-- Calculate crater size based on distance and number of surfaces
			local avgDistance = 0
			for _, surface in ipairs(group.surfaces) do
				avgDistance = avgDistance + surface.distance
			end
			avgDistance = avgDistance / #group.surfaces

			-- Adjust crater size based on distance and surface count
			local sizeMultiplier = math.max(0.5, math.min(2, 3 / avgDistance))
			local surfaceBonus = math.min(1.5, 1 + (#group.surfaces - 1) * 0.2)

			GeneralFunctions.WallCrater({
				Rotation = 0,
				XRadius = 1.5 * sizeMultiplier * surfaceBonus,
				ZRadius = 2.5 * sizeMultiplier * surfaceBonus,
				character = character,
				Result = {
					Position = group.averagePosition,
					Normal = group.averageNormal.Unit
				}
			})
		end
	else
		-- Fallback: create crater at character position
		GeneralFunctions.WallCrater({
			Rotation = 0,
			XRadius = 1.5,
			ZRadius = 2.5,
			character = character,
			Result = {
				Position = craterCenter,
				Normal = Vector3.new(0, 1, 0)
			}
		})
	end

	character.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	character.UpperTorso.BlockBreakerVFX.Circles:Emit(7)
end

function MiscModule.wallBounceAdvanced(Properties)
	local character = Properties.character
	local wallSurfaces = Properties.wallSurfaces or {}
	local craterCenter = Properties.craterCenter or character.HumanoidRootPart.Position

	if #wallSurfaces == 0 then return end

	if Properties.character == player.Character then
		GeneralFunctions.CameraShake(nil, 1, .25)
	end

	print("Found", #wallSurfaces, "wall surfaces") -- Debug

	-- STRATEGY 1: If only 1-2 surfaces, create single optimized crater
	if #wallSurfaces <= 2 then
		local avgPosition = Vector3.new(0, 0, 0)
		local avgNormal = Vector3.new(0, 0, 0)

		for _, surface in ipairs(wallSurfaces) do
			avgPosition = avgPosition + surface.position
			avgNormal = avgNormal + surface.normal
		end

		avgPosition = avgPosition / #wallSurfaces
		avgNormal = avgNormal.Unit

		GeneralFunctions.WallCrater({
			Rotation = 0,
			XRadius = 2.5, -- Larger single crater
			ZRadius = 3.5,
			character = character,
			Result = {
				Position = avgPosition,
				Normal = avgNormal
			}
		})

		-- STRATEGY 2: For 3+ surfaces, create smart grouped craters
	else
		-- Group surfaces by proximity and normal similarity
		local craterGroups = {}
		local groupRadius = 2.5 -- How close surfaces need to be to group
		local normalThreshold = 0.6 -- How similar normals need to be

		for _, surface in ipairs(wallSurfaces) do
			local addedToGroup = false

			-- Try to add to existing group
			for _, group in ipairs(craterGroups) do
				local distToGroup = (surface.position - group.center).Magnitude
				local normalSimilarity = surface.normal:Dot(group.averageNormal)

				if distToGroup < groupRadius and normalSimilarity > normalThreshold then
					-- Add to this group
					local count = #group.surfaces
					group.center = (group.center * count + surface.position) / (count + 1)
					group.averageNormal = (group.averageNormal * count + surface.normal) / (count + 1)
					table.insert(group.surfaces, surface)
					addedToGroup = true
					break
				end
			end

			-- Create new group if not added
			if not addedToGroup then
				table.insert(craterGroups, {
					center = surface.position,
					averageNormal = surface.normal,
					surfaces = {surface}
				})
			end
		end

		print("Created", #craterGroups, "crater groups") -- Debug

		-- Create one crater per group (much fewer total craters)
		for _, group in ipairs(craterGroups) do
			local surfaceCount = #group.surfaces
			local sizeMultiplier = math.min(2, 1 + (surfaceCount - 1) * 0.3) -- Bigger for more surfaces

			GeneralFunctions.WallCrater({
				Rotation = 0,
				XRadius = 1.8 * sizeMultiplier,
				ZRadius = 2.2 * sizeMultiplier,
				character = character,
				Result = {
					Position = group.center,
					Normal = group.averageNormal.Unit
				}
			})
		end
	end

	character.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
	character.UpperTorso.BlockBreakerVFX.Circles:Emit(7)
end

function MiscModule.wallBounceUnified(Properties)
	local character = Properties.character
	local wallSurfaces = Properties.wallSurfaces or {}
	local craterCenter = Properties.craterCenter or character.HumanoidRootPart.Position
	print("WallBounceUnified Properties: ", Properties)
	if #wallSurfaces == 0 then return end

	if Properties.character == player.Character then
		GeneralFunctions.CameraShake(nil, 1, .25)
	end

	task.spawn(function()
		-- Create ONE large crater that adapts to the overall wall configuration
		local avgPosition = Vector3.new(0, 0, 0)
		local avgNormal = Vector3.new(0, 0, 0)
		local maxDistance = 0

		for _, surface in ipairs(wallSurfaces) do
			avgPosition = avgPosition + surface.position
			avgNormal = avgNormal + surface.normal
			local dist = (surface.position - craterCenter).Magnitude
			if dist > maxDistance then
				maxDistance = dist
			end
		end

		avgPosition = avgPosition / #wallSurfaces
		avgNormal = avgNormal.Unit

		-- Size crater based on spread of surfaces
		local baseSize = 1.5
		local spreadMultiplier = math.min(2, 1 + maxDistance / 3)

		local pinpointClone = pinpoint:Clone()
		pinpointClone.Anchored = true
		pinpointClone.Parent = workspace.FX
		pinpointClone.Transparency = 1
		pinpointClone.Position = avgPosition

		local Sound = SoundTemplate:Clone()
		Sound.Parent = pinpointClone
		Sound.Volume = 1.5
		Sound.SoundId = SFX.Impact
		playSFX(Sound)

		Debris:AddItem(Sound, 20)
		Debris:AddItem(pinpointClone, 20)

		GeneralFunctions.WallCrater({
			Rotation = 0,
			XRadius = baseSize * spreadMultiplier,
			ZRadius = baseSize * spreadMultiplier * 1.2,
			character = character,
			Result = {
				Position = avgPosition,
				Normal = avgNormal
			}
		})

		character.UpperTorso.BlockBreakerVFX.Circles:Emit(5)
		character.UpperTorso.BlockBreakerVFX.Circles:Emit(7)
	end)
end

function MiscModule.BuyingEmote(Properties)
	print("BuyingEmote Reached: 1")
	print("BuyingEmote Reached: 2")
	GeneralFunctions.simpleCutscene({
		cutsceneName = "ChestOpen",
		focusPoint = game.Workspace.Stalls.EmoteShop["Shop Keep"]:FindFirstChild("HumanoidRootPart"),
	})
end

return MiscModule
