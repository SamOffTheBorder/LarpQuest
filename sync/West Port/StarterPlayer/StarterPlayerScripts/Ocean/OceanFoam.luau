--!strict
--[[
	OceanFoam

	Bounded discrete foam for the production ocean. Crest samples and shore
	breakers read OceanField directly, while no rectangular texture slab or
	per-frame EditableMesh color/alpha/UV mutation is used. The optional budget
	is supplied by OceanQuality and affects visual instances only.

	Three layers, all with a fixed instance count decided in Attach:
	  * crest whitecaps  -- thin flat foam blobs that fade in on wave crests
	  * shore breakers   -- cached waterline raycast hits, animated foam strips
	  * crest spray      -- a small ParticleEmitter pool that each frame hops to
	                        the strongest crest samples and mists white spray.
	Every blob also carries a soft foam Texture and a wider low-alpha foam patch
	so the surface reads as froth rather than plastic pills.
]]

local OceanField = require(game:GetService("ReplicatedStorage").Modules.Ocean.OceanField)
local Workspace = game:GetService("Workspace")

local OceanFoam = {}

local SAMPLE_OFFSET = 2.5
-- Built-in Roblox foam/spray art. Bundled assets so no upload is required and
-- the look is consistent across clients.
local FOAM_TEXTURE = "rbxasset://textures/water/foam.png"
local SPRAY_TEXTURE = "rbxasset://textures/particles/smoke_main.dds"
local DEFAULT_VISUAL = {
	whitecapColor = Color3.fromHex("F4FFFC"),
	whitecapShoulderColor = Color3.fromHex("9EDDE0"),
	whitecapStrength = 0.8,
	whitecapThreshold = 0.42,
	whitecapPeakStart = 0.72,
	whitecapPeakFull = 0.92,
	whitecapEdgeFadeFraction = 0.12,
	whitecapSpacing = 65,
	whitecapLength = 11,
	whitecapWidth = 1.15,
	foamBlobSize = 1.6,
	whitecapMaxBlobs = 900,
	whitecapHeightOffset = 0.09,
	sprayEmitterCount = 10,
	sprayThreshold = 0.55,
	sprayRate = 14,
	shoreFoamEnabled = true,
	shoreFoamScanSpacing = 48,
	shoreFoamRayLength = 34,
	shoreFoamMaxSegments = 110,
	shoreFoamLength = 15,
	shoreFoamWidth = 2.2,
	shoreFoamStrength = 0.72,
	shoreFoamHeightOffset = 0.11,
}

local function smoothstep(edge0: number, edge1: number, value: number): number
	local x = math.clamp((value - edge0) / math.max(edge1 - edge0, 0.001), 0, 1)
	return x * x * (3 - 2 * x)
end

local function createFoamBlob(name: string, color: Color3, parent: Instance): Part
	local blob = Instance.new("Part")
	blob.Name = name
	blob.Shape = Enum.PartType.Ball
	blob.Anchored = true
	blob.CanCollide = false
	blob.CanQuery = false
	blob.CanTouch = false
	blob.CastShadow = false
	blob.Material = Enum.Material.SmoothPlastic
	blob.Color = color
	blob.Transparency = 1
	blob.Parent = parent

	-- Soft foam texture on the top face turns the flat blob into a frothy patch.
	-- The blob's own Transparency still gates the whole thing on/off per frame;
	-- this only breaks up its silhouette.
	local froth = Instance.new("Texture")
	froth.Name = "Froth"
	froth.Texture = FOAM_TEXTURE
	froth.Face = Enum.NormalId.Top
	froth.Color3 = color
	froth.StudsPerTileU = 6
	froth.StudsPerTileV = 6
	froth.Transparency = 0.15
	froth.Parent = blob

	return blob
end

