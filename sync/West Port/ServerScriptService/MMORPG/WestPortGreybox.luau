--!strict
--[[
	WestPortGreybox

	Stamps the WestPort Wave A greybox as ANCHORED PARTS: district ground slabs
	at their contract elevations, stairs and ramps, named anchors, non-blocking
	test volumes, temporary route signage and traversal measurement gates.

	Ground is parts, not terrain, for the blockout stage. Parts sit at exact
	stud heights, are instantly reversible, and can be re-stamped as many times
	as playtest iteration requires. Terrain sculpting waits for Landscape Base
	01, after the layout is frozen. The harbor's analytic OceanField is the
	authoritative water source; Terrain Water remains out of scope for this
	production harbor path.

	Run from the Studio command bar in the scratch place:

		require(game.ServerScriptService.MMORPG.WestPortGreybox).build()

	and remove everything it made with:

		require(game.ServerScriptService.MMORPG.WestPortGreybox).clear()

	District ground is filled from the Draft 03 / Draft 05 polygons, which are
	concave. Filling their bounding boxes would put ground where the plan has
	water, so this scan-converts each polygon into rows of slabs instead.
]]

local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local WestPortAnchors = require(script.Parent.WestPortAnchors)
local WaterSwimState = require(script.Parent.WaterSwimState)
local WaterProfiles = require(ReplicatedStorage.Modules.Ocean.WaterProfiles)

local WestPortGreybox = {}

local CONTAINER_NAME = "WestPort_Greybox"
local EXISTING_WAVE_CONTAINER_NAME = "WestPort_WaveA"

-- Width of one scan row when filling a polygon, in studs. Smaller means a
-- closer fit to diagonal edges and more parts; 16 keeps the part count sane
-- while staying well under the narrowest district dimension.
local ROW = 16
local SLAB_THICKNESS = 4

export type Poly = { { number } }

