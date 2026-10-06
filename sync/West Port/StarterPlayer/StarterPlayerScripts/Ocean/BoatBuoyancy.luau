--!strict
--[[
	BoatBuoyancy

	Client-authoritative boat buoyancy controller (design.md Decision D3,
	specs/boat-buoyancy/spec.md). Samples OceanField.Height directly at a
	handful of hull probe points — never the rendered mesh — and averages
	them into heave (Y position) + yaw only. No pitch/roll in v1.

	Why client-authoritative: sailing is a travel/fishing beat, not the
	competitive core loop (unlike MTO-Battle Grounds' combat, which needs
	server authority). The controlling player's client drives the boat's
	CFrame every frame; the server only bounds-checks (see
	BoatBoundsValidator.luau) rather than re-simulating buoyancy. Revisit if
	boat racing/PvP or cargo-value stakes are ever added.

	Probe layout: 4 points (bow, stern, port, starboard) is the minimum that
	can derive both heave and yaw from a single sample set; the exact count
	(4-8 per specs/boat-buoyancy/spec.md) and offsets are tunable per hull
	size without touching this controller's logic.
]]

local OceanField = require(game:GetService("ReplicatedStorage").Modules.Ocean.OceanField)

local BoatBuoyancy = {}

export type ProbeLayout = {
	-- Local-space offsets from the boat's PrimaryPart pivot, at deck height.
	-- Default: bow, stern, port, starboard (4 probes).
	offsets: { Vector3 },
}

export type BoatHandle = {
	model: Model,
	primaryPart: BasePart,
	preparedProfile: any,
	probes: ProbeLayout,
	baseY: number,
}

local DEFAULT_PROBES: ProbeLayout = {
	offsets = {
		Vector3.new(0, 0, 8), -- bow
		Vector3.new(0, 0, -8), -- stern
		Vector3.new(-4, 0, 0), -- port
		Vector3.new(4, 0, 0), -- starboard
	},
}

function BoatBuoyancy.MakeHandle(model: Model, preparedProfile: any, probes: ProbeLayout?, baseY: number?): BoatHandle
	assert(model.PrimaryPart, "BoatBuoyancy: boat Model must have a PrimaryPart set")
	return {
		model = model,
		primaryPart = model.PrimaryPart,
		preparedProfile = preparedProfile,
		probes = probes or DEFAULT_PROBES,
		baseY = baseY or model.PrimaryPart.Position.Y,
	}
end

--[[
	Computes the target heave (world Y) and yaw (radians) for one update tick,
	without applying it — kept pure/side-effect-free so it's easy to unit
	test or reuse from a different driver (e.g. AlignPosition/AlignOrientation
	targets instead of direct CFrame writes).
]]
function BoatBuoyancy.ComputeTarget(handle: BoatHandle, t: number): (number, number)
	local currentCFrame = handle.primaryPart.CFrame
	local heights: { number } = table.create(#handle.probes.offsets)
	local worldPoints: { Vector3 } = table.create(#handle.probes.offsets)

	for i, offset in handle.probes.offsets do
		local worldPoint = currentCFrame:PointToWorldSpace(offset)
		worldPoints[i] = worldPoint
		heights[i] = OceanField.Height(worldPoint.X, worldPoint.Z, t, handle.preparedProfile)
	end

	-- Heave: simple average across probes.
	local heaveSum = 0
	for _, h in heights do
		heaveSum += h
	end
	local heave = handle.baseY + heaveSum / #heights

	-- Yaw: derive from the bow/stern height differential's implied slope,
	-- falling back to the boat's current facing if bow/stern probes aren't
	-- present in a custom layout. This intentionally never touches pitch or
	-- roll (specs/boat-buoyancy/spec.md: "Boat motion is heave and yaw only").
	local yaw = math.atan2(currentCFrame.LookVector.X, currentCFrame.LookVector.Z)
	if #worldPoints >= 2 then
		local bow, stern = worldPoints[1], worldPoints[2]
		local dx, dz = bow.X - stern.X, bow.Z - stern.Z
		if dx ~= 0 or dz ~= 0 then
			yaw = math.atan2(dx, dz)
		end
	end

	return heave, yaw
end

--- Applies the computed heave/yaw to the boat's PrimaryPart, preserving X/Z
--- position (steering/throttle is a separate concern this controller doesn't
--- own) and holding pitch/roll at zero.
function BoatBuoyancy.Apply(handle: BoatHandle, t: number)
	local heave, yaw = BoatBuoyancy.ComputeTarget(handle, t)
	local current = handle.primaryPart.CFrame
	local position = Vector3.new(current.Position.X, heave, current.Position.Z)
	handle.primaryPart.CFrame = CFrame.new(position) * CFrame.Angles(0, yaw, 0)
end

return BoatBuoyancy
