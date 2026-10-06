-- Maps a planar sample onto connected world geometry. Flat areas use one normal
-- ray. At an edge, a local ray fan discovers all nearby faces, validates that a
-- candidate has enough surface beyond the hit, then transports the sample's
-- travel direction onto that face. The search is deliberately local: it bridges
-- construction seams and trim-sized gaps without snapping to a distant floor.

local SurfaceResolver = {}

local DEFAULTS = {
	StepLength = 0.9,
	NormalProbe = 3,
	NeighborhoodRadius = 4,
	GapBridge = 3.25,
	ContinuityDot = 0.72,
	ClimbNormalThreshold = 0.4,
	MaxTransitions = 12,
	MinimumSupport = 3,
}

local function surfaceAllowed(normal, options)
	return options.ClimbsSurfaces
		or math.abs(normal.Y) >= options.ClimbNormalThreshold
end

local function trace(options, event, data)
	if options.Debug then
		options.Debug(event, data)
	end
end

local function probeFace(point, normal, params, reach)
	return workspace:Raycast(
		point + normal * reach,
		-normal * (reach * 2),
		params
	)
end

local function addDirection(directions, direction)
	if direction.Magnitude <= 1e-4 then return end
	direction = direction.Unit
	for _, existing in ipairs(directions) do
		if existing:Dot(direction) > 0.995 then return end
	end
	table.insert(directions, direction)
end

local function localDirections(normal, tangent)
	local side = normal:Cross(tangent)
	if side.Magnitude <= 1e-4 then return {} end
	side = side.Unit

	local directions = {}
	for normalSign = -1, 1 do
		for tangentSign = -1, 1 do
			for sideSign = -1, 1 do
				if normalSign ~= 0 or tangentSign ~= 0 or sideSign ~= 0 then
					addDirection(
						directions,
						normal * normalSign + tangent * tangentSign + side * sideSign
					)
				end
			end
		end
	end

	-- The cube directions above are excellent for square corners. A Fibonacci
	-- sphere fills the angles between them so bevels, wedges, rotated meshes, and
	-- uneven architectural assemblies still receive several rays on each plane.
	local goldenAngle = math.pi * (3 - math.sqrt(5))
	for index = 0, 31 do
		local y = 1 - 2 * ((index + 0.5) / 32)
		local radial = math.sqrt(math.max(0, 1 - y * y))
		local angle = index * goldenAngle
		addDirection(
			directions,
			normal * y
				+ tangent * (math.cos(angle) * radial)
				+ side * (math.sin(angle) * radial)
		)
	end
	return directions
end

local function addCandidate(candidates, hit, currentPosition, currentNormal, options, weight)
	if not hit or not surfaceAllowed(hit.Normal, options) then return end
	if options.AnchorInstance
		and hit.Instance == options.AnchorInstance
		and hit.Normal:Dot(options.AnchorNormal) < -0.5
	then
		trace(options, "candidate-anchor-backside", {instance = hit.Instance.Name, normal = hit.Normal})
		return
	end
	local gap = (hit.Position - currentPosition).Magnitude
	if gap > options.StepLength + options.GapBridge then
		trace(options, "candidate-too-far", {gap = gap})
		return
	end
	if hit.Normal:Dot(currentNormal) < -0.9 then
		trace(options, "candidate-back-face", {normal = hit.Normal})
		return
	end

	for _, candidate in ipairs(candidates) do
		local planeDistance = math.abs(
			(hit.Position - candidate.hit.Position):Dot(candidate.hit.Normal)
		)
		if candidate.hit.Normal:Dot(hit.Normal) > 0.94
			and planeDistance < 0.65
		then
			candidate.votes += weight or 1
			if gap < candidate.gap then
				candidate.hit = hit
				candidate.gap = gap
			end
			return
		end
	end
	table.insert(candidates, {hit = hit, votes = weight or 1, gap = gap})
	trace(options, "candidate", {instance = hit.Instance.Name, position = hit.Position, normal = hit.Normal})
end