--[[
	Canonical district polygons, in planning-grid studs (X east, Y south,
	origin at the planning map's top-left). Lifted from the Draft 03 elevation
	layer via the Draft 05 geometry extraction, so the deck and the place agree.

	Do not hand-edit these to "fix" a shape in Studio. Fix the plan, re-extract,
	and re-stamp -- otherwise the place and the deck drift apart again.
]]
local REGIONS: { [string]: Poly } = {
	HARBOR = { {220,348}, {315,338}, {385,368}, {450,413}, {630,453},
		{720,540}, {590,548}, {450,526}, {295,481}, {250,418} },
	CUSTOMS = { {258,400}, {315,338}, {385,368}, {450,413},
		{430,452}, {352,462}, {290,442} },
	OLDTOWN = { {250,268}, {340,203}, {535,198}, {610,213}, {615,323},
		{655,398}, {630,453}, {450,413}, {385,368}, {315,338}, {220,348} },
	BLUFF = { {610,213}, {690,193}, {760,258}, {785,423},
		{720,540}, {630,453}, {655,398}, {615,323} },
	FIELD = { {475,18}, {676,13}, {735,73}, {656,133}, {501,129} },
	PIER = { {289,564}, {311,571}, {344,487}, {321,480} },
}

--[[
	Ground slabs to stamp, in order. `top` is the finished walking surface in
	studs above the water plane -- the LOW value of each band's contract range,
	because terraces are raised afterwards by hand.

	Order matters: later entries draw over earlier ones where they overlap,
	matching how the elevation actually stacks.
]]
local GROUND = {
	{ region = "HARBOR",  top = 12,  color = Color3.fromRGB(181, 138, 88),  material = Enum.Material.Sandstone,   name = "Harbor_Apron" },
	{ region = "CUSTOMS", top = 30,  color = Color3.fromRGB(185, 104, 63),  material = Enum.Material.Cobblestone, name = "Customs_Shelf" },
	{ region = "OLDTOWN", top = 55,  color = Color3.fromRGB(208, 176, 122), material = Enum.Material.Cobblestone, name = "OldTown_Terrace" },
	{ region = "BLUFF",   top = 95,  color = Color3.fromRGB(99, 113, 122),  material = Enum.Material.Rock,        name = "Bluff_Mass" },
	{ region = "FIELD",   top = 55,  color = Color3.fromRGB(102, 125, 91),  material = Enum.Material.Grass,       name = "Starter_Field" },
	{ region = "PIER",    top = 6,   color = Color3.fromRGB(142, 129, 117), material = Enum.Material.WoodPlanks,  name = "Ferry_Pier" },
}

--[[
	Hand-placed traversal geometry: the climbs between bands. These are the
	pieces the playtest is actually measuring, so they are stamped as explicit
	stepped runs rather than smoothed slopes.

	from/to are planning-grid points; fromY/toY are stud elevations.

	Runs are set by the grade ceiling, not by taste. A climb's run must be at
	least rise / tan(ceiling), so these lengths are derived:

		Tide Stair   rise 43, target 22 deg -> run >= 106
		Cargo Ramp   rise 43, target 16 deg -> run >= 150  (accessible)
		Bluff Stair  rise 40, target 22 deg -> run >=  99
		Bluff Ramp   rise 40, target 18 deg -> run >= 123

	The Cargo Ramp is the accessible route, so it gets a gentler target than the
	22 degree ceiling and runs as a dogleg along the harbor edge to find the
	length. `report()` re-checks all of this at build time.
]]
local CLIMBS = {
	{
		name = "Tide_Stair", kind = "stair",
		from = {330, 470}, to = {392, 380}, fromY = 12, toY = 55,
		width = 20, steps = 12, ceiling = 22,
		notes = "Dramatic climb. Landing every 12-18 vertical studs.",
	},
	{
		name = "Cargo_Ramp_Lower", kind = "ramp",
		from = {470, 500}, to = {556, 452}, fromY = 12, toY = 34,
		width = 18, steps = 7, ceiling = 16,
		notes = "Accessible route, lower leg. Doglegs east along the harbor edge.",
	},
	{
		name = "Cargo_Ramp_Upper", kind = "ramp",
		from = {556, 452}, to = {520, 388}, fromY = 34, toY = 55,
		width = 18, steps = 6, ceiling = 16,
		notes = "Accessible route, upper leg. Turns back west onto the Market terrace.",
	},
	{
		name = "Bluff_Stair", kind = "stair",
		from = {634, 436}, to = {688, 352}, fromY = 55, toY = 95,
		width = 16, steps = 10, ceiling = 22,
		notes = "Short direct climb to the Garrison bench.",
	},
	{
		name = "Bluff_Ramp", kind = "ramp",
		from = {706, 424}, to = {752, 296}, fromY = 55, toY = 95,
		width = 16, steps = 12, ceiling = 20,
		notes = "Longer cut-slope alternative. Keep under 20 degrees.",
	},
}

local KIND_COLOR: { [string]: Color3 } = {
	arrival = Color3.fromRGB(166, 68, 53),
	gate = Color3.fromRGB(166, 68, 53),
	interact = Color3.fromRGB(99, 113, 122),
	respawn = Color3.fromRGB(102, 125, 91),
	regroup = Color3.fromRGB(224, 170, 62),
	vista = Color3.fromRGB(224, 170, 62),
	route = Color3.fromRGB(142, 129, 117),
	mass = Color3.fromRGB(142, 129, 117),
	rescue = Color3.fromRGB(61, 126, 154),
	designer = Color3.fromRGB(91, 63, 115),
}

-- Harbor water placement. The authored water center is the world-space point
-- (10, 13.5, 215), chosen against the current spawn/land blockout. Keep the
-- footprint centered on this point so the distant VFX, near patch, and swim
-- registration all agree about where the harbor water lives.
local WATER_CENTER = Vector3.new(10, 13.5, 215)
local WATER_SIZE = Vector2.new(1520, 370)
local WATER_BOX = {
	minX = WATER_CENTER.X - WATER_SIZE.X / 2,
	minZ = WATER_CENTER.Z - WATER_SIZE.Y / 2,
	maxX = WATER_CENTER.X + WATER_SIZE.X / 2,
	maxZ = WATER_CENTER.Z + WATER_SIZE.Y / 2,
}
local SEA_FLOOR_Y = WATER_CENTER.Y - 45

local function toWorld(x: number, y: number, z: number): Vector3
	local o = WestPortAnchors.ORIGIN
	return Vector3.new(o.X + x, o.Y + y, o.Z + z)
end

local function container(): Folder
	local existing = Workspace:FindFirstChild(CONTAINER_NAME) or Workspace:FindFirstChild(EXISTING_WAVE_CONTAINER_NAME)
	if existing then
		return existing :: Folder
	end
	local folder = Instance.new("Folder")
	folder.Name = CONTAINER_NAME
	folder.Parent = Workspace
	return folder
end

local function newFolder(name: string, parent: Instance): Folder
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

-- Publish the authored High Quality blockout as tiny, hidden client reference
-- cells. TerrainPart is streamed with the world, so a client near one end of
-- the harbor may not receive every source Part at bootstrap time. The copies
-- carry the same size, position, rotation, and attributes while remaining
-- non-physical and persistent; the visual renderer can therefore build the
-- complete grid without disabling StreamingEnabled for the whole place.
local function publishWaterGridReferences()
	local terrainPart = Workspace:FindFirstChild("TerrainPart")
	local water = terrainPart and terrainPart:FindFirstChild("Water")
	local sourceFolder = water and water:FindFirstChild("High Quality")
	if not sourceFolder then
		return
	end

	local oldModel = Workspace:FindFirstChild("OceanGridReferences")
	if oldModel then
		oldModel:Destroy()
	end

	local model = Instance.new("Model")
	model.Name = "OceanGridReferences"
	model.ModelStreamingMode = Enum.ModelStreamingMode.Persistent
	local harborFolder = Instance.new("Folder")
	harborFolder.Name = "WestPortHarbor"
	harborFolder.Parent = model

	local cellCount = 0
	for _, qualityName in { "High", "Medium", "Low" } do
		local qualitySource = water:FindFirstChild(qualityName .. " Quality")
		if qualitySource then
			local folder = Instance.new("Folder")
			folder.Name = qualityName .. " Quality"
			folder.Parent = harborFolder
			local cellIndex = 0
			for _, source in qualitySource:GetChildren() do
				if source:IsA("BasePart") then
					cellIndex += 1
					cellCount += 1
					local reference = source:Clone()
					reference.Name = string.format("Cell_%02d", cellIndex)
					reference.Transparency = 1
					reference.CanCollide = false
					reference.CanQuery = false
					reference.CanTouch = false
					reference.CastShadow = false
					reference.Parent = folder
				end
			end
		end
	end

	if cellCount > 0 then
		model.Parent = Workspace
	else
		model:Destroy()
	end
end

--[[
	Scan-converts one polygon into horizontal spans.

	For each row of studs, finds where the row crosses the polygon's edges,
	sorts those crossings, and pairs them up: inside the shape runs between the
	1st and 2nd crossing, the 3rd and 4th, and so on. This is what makes
	concave districts fill correctly where a bounding box would not.

	Returns an array of {z, xStart, xEnd}.
]]
local function scanPolygon(poly: Poly, row: number): { { number } }
	local minZ, maxZ = math.huge, -math.huge
	for _, p in poly do
		minZ = math.min(minZ, p[2])
		maxZ = math.max(maxZ, p[2])
	end

	local spans = {}
	local z = math.floor(minZ / row) * row + row / 2

	while z < maxZ do
		local crossings = {}
		local count = #poly
		for i = 1, count do
			local a = poly[i]
			local b = poly[(i % count) + 1]
			local az, bz = a[2], b[2]
			-- Half-open test: counts each vertex once, so spans never double up.
			if (az <= z and bz > z) or (bz <= z and az > z) then
				local t = (z - az) / (bz - az)
				table.insert(crossings, a[1] + t * (b[1] - a[1]))
			end
		end

		table.sort(crossings)
		for i = 1, #crossings - 1, 2 do
			local x1, x2 = crossings[i], crossings[i + 1]
			if x2 - x1 >= 1 then
				table.insert(spans, { z, x1, x2 })
			end
		end
		z += row
	end

	return spans
end

--- Fills one polygon with anchored slabs whose top surface sits at `top`.
local function fillRegion(spec, parent: Instance): number
	local poly = REGIONS[spec.region]
	if not poly then
		warn(`WestPortGreybox: unknown region "{spec.region}"`)
		return 0
	end

	local folder = newFolder(spec.name, parent)
	local spans = scanPolygon(poly, ROW)

	for _, span in spans do
		local z, x1, x2 = span[1], span[2], span[3]
		local width = x2 - x1
		local slab = Instance.new("Part")
		slab.Name = string.format("%s_%d", spec.name, z)
		slab.Anchored = true
		slab.CanCollide = true
		slab.TopSurface = Enum.SurfaceType.Smooth
		slab.BottomSurface = Enum.SurfaceType.Smooth
		slab.Size = Vector3.new(width, SLAB_THICKNESS, ROW)
		-- Position by the slab's centre; `top` is the walking surface.
		slab.Position = toWorld(x1 + width / 2, spec.top - SLAB_THICKNESS / 2, z)
		slab.Color = spec.color
		slab.Material = spec.material
		slab.Parent = folder
		CollectionService:AddTag(slab, "WPGround")
	end

	return #spans
end

--- Stamps every district's ground.
function WestPortGreybox.buildGround(): number
	local folder = newFolder("Ground", container())
	local total = 0
	for _, spec in GROUND do
		total += fillRegion(spec, folder)
	end
	return total
end

--- Builds one stepped climb between two elevation bands.
local function buildClimb(spec, parent: Instance)
	local folder = newFolder(spec.name, parent)

	local x1, z1 = spec.from[1], spec.from[2]
	local x2, z2 = spec.to[1], spec.to[2]
	local dx, dz = x2 - x1, z2 - z1
	local run = math.sqrt(dx * dx + dz * dz)
	local rise = spec.toY - spec.fromY
	local steps = spec.steps
	local stepRun = run / steps
	local stepRise = rise / steps
	local angle = math.atan2(dx, dz)

	for i = 1, steps do
		local t = (i - 0.5) / steps
		local cx = x1 + dx * t
		local cz = z1 + dz * t

		local step = Instance.new("Part")
		step.Name = string.format("%s_%02d", spec.name, i)
		step.Anchored = true
		step.CanCollide = true
		step.TopSurface = Enum.SurfaceType.Smooth
		step.BottomSurface = Enum.SurfaceType.Smooth
		step.Material = if spec.kind == "stair"
			then Enum.Material.Slate
			else Enum.Material.Concrete
		step.Color = if spec.kind == "stair"
			then Color3.fromRGB(120, 116, 108)
			else Color3.fromRGB(185, 104, 63)

		-- A stair's tread is flat and its riser is the height jump between
		-- treads; a ramp is one continuous incline.
		local top = spec.fromY + stepRise * i
		if spec.kind == "stair" then
			step.Size = Vector3.new(spec.width, SLAB_THICKNESS, stepRun)
			step.CFrame = CFrame.new(toWorld(cx, top - SLAB_THICKNESS / 2, cz))
				* CFrame.Angles(0, angle, 0)
		else
			local slopeLen = math.sqrt(stepRun * stepRun + stepRise * stepRise)
			local pitch = math.atan2(stepRise, stepRun)
			local mid = spec.fromY + stepRise * (i - 0.5)
			step.Size = Vector3.new(spec.width, SLAB_THICKNESS, slopeLen)
			step.CFrame = CFrame.new(toWorld(cx, mid, cz))
				* CFrame.Angles(0, angle, 0)
				* CFrame.Angles(-pitch, 0, 0)
		end

		step.Parent = folder
		CollectionService:AddTag(step, "WPClimb")
	end

	folder:SetAttribute("Kind", spec.kind)
	folder:SetAttribute("Rise", rise)
	folder:SetAttribute("Run", run)
	folder:SetAttribute("GradeDegrees", math.deg(math.atan2(rise, run)))
	folder:SetAttribute("Notes", spec.notes)
end

--- Stamps the stairs and ramps between bands.
function WestPortGreybox.buildClimbs()
	local folder = newFolder("Climbs", container())
	for _, spec in CLIMBS do
		buildClimb(spec, folder)
	end
end

--[[
	Fills the sea. The harbor uses the analytic OceanField rather than Terrain
	water. Players should be able to helm a boat
	themselves inside the harbor, and Terrain Water's flat collision plane
	cannot support wave-following buoyancy (see design.md Decision D2-D4 and
	the vault note World Systems/Water & Large Bodies of Water.md Ã‚Â§0/Ã‚Â§4).

	This function now:
	  1. Publishes the harbor's bounded water-patch config (center/size/
	     profile name) as attributes on a Configuration instance, which
	     StarterPlayerScripts/Ocean's client bootstrap reads to build the
	     OceanMesh.Bones visual patch (rendering is inherently client-side;
	     the server does not build a SkinnedMeshPart here).
	  2. Registers that same patch with WaterSwimState so falling into the
	     harbor engages Swimming without Terrain Water's help.

	The OLD Terrain Water fill is kept, commented out immediately below, per
	design.md's Migration Plan step 5 ("keep that diff isolated/revertable").
	Rivers and lakes are UNCHANGED and still use Terrain Water Ã¢â‚¬â€ this swap is
	scoped to the harbor basin only.

		-- local terrain = Workspace.Terrain
		-- local a = toWorld(WATER_BOX.minX, SEA_FLOOR_Y, WATER_BOX.minZ)
		-- local b = toWorld(WATER_BOX.maxX, WestPortAnchors.WATER_LEVEL, WATER_BOX.maxZ)
		-- local region = Region3.new(
		-- 	Vector3.new(math.min(a.X, b.X), math.min(a.Y, b.Y), math.min(a.Z, b.Z)),
		-- 	Vector3.new(math.max(a.X, b.X), math.max(a.Y, b.Y), math.max(a.Z, b.Z))
		-- ):ExpandToGrid(4)
		-- terrain:FillRegion(region, 4, Enum.Material.Water)
]]
function WestPortGreybox.buildWater()
	publishWaterGridReferences()
	local oceanRegion = WaterProfiles.OceanRegions.WestPortHarbor
	assert(oceanRegion, "WestPortGreybox: WestPortHarbor ocean region is missing")
	local worldCenter = oceanRegion.center
	local sizeX = oceanRegion.size.X
	local sizeZ = oceanRegion.size.Y

	-- Published for the client bootstrap (StarterPlayerScripts/Ocean) to
	-- build the visual OceanMesh.Bones patch. Kept as attributes (not a
	-- ModuleScript return) so no server->client RemoteEvent plumbing is
	-- needed for a value that only needs to be read once at patch-build time.
	local config = Instance.new("Configuration")
	config.Name = "HarborWaterPatch"
	config:SetAttribute("CenterX", worldCenter.X)
	config:SetAttribute("CenterY", worldCenter.Y)
	config:SetAttribute("CenterZ", worldCenter.Z)
	config:SetAttribute("SizeX", sizeX)
	config:SetAttribute("SizeZ", sizeZ)
	config:SetAttribute("ProfileName", oceanRegion.profileName)
	config:SetAttribute("RegionName", oceanRegion.name)
	config:SetAttribute("WaterLevel", oceanRegion.waterLevel)
	config:SetAttribute("UseWorldCoverage", true)
	-- The current WestPort blockout uses the High Quality marker Parts as
	-- reference cells. Grid mode derives each near footprint from those Parts
	-- and allows all non-overlapping cells in range to render together.
	config:SetAttribute("UseMarkerGrid", true)
	-- High is a development fallback only. Release selection stays blocked until
	-- validation/profiling evidence is recorded for all three tiers.
	config:SetAttribute("QualityTier", "High")
	config:SetAttribute("QualityValidationStatus", "PendingEvidence")
	config.Parent = container()

	-- Swim-state trigger registration uses the same named OceanRegions entry as
	-- boat validation. No visual footprint is registered as gameplay water.
	WaterSwimState.RegisterRegion(oceanRegion.name)
	WaterSwimState.Start()
