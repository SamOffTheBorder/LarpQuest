--!strict
--[[
	WaterSwimState

	Reconstructs the small piece of Terrain Water behavior needed by the custom
	ocean. Gameplay membership comes from OceanRegions; the visual renderer and
	its instances are never queried. A legacy RegisterPatch entry remains for
	isolated tests, but production WestPort registration uses RegisterRegion.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local OceanField = require(ReplicatedStorage.Modules.Ocean.OceanField)
local OceanRegions = require(ReplicatedStorage.Modules.Ocean.OceanRegions)
local WaterProfiles = require(ReplicatedStorage.Modules.Ocean.WaterProfiles)
local Clock = require(ReplicatedStorage.Modules.Ocean.Clock)

local WaterSwimState = {}

export type RegisteredPatch = {
	center: Vector3,
	size: Vector2,
	preparedProfile: any,
	waterLevel: number?,
}

local ENTER_DEPTH = 0.5
local EXIT_CLEARANCE = 1.5
local patches: { RegisteredPatch } = {}
local registeredRegions: { [string]: boolean } = {}
local preparedProfiles: { [string]: any } = {}
local activeCharacters: { [Model]: boolean } = {}
local connection: RBXScriptConnection? = nil

function WaterSwimState.RegisterPatch(patch: RegisteredPatch)
	table.insert(patches, patch)
end

--- Registers a named authored gameplay region. The same OceanRegions.Find
--- call is used by BoatBoundsValidator, so visual coverage cannot alter either
--- system's answer.
function WaterSwimState.RegisterRegion(regionName: string)
	if registeredRegions[regionName] then
		return
	end
	local region = OceanRegions.Regions[regionName]
	assert(region, string.format("WaterSwimState: unknown ocean region %q", regionName))
	assert(region.gameplayEnabled, string.format("WaterSwimState: region %q is visual-only", regionName))
	local profile = WaterProfiles[region.profileName]
	assert(profile, string.format("WaterSwimState: region %q has unknown profile %q", regionName, region.profileName))
	registeredRegions[regionName] = true
	preparedProfiles[regionName] = OceanField.PrepareProfile(profile)
end

function WaterSwimState.UnregisterRegion(regionName: string)
	registeredRegions[regionName] = nil
	preparedProfiles[regionName] = nil
end

function WaterSwimState.ClearPatches()
	table.clear(patches)
end

function WaterSwimState.ClearRegions()
	table.clear(registeredRegions)
	table.clear(preparedProfiles)
	table.clear(activeCharacters)
end

local function findLegacyPatch(x: number, z: number): RegisteredPatch?
	for _, patch in patches do
		local halfW = patch.size.X / 2
		local halfL = patch.size.Y / 2
		if math.abs(x - patch.center.X) <= halfW and math.abs(z - patch.center.Z) <= halfL then
			return patch
		end
	end
	return nil
end

local function findWater(x: number, z: number): (any?, any?, number?)
	-- This is the production path: one authored membership lookup, independent
	-- of near meshes, pooled tiles, collision, or EditableMesh availability.
	local region = OceanRegions.Find(x, z, true)
	if region and registeredRegions[region.name] then
		return region, preparedProfiles[region.name], region.waterLevel
	end

	-- Isolated command-bar tests may register a bounded patch directly. It is
	-- intentionally after authored regions so production cannot override the
	-- shared contract with a visual footprint.
	local patch = findLegacyPatch(x, z)
	if patch then
		return patch, patch.preparedProfile, patch.waterLevel or patch.center.Y
	end
	return nil, nil, nil
end

local function releaseSwimming(humanoid: Humanoid)
	if humanoid:GetState() ~= Enum.HumanoidStateType.Swimming then
		return
	end
	humanoid:ChangeState(if humanoid.FloorMaterial == Enum.Material.Air
		then Enum.HumanoidStateType.Freefall
		else Enum.HumanoidStateType.Running)
end

local function checkCharacter(character: Model)
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	local rootPart = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not humanoid or not rootPart then
		return
	end
	if humanoid:GetState() == Enum.HumanoidStateType.Dead then
		activeCharacters[character] = nil
		return
	end

	local position = rootPart.Position
	local membership, preparedProfile, waterLevel = findWater(position.X, position.Z)
	if not membership or not preparedProfile or waterLevel == nil then
		if activeCharacters[character] then
			activeCharacters[character] = nil
			releaseSwimming(humanoid)
		end
		return
	end
	activeCharacters[character] = true

	local surfaceHeight = waterLevel + OceanField.Height(position.X, position.Z, Clock.Now(), preparedProfile)
	local state = humanoid:GetState()
	if position.Y < surfaceHeight - ENTER_DEPTH then
		if state ~= Enum.HumanoidStateType.Swimming then
			humanoid:ChangeState(Enum.HumanoidStateType.Swimming)
		end
	elseif state == Enum.HumanoidStateType.Swimming and position.Y > surfaceHeight + EXIT_CLEARANCE then
		releaseSwimming(humanoid)
	end
end

function WaterSwimState.Start()
	if connection then
		return
	end
	connection = RunService.Heartbeat:Connect(function()
		for _, player in Players:GetPlayers() do
			if player.Character then
				checkCharacter(player.Character)
			end
		end
	end)
end

function WaterSwimState.Stop()
	if connection then
		connection:Disconnect()
		connection = nil
	end
	table.clear(activeCharacters)
end

return WaterSwimState