local function transportedDirections(direction, fromNormal, toNormal)
	local edge = fromNormal:Cross(toNormal)
	if edge.Magnitude <= 1e-4 then
		local projected = direction - toNormal * direction:Dot(toNormal)
		return projected.Magnitude > 1e-4 and {projected.Unit} or {}
	end

	-- Rotate the travel by exactly the rotation that maps the old outward normal
	-- to the new outward normal. This removes the +/- ambiguity at seams: a
	-- wall-to-floor transition continues out from the wall, while a convex wall
	-- transition naturally continues around its outside face.
	local angle = math.acos(math.clamp(fromNormal:Dot(toNormal), -1, 1))
	local rotation = CFrame.fromAxisAngle(edge.Unit, angle)
	local transported = rotation:VectorToWorldSpace(direction)
	transported -= toNormal * transported:Dot(toNormal)
	return transported.Magnitude > 1e-4 and {transported.Unit} or {}
end

local function supportFor(hit, direction, params, options)
	-- A normal probe can see a face through a solid when its ray begins inside
	-- that solid (common where a wall sits just above a floor). Check the route
	-- just outside the candidate face so we never continue underneath geometry.
	local clearanceStart = hit.Position + hit.Normal * 0.08 + direction * 0.05
	local clearance = workspace:Raycast(clearanceStart, direction * 1.75, params)
	if clearance and (clearance.Position - clearanceStart).Magnitude < 1.65 then
		return 0, math.huge
	end

	local support = 0
	local error = 0
	for _, distance in ipairs({0.55, 1.1, 1.8}) do
		local expected = hit.Position + direction * distance
		local found = probeFace(expected, hit.Normal, params, options.NormalProbe)
		if found and found.Normal:Dot(hit.Normal) >= options.ContinuityDot then
			support += 1
			error += (found.Position - expected).Magnitude
		end
	end
	return support, error
end

local function scanNeighborhood(desired, currentPosition, currentNormal, tangent, params, options)
	local candidates = {}
	local directions = localDirections(currentNormal, tangent)

	-- Concave corners are best seen from the last confirmed surface point.
	for _, offset in ipairs({0.05, -0.05, 0.3}) do
		local hit = workspace:Raycast(
			currentPosition + currentNormal * offset,
			tangent * (options.StepLength + options.GapBridge),
			params
		)
		addCandidate(candidates, hit, currentPosition, currentNormal, options, 2)
	end

	-- Shell-to-centre rays see faces on every side of tiny gaps and convex
	-- corners. Every accepted hit remains close to the previous confirmed point.
	for _, direction in ipairs(directions) do
		local start = desired + direction * options.NeighborhoodRadius
		local hit = workspace:Raycast(
			start,
			-direction * (options.NeighborhoodRadius * 2),
			params
		)
		addCandidate(candidates, hit, currentPosition, currentNormal, options, 1)
	end

	local best
	local bestScore = math.huge
	for _, candidate in ipairs(candidates) do
		local hit = candidate.hit
		for _, direction in ipairs(transportedDirections(tangent, currentNormal, hit.Normal)) do
			local support, supportError = supportFor(hit, direction, params, options)
			trace(options, "support", {instance = hit.Instance.Name, direction = direction, support = support})
			if support >= options.MinimumSupport then
				local desiredError = (hit.Position - desired).Magnitude
				local gap = (hit.Position - currentPosition).Magnitude
				local normalSimilarity = math.abs(hit.Normal:Dot(currentNormal))
				local score = desiredError
					+ gap * 0.2
					+ supportError * 0.35
					+ normalSimilarity * 0.15
					- support * 0.45
					- math.min(candidate.votes, 12) * 0.3
				if score < bestScore then
					bestScore = score
					best = {hit = hit, direction = direction}
				end
			end
		end
	end

	return best
end

local function tangentBasis(normal)
	local reference = math.abs(normal.Y) > 0.98 and Vector3.xAxis or Vector3.yAxis
	local right = normal:Cross(reference)
	if right.Magnitude <= 1e-4 then
		right = normal:Cross(Vector3.zAxis)
	end
	right = right.Unit
	return right, right:Cross(normal).Unit
end