-- One reusable crest-spray emitter. The host Part is invisible; only the
-- ParticleEmitter (its sole child) renders. Enabled/disabled per frame as
-- crests move under it.
local function createSprayEmitter(color: Color3, rate: number, parent: Instance): Part
	local anchor = Instance.new("Part")
	anchor.Name = "CrestSpray"
	anchor.Size = Vector3.new(0.2, 0.2, 0.2)
	anchor.Anchored = true
	anchor.CanCollide = false
	anchor.CanQuery = false
	anchor.CanTouch = false
	anchor.CastShadow = false
	anchor.Transparency = 1
	anchor.Parent = parent

	local emitter = Instance.new("ParticleEmitter")
	emitter.Texture = SPRAY_TEXTURE
	emitter.Color = ColorSequence.new(color)
	emitter.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 1),
		NumberSequenceKeypoint.new(0.15, 0.35),
		NumberSequenceKeypoint.new(1, 1),
	})
	emitter.Size = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 1.5),
		NumberSequenceKeypoint.new(1, 5),
	})
	emitter.Lifetime = NumberRange.new(0.5, 1.0)
	emitter.Rate = 0
	emitter.Speed = NumberRange.new(6, 12)
	emitter.SpreadAngle = Vector2.new(35, 35)
	emitter.Acceleration = Vector3.new(0, -50, 0)
	emitter.Drag = 3
	emitter.Rotation = NumberRange.new(0, 360)
	emitter.RotSpeed = NumberRange.new(-60, 60)
	emitter.LightEmission = 0.35
	emitter.EmissionDirection = Enum.NormalId.Top
	emitter.Enabled = false
	emitter:SetAttribute("BaseRate", rate)
	emitter.Parent = anchor

	return anchor
end

local function sampleCrest(x: number, z: number, t: number, preparedProfile: any): (number, number, Vector3)
	local center = OceanField.Normal(x, z, t, preparedProfile)
	local dx = OceanField.Normal(x + SAMPLE_OFFSET, z, t, preparedProfile)
	local dz = OceanField.Normal(x, z + SAMPLE_OFFSET, t, preparedProfile)
	local deviation = (dx - center).Magnitude + (dz - center).Magnitude
	local curvature = smoothstep(0.015, 0.11, deviation)

	local totalAmplitude = 0
	for _, component in preparedProfile.components do
		totalAmplitude += math.abs(component.amplitude)
	end
	if totalAmplitude <= 0 then
		return curvature, 0, center
	end

	local height = OceanField.Height(x, z, t, preparedProfile)
	local normalizedHeight = (height / totalAmplitude + 1) * 0.5
	local crestHeight = smoothstep(0.46, 0.78, normalizedHeight)
	local peaked = crestHeight * (0.45 + 0.55 * curvature)
	local ahead = OceanField.Height(x, z, t + 0.12, preparedProfile)
	local rising = smoothstep(-0.015, 0.05, (ahead - height) / totalAmplitude)
	local building = 0.72 + 0.28 * rising
	return math.clamp(math.max(peaked * building, crestHeight * 0.85), 0, 1), height, center
end

function OceanFoam.CrestFactor(x: number, z: number, t: number, preparedProfile: any): number
	local crest = sampleCrest(x, z, t, preparedProfile)
	return crest
end

type CrestSample = {
	localX: number,
	localZ: number,
	blob: Part,
	froth: Texture,
	edgeFade: number,
	worldX: number,
	worldZ: number,
	height: number,
	crest: number,
}

type ShoreBreaker = {
	blobs: { Part },
	x: number,
	z: number,
	tangent: Vector3,
}

type SprayEmitter = {
	anchor: Part,
	emitter: ParticleEmitter,
	baseRate: number,
}

type FoamInstance = {
	Update: (self: FoamInstance, t: number) -> (),
	SetVisible: (self: FoamInstance, visible: boolean) -> (),
	GetInstanceCount: (self: FoamInstance) -> number,
	Destroy: (self: FoamInstance) -> (),
}