end

local function buildAnchor(anchor, parent: Instance)
	local marker = Instance.new("Part")
	marker.Name = anchor.id
	marker.Size = Vector3.new(4, 8, 4)
	marker.Position = WestPortAnchors.toWorld(anchor) + Vector3.new(0, 4, 0)
	marker.Anchored = true
	marker.CanCollide = false
	marker.CanQuery = false
	marker.CanTouch = false
	marker.Color = KIND_COLOR[anchor.kind] or Color3.fromRGB(142, 129, 117)
	marker.Material = Enum.Material.Neon
	marker.Transparency = 0.15
	marker.Parent = parent

	marker:SetAttribute("Label", anchor.label)
	marker:SetAttribute("Kind", anchor.kind)
	marker:SetAttribute("PlanX", anchor.x)
	marker:SetAttribute("PlanZ", anchor.z)
	marker:SetAttribute("PlanY", anchor.y)
	if anchor.notes then
		marker:SetAttribute("Notes", anchor.notes)
	end

	for _, tag in anchor.tags do
		CollectionService:AddTag(marker, tag)
	end

	local gui = Instance.new("BillboardGui")
	gui.Name = "Label"
	gui.Size = UDim2.fromOffset(220, 26)
	gui.StudsOffset = Vector3.new(0, 6, 0)
	gui.AlwaysOnTop = true
	gui.Parent = marker
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 0.25
	label.BackgroundColor3 = Color3.fromRGB(41, 46, 45)
	label.TextColor3 = Color3.fromRGB(242, 238, 229)
	label.TextScaled = true
	label.Font = Enum.Font.GothamMedium
	label.Text = anchor.label
	label.Parent = gui

	if anchor.radius then
		local volume = Instance.new("Part")
		volume.Name = anchor.id .. "_Volume"
		volume.Shape = Enum.PartType.Cylinder
		volume.Size = Vector3.new(16, anchor.radius * 2, anchor.radius * 2)
		volume.CFrame = CFrame.new(WestPortAnchors.toWorld(anchor) + Vector3.new(0, 8, 0))
			* CFrame.Angles(0, 0, math.rad(90))
		volume.Anchored = true
		volume.CanCollide = false
		volume.CanTouch = true
		volume.CanQuery = true
		volume.Transparency = 0.82
		volume.Color = marker.Color
		volume.Material = Enum.Material.SmoothPlastic
		volume.Parent = parent
		CollectionService:AddTag(volume, "WPVolume")
		volume:SetAttribute("AnchorId", anchor.id)
		volume:SetAttribute("Kind", anchor.kind)
	end
