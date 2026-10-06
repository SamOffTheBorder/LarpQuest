--!strict
--[[
	BoatBoundsValidator

	Server-side sanity validation for client boat travel. It never reads visual
	parts, near meshes, pooled tiles, or EditableMesh geometry. The production
	region variant resolves the exact OceanRegions membership used by
	WaterSwimState, while the bounded PatchBounds variant remains available for
	non-ocean test routes.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local OceanRegions = require(ReplicatedStorage.Modules.Ocean.OceanRegions)

local BoatBoundsValidator = {}

export type PatchBounds = {
	center: Vector3,
	size: Vector2,
}

export type BoatState = {
	lastPosition: Vector3,
	lastUpdateTime: number,
}

local MAX_SPEED_STUDS_PER_SEC = 60
local PATCH_MARGIN = 4

function BoatBoundsValidator.IsWithinPatch(position: Vector3, bounds: PatchBounds): boolean
	local halfW = bounds.size.X / 2 + PATCH_MARGIN
	local halfL = bounds.size.Y / 2 + PATCH_MARGIN
	local dx = math.abs(position.X - bounds.center.X)
	local dz = math.abs(position.Z - bounds.center.Z)
	return dx <= halfW and dz <= halfL
end

--- Shared custom-water membership check. This is the same authored lookup
--- WaterSwimState uses; visual horizon tiles never affect the result.
function BoatBoundsValidator.GetOceanMembership(position: Vector3): any?
	return OceanRegions.Find(position.X, position.Z, true)
end

function BoatBoundsValidator.IsWithinOceanRegion(position: Vector3): boolean
	return BoatBoundsValidator.GetOceanMembership(position) ~= nil
end

local function speedIsValid(state: BoatState, reportedPosition: Vector3, now: number): boolean
	local dt = math.max(now - state.lastUpdateTime, 1 / 240)
	local impliedSpeed = (reportedPosition - state.lastPosition).Magnitude / dt
	return impliedSpeed <= MAX_SPEED_STUDS_PER_SEC
end

function BoatBoundsValidator.Validate(
	state: BoatState,
	reportedPosition: Vector3,
	now: number,
	bounds: PatchBounds
): (boolean, Vector3)
	local speedOk = speedIsValid(state, reportedPosition, now)
	local withinPatch = BoatBoundsValidator.IsWithinPatch(reportedPosition, bounds)
	if speedOk and withinPatch then
		return true, reportedPosition
	end
	return false, state.lastPosition
end

--- Region-backed production variant. It preserves the speed sanity check and
--- uses the shared gameplay-enabled region result instead of any visual part.
function BoatBoundsValidator.ValidateInOceanRegion(
	state: BoatState,
	reportedPosition: Vector3,
	now: number
): (boolean, Vector3)
	if speedIsValid(state, reportedPosition, now)
		and BoatBoundsValidator.IsWithinOceanRegion(reportedPosition) then
		return true, reportedPosition
	end
	return false, state.lastPosition
end

function BoatBoundsValidator.NewState(initialPosition: Vector3, now: number): BoatState
	return {
		lastPosition = initialPosition,
		lastUpdateTime = now,
	}
end

return BoatBoundsValidator