local function addSurfacePatch(patches, hit, origin, radius, options, weight, anchor)
	if not hit or not surfaceAllowed(hit.Normal, options) then return end
	if (hit.Position - origin).Magnitude > radius + options.GapBridge then return end

	for _, patch in ipairs(patches) do
		local normalDot = patch.Normal:Dot(hit.Normal)
		local planeDistance = math.abs((hit.Position - patch.Position):Dot(patch.Normal))
		if normalDot > 0.92 and planeDistance < 0.8 then
			patch.Votes += weight
			if (hit.Position - origin).Magnitude < (patch.Position - origin).Magnitude then
				patch.Position = hit.Position
				patch.Instance = hit.Instance
			end
			return
		end
	end

	table.insert(patches, {
		Normal = hit.Normal.Unit,
		Position = hit.Position,
		Instance = hit.Instance,
		Votes = weight,
		Anchor = anchor or false,
	})
end

-- Discovers nearby surfaces before any visual pieces are generated. The scan
-- combines rays emitted from the impact with rays cast inward from a shell.
-- Outward rays find concave neighbors (wall/floor, inside corners); shell rays
-- find convex and offset faces. Hits are clustered into planes so trim pieces
-- cannot outweigh the main wall merely by being the nearest single hit.
function SurfaceResolver.Discover(origin, anchorNormal, radius, params, suppliedOptions)
	if not origin or not anchorNormal or anchorNormal.Magnitude <= 1e-4 or radius <= 0 then
		return {}
	end

	local options = table.clone(DEFAULTS)
	for key, value in pairs(suppliedOptions or {}) do options[key] = value end
	options.ClimbsSurfaces = options.ClimbsSurfaces ~= false

	local normal = anchorNormal.Unit
	local right, forward = tangentBasis(normal)
	local directions = localDirections(normal, right)
	for _, direction in ipairs(localDirections(normal, forward)) do
		addDirection(directions, direction)
	end

	local patches = {}
	local anchorHit = probeFace(origin, normal, params, options.NormalProbe)
	if anchorHit then
		addSurfacePatch(patches, anchorHit, origin, radius, options, 16, true)
	end

	local reach = radius + options.GapBridge
	local outwardStart = origin + normal * 0.08
	for _, direction in ipairs(directions) do
		local outward = workspace:Raycast(outwardStart, direction * reach, params)
		addSurfacePatch(patches, outward, origin, radius, options, 2, false)

		local shellStart = origin + direction * reach
		local inward = workspace:Raycast(shellStart, -direction * (reach * 2), params)
		if inward and inward.Normal:Dot(direction) > 0.05 then
			addSurfacePatch(patches, inward, origin, radius, options, 1, false)
		end
	end

	for index = #patches, 1, -1 do
		local patch = patches[index]
		local signedDistance = (origin - patch.Position):Dot(patch.Normal)
		patch.Center = origin - patch.Normal * signedDistance
		patch.Distance = math.abs(signedDistance)
		patch.AvailableRadius = math.sqrt(math.max(0, radius * radius - signedDistance * signedDistance))
		patch.SurfaceDistance = (patch.Position - origin).Magnitude
		patch.Right, patch.Forward = tangentBasis(patch.Normal)
		if not patch.Anchor and (patch.Votes < 3 or patch.AvailableRadius < 0.25) then
			table.remove(patches, index)
		end
	end

	-- A shell ray can enter the back of a thin Part and report the face opposite
	-- the visible one. Keep only one of an object's opposing planes: the anchor
	-- wins, otherwise the face physically closer to the impact wins.
	for index = #patches, 1, -1 do
		local patch = patches[index]
		for otherIndex, other in ipairs(patches) do
			if otherIndex ~= index
				and patch.Instance ~= workspace.Terrain
				and other.Instance == patch.Instance
				and other.Normal:Dot(patch.Normal) < -0.9
				and (other.Anchor or other.SurfaceDistance < patch.SurfaceDistance)
			then
				table.remove(patches, index)
				break
			end
		end
	end

	table.sort(patches, function(a, b)
		if a.Anchor ~= b.Anchor then return a.Anchor end
		return a.Votes > b.Votes
	end)

	local maximumPatches = suppliedOptions and suppliedOptions.MaxPatches or 8
	while #patches > maximumPatches do table.remove(patches) end
	return patches
end