function OceanFoam.Attach(meshPart: MeshPart, preparedProfile: any, shorelinePatch: any?, budget: any?): FoamInstance
	local visual = preparedProfile.visual or DEFAULT_VISUAL
	local parent = meshPart.Parent or meshPart
	local crestFolder = Instance.new("Folder")
	crestFolder.Name = "OceanCrestFoam"
	crestFolder.Parent = parent
	local shoreFolder = Instance.new("Folder")
	shoreFolder.Name = "OceanShoreBreakers"
	shoreFolder.Parent = parent

	local crestBlobs: { CrestSample } = {}
	local spacing = math.max(visual.whitecapSpacing or 65, 12)
	-- The tier value and art-profile value are both ceilings. Letting the tier
	-- replace the profile cap made a calm Harbor pass allocate High's full foam
	-- pool anyway, so visual tuning appeared to do nothing.
	local profileMaxCrest = math.max(0, math.floor(visual.whitecapMaxBlobs or 900))
	local maxCrest = math.min(
		profileMaxCrest,
		math.max(0, math.floor((budget and budget.maxCrestBlobs) or profileMaxCrest))
	)
	local columns = math.max(1, math.ceil(meshPart.Size.X / spacing))
	local rows = math.max(1, math.ceil(meshPart.Size.Z / spacing))
	if columns * rows > maxCrest and maxCrest > 0 then
		local aspect = meshPart.Size.X / math.max(meshPart.Size.Z, 0.001)
		columns = math.max(1, math.floor(math.sqrt(maxCrest * aspect)))
		rows = math.max(1, math.floor(maxCrest / columns))
	end
	for row = 0, rows - 1 do
		if #crestBlobs >= maxCrest then
			break
		end
		for column = 0, columns - 1 do
			if #crestBlobs >= maxCrest then
				break
			end
			-- Cell-centred samples avoid clipping ribbons at tile boundaries. When
			-- the instance cap reduces the lattice, spreading the reduced rows and
			-- columns across the full tile prevents foam bunching on one side.
			local localX = -meshPart.Size.X / 2 + (column + 0.5) * meshPart.Size.X / columns
			local localZ = -meshPart.Size.Z / 2 + (row + 0.5) * meshPart.Size.Z / rows
			local edgeDistance = 1 - math.max(
				math.abs(localX) / math.max(meshPart.Size.X / 2, 0.001),
				math.abs(localZ) / math.max(meshPart.Size.Z / 2, 0.001)
			)
			local edgeFade = smoothstep(0, visual.whitecapEdgeFadeFraction or 0.12, edgeDistance)
			local blob = createFoamBlob("CrestFoam", visual.whitecapColor, crestFolder)
			table.insert(crestBlobs, {
				localX = localX,
				localZ = localZ,
				blob = blob,
				froth = blob:FindFirstChild("Froth") :: Texture,
				edgeFade = edgeFade,
				worldX = 0,
				worldZ = 0,
				height = 0,
				crest = 0,
			})
		end
	end

	-- Crest spray: a small fixed emitter pool that hops onto the strongest crest
	-- samples each frame. Count is authored (sprayEmitterCount) and clamped by an
	-- optional budget, never scaled by patch size or distance travelled.
	local sprayFolder = Instance.new("Folder")
	sprayFolder.Name = "OceanCrestSpray"
	sprayFolder.Parent = parent
	local sprayEmitters: { SprayEmitter } = {}
	local profileSprayCount = math.max(0, math.floor(visual.sprayEmitterCount or 0))
	local sprayCount = math.min(
		profileSprayCount,
		math.max(0, math.floor((budget and budget.maxSprayEmitters) or profileSprayCount))
	)
	-- Spray needs crest samples to ride on; skip the pool entirely without them.
	if #crestBlobs == 0 then
		sprayCount = 0
	end
	local sprayRate = math.max(0, visual.sprayRate or 14)
	-- One reusable { x, z, crest } slot per emitter. The crest-spray pass fills
	-- these in place each frame so it never allocates.
	local sprayScratch: { any } = {}
	for _ = 1, sprayCount do
		local anchor = createSprayEmitter(visual.whitecapColor, sprayRate, sprayFolder)
		table.insert(sprayEmitters, {
			anchor = anchor,
			emitter = anchor:FindFirstChildOfClass("ParticleEmitter") :: ParticleEmitter,
			baseRate = sprayRate,
		})
		table.insert(sprayScratch, { x = 0, z = 0, height = 0, crest = 0, active = false })
	end

	local shoreBreakers: { ShoreBreaker } = {}
	if visual.shoreFoamEnabled then
		local profileMaxSegments = math.max(0, math.floor(visual.shoreFoamMaxSegments or 110))
		local maxSegments = math.min(
			profileMaxSegments,
			math.max(0, math.floor((budget and budget.maxShoreSegments) or profileMaxSegments))
		)
		local rayParams = RaycastParams.new()
		rayParams.RespectCanCollide = true
		local scanSpacing = math.max(visual.shoreFoamScanSpacing or 48, 4)
		local scanCenter = if shorelinePatch then shorelinePatch.center else meshPart.Position
		local scanSize = if shorelinePatch then shorelinePatch.size else Vector2.new(meshPart.Size.X, meshPart.Size.Z)
		local scanColumns = math.ceil(scanSize.X / scanSpacing)
		local scanRows = math.ceil(scanSize.Y / scanSpacing)
		local halfScanX = scanSize.X / 2
		local halfScanZ = scanSize.Y / 2
		local directions = { Vector3.xAxis, -Vector3.xAxis, Vector3.zAxis, -Vector3.zAxis }
		local seen: { [string]: boolean } = {}

		for row = 0, scanRows do
			if #shoreBreakers >= maxSegments then
				break
			end
			for column = 0, scanColumns do
				if #shoreBreakers >= maxSegments then
					break
				end
				local localX = -halfScanX + column * scanSpacing
				local localZ = -halfScanZ + row * scanSpacing
				local origin = scanCenter + Vector3.new(localX, 0.35, localZ)
				for _, direction in directions do
					if #shoreBreakers >= maxSegments then
						break
					end
					local result = Workspace:Raycast(origin, direction * (visual.shoreFoamRayLength or 34), rayParams)
					if result then
						local hitNormal = Vector3.new(result.Normal.X, 0, result.Normal.Z)
						if hitNormal.Magnitude > 0.2 then
							local key = string.format("%d:%d", math.floor(result.Position.X / scanSpacing), math.floor(result.Position.Z / scanSpacing))
							if not seen[key] then
								seen[key] = true
								local blobs = {}
								local blobCount = math.max(1, math.floor(visual.foamBlobCount or 4))
								for _ = 1, blobCount do
									table.insert(blobs, createFoamBlob("ShoreFoam", visual.whitecapColor, shoreFolder))
								end
								table.insert(shoreBreakers, {
									blobs = blobs,
									x = result.Position.X - hitNormal.Unit.X * (visual.shoreFoamWidth or 2.2) * 0.35,
									z = result.Position.Z - hitNormal.Unit.Z * (visual.shoreFoamWidth or 2.2) * 0.35,
									tangent = Vector3.new(-hitNormal.Z, 0, hitNormal.X),
								})
							end
						end
					end
				end
			end
		end
	end

	local visible = true
	local self: FoamInstance = {
		Update = nil :: any,
		SetVisible = nil :: any,
		GetInstanceCount = nil :: any,
		Destroy = nil :: any,
	}

	function self.Update(self: FoamInstance, t: number)
		if not visible then
			return
		end
		for _, sample in crestBlobs do
			local samplePoint = meshPart.CFrame:PointToWorldSpace(Vector3.new(sample.localX, 0, sample.localZ))
			local worldX = samplePoint.X
			local worldZ = samplePoint.Z
			local crest, height, normal = sampleCrest(worldX, worldZ, t, preparedProfile)
			sample.worldX = worldX
			sample.worldZ = worldZ
			sample.height = height
			sample.crest = crest
			local threshold = math.clamp(visual.whitecapThreshold or 0.42, 0, 0.99)
			local activity = smoothstep(threshold, 1, crest) * sample.edgeFade
			if activity <= 0.001 then
				sample.blob.Transparency = 1
				continue
			end
			local peak = smoothstep(
				math.max(threshold, visual.whitecapPeakStart or 0.72),
				math.max(threshold + 0.01, visual.whitecapPeakFull or 0.92),
				crest
			)
			local shoulderColor = visual.whitecapShoulderColor or visual.detailColor or visual.whitecapColor
			local crestColor = shoulderColor:Lerp(visual.whitecapColor, peak)
			sample.blob.Color = crestColor
			sample.froth.Color3 = crestColor:Lerp(visual.whitecapColor, peak)
			sample.blob.Size = Vector3.new(
				(visual.whitecapLength or 11) * (0.65 + 0.5 * activity),
				0.035,
				(visual.whitecapWidth or 1.15) * (0.7 + 0.45 * activity)
			)
			-- Align the long axis across the slope so each blob reads as a broken
			-- crest ribbon, then tilt it onto the analytic water surface.
			local acrossCrest = Vector3.new(normal.Z, 0, -normal.X)
			acrossCrest -= normal * acrossCrest:Dot(normal)
			if acrossCrest.Magnitude < 0.001 then
				acrossCrest = meshPart.CFrame.RightVector - normal * meshPart.CFrame.RightVector:Dot(normal)
			end
			acrossCrest = acrossCrest.Unit
			local back = acrossCrest:Cross(normal).Unit
			local position = Vector3.new(
				worldX,
				meshPart.Position.Y + height + (visual.whitecapHeightOffset or 0.09),
				worldZ
			)
			sample.blob.CFrame = CFrame.fromMatrix(position, acrossCrest, normal, back)
			sample.blob.Transparency = 1 - activity * (visual.whitecapStrength or 0.8)
		end

		for _, breaker in shoreBreakers do
			local height = OceanField.Height(breaker.x, breaker.z, t, preparedProfile)
			local crest = OceanFoam.CrestFactor(breaker.x, breaker.z, t, preparedProfile)
			local activity = 0.4 + crest * 0.6
			local position = Vector3.new(
				breaker.x,
				meshPart.Position.Y + height + (visual.shoreFoamHeightOffset or 0.11),
				breaker.z
			)
			for blobIndex, blob in breaker.blobs do
				local fraction = if #breaker.blobs == 1 then 0.5 else (blobIndex - 1) / (#breaker.blobs - 1)
				local along = (fraction - 0.5) * (visual.shoreFoamLength or 15)
				local wobble = math.sin(t * 1.35 + blobIndex * 2.1) * (visual.shoreFoamWidth or 2.2) * 0.22
				local blobSize = visual.foamBlobSize or 1.6
				blob.Size = Vector3.new(blobSize, 0.035, blobSize * 0.8)
				blob.CFrame = CFrame.new(position + breaker.tangent * along + Vector3.new(0, 0, wobble))
				blob.Transparency = 1 - activity * (visual.shoreFoamStrength or 0.72) * (0.7 + 0.3 * math.sin(t + blobIndex))
			end
		end

		-- Crest spray. One linear pass over the crest samples keeps the N
		-- strongest crests that clear sprayThreshold in the reusable sprayScratch
		-- slots (filled in place, no ordering needed), then each pooled emitter is
		-- parked on its slot with its rate scaled by how hard that crest breaks.
		-- Inactive slots idle their emitter at Rate 0 in place. Zero allocation.
		if #sprayEmitters > 0 then
			local sprayThreshold = math.clamp(visual.sprayThreshold or 0.55, 0, 0.99)
			local slotCount = #sprayScratch
			local filled = 0
			-- Index of the currently-weakest filled slot, so a stronger crest can
			-- evict it once every slot is taken.
			local weakestSlot = 0
			for i = 1, slotCount do
				sprayScratch[i].active = false
			end
			for _, sample in crestBlobs do
				local worldX = sample.worldX
				local worldZ = sample.worldZ
				local crest = sample.crest
				if crest >= sprayThreshold then
					local target = 0
					if filled < slotCount then
						filled += 1
						target = filled
					elseif crest > sprayScratch[weakestSlot].crest then
						target = weakestSlot
					end
					if target > 0 then
						local slot = sprayScratch[target]
						slot.x = worldX
						slot.z = worldZ
						slot.height = sample.height
						slot.crest = crest
						slot.active = true
						-- Recompute which filled slot is now weakest.
						weakestSlot = 1
						for i = 2, filled do
							if sprayScratch[i].crest < sprayScratch[weakestSlot].crest then
								weakestSlot = i
							end
						end
					end
				end
			end
			for index, spray in sprayEmitters do
				local pick = sprayScratch[index]
				if pick and pick.active then
					local strength = math.clamp(
						(pick.crest - sprayThreshold) / math.max(1 - sprayThreshold, 0.01),
						0,
						1
					)
					local surfaceY = meshPart.Position.Y
						+ pick.height
						+ (visual.whitecapHeightOffset or 0.09)
					spray.anchor.CFrame = CFrame.new(pick.x, surfaceY, pick.z)
					spray.emitter.Rate = spray.baseRate * (0.35 + 0.65 * strength)
				else
					spray.emitter.Rate = 0
				end
			end
		end
	end

	function self.SetVisible(self: FoamInstance, nextVisible: boolean)
		visible = nextVisible
		if not visible then
			for _, sample in crestBlobs do
				sample.blob.Transparency = 1
			end
			for _, breaker in shoreBreakers do
				for _, blob in breaker.blobs do
					blob.Transparency = 1
				end
			end
			for _, spray in sprayEmitters do
				spray.emitter.Rate = 0
			end
		end
	end

	function self.GetInstanceCount(self: FoamInstance): number
		local count = #crestBlobs + #sprayEmitters
		for _, breaker in shoreBreakers do
			count += #breaker.blobs
		end
		return count
	end

	function self.Destroy(self: FoamInstance)
		crestFolder:Destroy()
		shoreFolder:Destroy()
		sprayFolder:Destroy()
	end

	return self
end

return OceanFoam