end

--- Places every anchor and its non-blocking test volume.
function WestPortGreybox.buildAnchors()
	local folder = newFolder("Anchors", container())

	for _, anchor in WestPortAnchors.ANCHORS do
		-- The Vault reservation is designer-only: a marker, never a volume and
		-- never a label a player could read.
		if anchor.kind == "designer" then
			local marker = Instance.new("Part")
			marker.Name = anchor.id
			marker.Size = Vector3.new(4, 4, 4)
			marker.Position = WestPortAnchors.toWorld(anchor)
			marker.Anchored = true
			marker.CanCollide = false
			marker.CanQuery = false
			marker.CanTouch = false
			marker.Transparency = 0.6
			marker.Color = KIND_COLOR.designer
			marker.Parent = folder
			marker:SetAttribute("Notes", anchor.notes)
			CollectionService:AddTag(marker, "WPDesignerOnly")
		else
			buildAnchor(anchor, folder)
		end
	end
end

--[[
	Temporary route signage. Disposable by design: it exists so the first blind
	playtests are not measuring "can you find an unsigned door". Remove it with
	clearSigns() once environmental wayfinding lands.
]]
function WestPortGreybox.buildSigns()
	local folder = newFolder("TemporarySigns", container())

	local signs = {
		{ at = "FerryArrival", text = "CUSTOMS Ã¢â€ â€™" },
		{ at = "CustomsGate", text = "MARKET / GUILD Ã¢â€ â€˜ (writ route)" },
		{ at = "TideStairHead", text = "MARKET SQUARE" },
		{ at = "MarketSquare", text = "GUILD Ã¢â€ Â Ã‚Â· INN Ã¢â€ â€™ Ã‚Â· GATE Ã¢â€ â€˜" },
		{ at = "GuildDesk", text = "TRAINING YARD (rear)" },
		{ at = "LandwardGate", text = "HOLY SWORD HIGHWAY Ã¢â‚¬â€ pass required" },
	}

	for _, sign in signs do
		local anchor = WestPortAnchors.get(sign.at)
		if not anchor then
			warn(`WestPortGreybox: sign references unknown anchor "{sign.at}"`)
			continue
		end
		local post = Instance.new("Part")
		post.Name = "Sign_" .. sign.at
		post.Size = Vector3.new(1, 14, 1)
		post.Position = WestPortAnchors.toWorld(anchor) + Vector3.new(6, 7, 0)
		post.Anchored = true
		post.CanCollide = false
		post.Color = Color3.fromRGB(132, 124, 110)
		post.Material = Enum.Material.WoodPlanks
		post.Parent = folder
		CollectionService:AddTag(post, "WPTemporarySign")

		local gui = Instance.new("BillboardGui")
		gui.Size = UDim2.fromOffset(300, 34)
		gui.StudsOffset = Vector3.new(0, 9, 0)
		gui.AlwaysOnTop = true
		gui.Parent = post
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundColor3 = Color3.fromRGB(224, 170, 62)
		label.TextColor3 = Color3.fromRGB(41, 46, 45)
		label.TextScaled = true
		label.Font = Enum.Font.GothamBold
		label.Text = sign.text
		label.Parent = gui
	end