-- Projects one requested point onto a discovered surface and returns the real
-- ray hit. The returned normal comes from that exact hit, so Terrain and mesh
-- curvature orient each crater/flame instance individually rather than using a
-- flat plane normal for the whole effect.
function SurfaceResolver.ProbePatch(patch, target, params, suppliedOptions)
	if not patch or not target then return nil end
	local options = table.clone(DEFAULTS)
	for key, value in pairs(suppliedOptions or {}) do options[key] = value end
	options.ClimbsSurfaces = options.ClimbsSurfaces ~= false

	local hit = probeFace(target, patch.Normal, params, options.NormalProbe)
	if not hit then return nil end
	if not surfaceAllowed(hit.Normal, options) then return nil end
	if hit.Normal:Dot(patch.Normal) < 0.55 then return nil end
	if math.abs((hit.Position - patch.Position):Dot(patch.Normal)) > options.GapBridge then return nil end
	return hit
end

function SurfaceResolver.Resolve(origin, samplePoint, anchorNormal, params, suppliedOptions)
	if not origin or not samplePoint or not anchorNormal or anchorNormal.Magnitude <= 1e-4 then
		return nil
	end

	local options = table.clone(DEFAULTS)
	for key, value in pairs(suppliedOptions or {}) do
		options[key] = value
	end
	options.ClimbsSurfaces = options.ClimbsSurfaces ~= false

	local normal = anchorNormal.Unit
	local anchorHit = probeFace(origin, normal, params, options.NormalProbe)
	if anchorHit and anchorHit.Normal:Dot(normal) >= options.ContinuityDot then
		options.AnchorInstance = anchorHit.Instance
		options.AnchorNormal = anchorHit.Normal.Unit
	end
	local travel = samplePoint - origin
	travel -= normal * travel:Dot(normal)
	local remaining = travel.Magnitude

	if remaining <= 1e-4 then
		local center = anchorHit or probeFace(origin, normal, params, options.NormalProbe)
		if center and surfaceAllowed(center.Normal, options) then
			return center, Vector3.zero
		end
		return nil
	end

	local tangent = travel.Unit
	local direct = probeFace(samplePoint, normal, params, options.NormalProbe)
	if direct
		and direct.Normal:Dot(normal) >= options.ContinuityDot
		and surfaceAllowed(direct.Normal, options)
	then
		return direct, tangent
	end

	local currentPosition = origin
	local transitions = 0
	local maximumSteps = math.ceil(remaining / options.StepLength)
		+ options.MaxTransitions * 2
		+ 4

	for _ = 1, maximumSteps do
		if remaining <= 1e-3 then break end
		local step = math.min(options.StepLength, remaining)
		local desired = currentPosition + tangent * step
		local guided = probeFace(desired, normal, params, options.NormalProbe)

		if guided
			and guided.Normal:Dot(normal) >= options.ContinuityDot
			and surfaceAllowed(guided.Normal, options)
		then
			currentPosition = guided.Position
			normal = guided.Normal.Unit
			local projected = tangent - normal * tangent:Dot(normal)
			if projected.Magnitude <= 1e-4 then return nil end
			tangent = projected.Unit
			remaining -= step
		else
			trace(options, "scan", {position = currentPosition, desired = desired, normal = normal, tangent = tangent})
			local transition = scanNeighborhood(
				desired,
				currentPosition,
				normal,
				tangent,
				params,
				options
			)
			if not transition then
				trace(options, "scan-miss", {position = currentPosition, desired = desired})
				return nil
			end

			transitions += 1
			if transitions > options.MaxTransitions then return nil end
			local travelled = math.clamp(
				(transition.hit.Position - currentPosition).Magnitude,
				0.15,
				step
			)
			currentPosition = transition.hit.Position
			normal = transition.hit.Normal.Unit
			tangent = transition.direction
			remaining -= travelled
			trace(options, "transition", {instance = transition.hit.Instance.Name, position = currentPosition, normal = normal, tangent = tangent, remaining = remaining})
		end
	end

	if remaining > 1e-3 then return nil end
	local final = probeFace(currentPosition, normal, params, options.NormalProbe)
	if final
		and final.Normal:Dot(normal) >= options.ContinuityDot
		and surfaceAllowed(final.Normal, options)
	then
		return final, tangent
	end
	return nil
end

return SurfaceResolver