end

--- Measurement gates at each route endpoint, so traversal is timed not guessed.
function WestPortGreybox.buildGates()
	local folder = newFolder("MeasurementGates", container())

	local seen: { [string]: boolean } = {}
	for _, route in WestPortAnchors.ROUTES do
		for _, anchorId in { route.via[1], route.via[#route.via] } do
			if seen[anchorId] then
				continue
			end
			seen[anchorId] = true
			local anchor = WestPortAnchors.get(anchorId)
			if not anchor then
				continue
			end
			local gate = Instance.new("Part")
			gate.Name = "Gate_" .. anchorId
			gate.Size = Vector3.new(28, 20, 2)
			gate.Position = WestPortAnchors.toWorld(anchor) + Vector3.new(0, 10, 0)
			gate.Anchored = true
			gate.CanCollide = false
			gate.CanTouch = true
			gate.Transparency = 0.75
			gate.Color = Color3.fromRGB(224, 170, 62)
			gate.Parent = folder
			gate:SetAttribute("AnchorId", anchorId)
			CollectionService:AddTag(gate, "WPMeasurementGate")
		end
	end
end

--[[
	Test state stubs. The temporary writ and the Gate pass are attributes on one
	config object so playtests can flip them by hand. This is NOT the quest
	system; Programming replaces it without moving any anchor.
]]
function WestPortGreybox.buildStateStubs()
	local config = Instance.new("Configuration")
	config.Name = "WestPortTestState"
	config.Parent = container()

	config:SetAttribute("HasTemporaryWrit", false)
	config:SetAttribute("HasPermanentPass", false)
	config:SetAttribute("GateUnlocked", false)
	config:SetAttribute("Note",
		"Test labels only. The writ opens the public core; the pass opens the "
			.. "Landward Gate. Flip by hand during playtests; do not build quest "
			.. "logic against these.")
end

--- Reports planned route lengths and the grade of every climb.
function WestPortGreybox.report()
	print("--- WestPort route lengths (planning floor, studs) ---")
	for _, route in WestPortAnchors.ROUTES do
		local length = WestPortAnchors.routeLength(route.id)
		local estimate = length / 16 -- ~16 studs/s at the default WalkSpeed
		local target = if route.targetLow
			then string.format("target %d-%ds", route.targetLow, route.targetHigh)
			else "no target"
		print(string.format("%-20s %6.0f studs  ~%4.1fs straight-line  (%s)",
			route.id, length, estimate, target))
	end

	print("--- Climb grades (each against its own ceiling) ---")
	local anyOver = false
	for _, spec in CLIMBS do
		local dx = spec.to[1] - spec.from[1]
		local dz = spec.to[2] - spec.from[2]
		local run = math.sqrt(dx * dx + dz * dz)
		local rise = spec.toY - spec.fromY
		local deg = math.deg(math.atan2(rise, run))
		local over = deg > spec.ceiling
		if over then
			anyOver = true
		end
		local flag
		if over then
			flag = string.format("  <-- OVER %d", spec.ceiling)
		else
			flag = string.format("  ok (<=%d)", spec.ceiling)
		end
		print(string.format("%-18s %-6s rise %3d  run %5.0f  %5.1f deg%s",
			spec.name, spec.kind, rise, run, deg, flag))
	end
	if anyOver then
		warn("WestPortGreybox: a climb exceeds its grade ceiling. Lengthen its run "
			.. "(run must be at least rise / tan(ceiling)) before playtesting.")
	end

	print("Straight-line estimates are a FLOOR. Real walking adds turns, slopes,")
	print("crowds and interaction pauses. Measure in engine; do not resize from this.")
end

--- Removes everything this script created. Terrain water is left alone.
function WestPortGreybox.clear()
	local existing = Workspace:FindFirstChild(CONTAINER_NAME)
	if existing then
		existing:Destroy()
	end
	WaterSwimState.UnregisterRegion("WestPortHarbor")
end

--- Removes only the temporary route signage, after wayfinding lands.
function WestPortGreybox.clearSigns()
	for _, sign in CollectionService:GetTagged("WPTemporarySign") do
		sign:Destroy()
	end
end

--[[
	Full build. Clears any previous stamp first, so this is safe to re-run as
	often as playtest iteration needs.

	Pass false to skip harbor-water configuration when the sea is already in
	place and you only want to re-stamp the parts.
]]
function WestPortGreybox.build(includeWater: boolean?)
	WestPortGreybox.clear()

	local slabs = WestPortGreybox.buildGround()
	WestPortGreybox.buildClimbs()

	if includeWater ~= false then
		WestPortGreybox.buildWater()
	end

	WestPortGreybox.buildAnchors()
	WestPortGreybox.buildSigns()
	WestPortGreybox.buildGates()
	WestPortGreybox.buildStateStubs()
	WestPortGreybox.report()

	print(string.format(
		"WestPort Wave A greybox built: %d ground slabs, %d climbs, %d anchors.",
		slabs, #CLIMBS, #WestPortAnchors.ANCHORS))
	print("Ground is flat parts at each band's LOW value. Terraces, landings and")
	print("cliff detail are hand work. Re-run build() any time to re-stamp.")
end

return WestPortGreybox
