--!strict
--[[
	WestPortAnchors

	The single source of truth for WestPort Wave A greybox anchors, routes and
	elevation bands. Terrain may be resculpted freely around these anchors, but
	anchor NAMES and ROLES are the contract with Programming and must not change
	without review (see openspec/changes/westport-arrival-spine-greybox).

	Coordinate space
	----------------
	Positions are stated in the Draft 03/04 planning grid: X east, Z south, both
	in studs, origin at the planning map's top-left corner. Y is the provisional
	elevation above the water plane, which is the project datum at Y = 0.

	`toWorld` converts a planning position into a Roblox world Vector3 so the
	planning deck and the place stay reconcilable. Anchors are re-seated onto the
	sculpted surface at build time by WestPortGreybox.server.luau, so the Y here
	is a target, not a measurement.
]]

local WestPortAnchors = {}

-- Planning-grid origin in world space. Change this to move the whole city
-- without invalidating any planning coordinate in the deck.
WestPortAnchors.ORIGIN = Vector3.new(0, 0, 0)

-- The water plane. Every elevation in the deck is measured from this.
WestPortAnchors.WATER_LEVEL = 0

export type AnchorKind =
	"arrival" | "gate" | "interact" | "respawn" | "regroup"
| "vista" | "route" | "mass" | "rescue" | "designer"

export type Anchor = {
	id: string,
	label: string,
	kind: AnchorKind,
	x: number,
	z: number,
	y: number,
	radius: number?,
	tags: { string },
	notes: string?,
}

WestPortAnchors.BANDS = {
	{ id = "harbor",  label = "Harbor apron",     low = 0,   high = 12,  material = Enum.Material.Sandstone },
	{ id = "customs", label = "Customs shelf",    low = 12,  high = 30,  material = Enum.Material.Cobblestone },
	{ id = "oldtown", label = "Old Town / Market", low = 25,  high = 55,  material = Enum.Material.Cobblestone },
	{ id = "bluff",   label = "Bluff / Garrison", low = 60,  high = 95,  material = Enum.Material.Rock },
	{ id = "ridge",   label = "Upper ridge",      low = 80,  high = 120, material = Enum.Material.Rock },
	{ id = "field",   label = "Starter Field",    low = 40,  high = 55,  material = Enum.Material.Grass },
}

WestPortAnchors.ANCHORS = {
	{
		id = "FerryArrival", label = "Ferry Dock arrival", kind = "arrival",
		x = 288, z = 537, y = 4, radius = 24,
		tags = { "WPAnchor", "WPArrival", "WPNoCollide" },
		notes = "First-arrival spawn. Movement-safe bubble; no combat, trade or body-blocking.",
	},
	{
		id = "BreakfastStall", label = "Dockside Breakfast Stall", kind = "interact",
		x = 326, z = 473, y = 8, radius = 12,
		tags = { "WPAnchor", "WPInteract" },
		notes = "Optional flavor beat before Customs. Never a progress gate.",
	},
	{
		id = "CustomsGate", label = "Customs House turnstile", kind = "gate",
		x = 342, z = 435, y = 20, radius = 16,
		tags = { "WPAnchor", "WPGate", "WPStateWrit" },
		notes = "Authored pinch. Carries the temporary-writ test state label.",
	},
	{
		id = "TideStairFoot", label = "Tide Stair foot", kind = "route",
		x = 356, z = 402, y = 16,
		tags = { "WPAnchor", "WPRoute" },
	},
	{
		id = "TideStairHead", label = "Tide Stair head", kind = "route",
		x = 386, z = 362, y = 42,
		tags = { "WPAnchor", "WPRoute", "WPReveal" },
		notes = "Market Square becomes visible here and not before. Reveal gate.",
	},
	{
		id = "CargoRamp", label = "Accessible cargo ramp", kind = "route",
		x = 466, z = 444, y = 28,
		tags = { "WPAnchor", "WPRoute", "WPAccessible" },
		notes = "Accessible twin of the Tide Stair. Grade must stay under 22 degrees.",
	},
	{
		id = "MarketSquare", label = "Market Square", kind = "regroup",
		x = 471, z = 309, y = 52, radius = 56,
		tags = { "WPAnchor", "WPRegroup", "WPCrowd" },
		notes = "Central social node. Active center 90-130 studs across; never an empty circle.",
	},
	{
		id = "NoticePost", label = "Notice post and well", kind = "regroup",
		x = 570, z = 328, y = 52, radius = 14,
		tags = { "WPAnchor", "WPRegroup" },
	},
	{
		id = "GuildDesk", label = "Adventurer's Guild Branch", kind = "interact",
		x = 414, z = 241, y = 50, radius = 14,
		tags = { "WPAnchor", "WPInteract", "WPNoCollide" },
		notes = "Counter is non-blocking. Bounty board is a prop, not UI, at greybox.",
	},
	{
		id = "TrainingYard", label = "Training Yard", kind = "interact",
		x = 342, z = 233, y = 48, radius = 20,
		tags = { "WPAnchor", "WPInteract" },
		notes = "Attached to the Guild by design. Target Guild-to-yard time is 5-10 s.",
	},
	{
		id = "InnRespawn", label = "Salt Anchor Inn recovery", kind = "respawn",
		x = 516, z = 358, y = 50, radius = 18,
		tags = { "WPAnchor", "WPRespawn", "WPNoCollide" },
		notes = "Local-death respawn. Protection ends after the player exits the pocket.",
	},
	{
		id = "StableYard", label = "Stable Yard and carriage stand", kind = "interact",
		x = 589, z = 402, y = 48, radius = 20,
		tags = { "WPAnchor", "WPInteract" },
	},
	{
		id = "LandwardGate", label = "Landward Gate", kind = "gate",
		x = 602, z = 257, y = 54, radius = 22,
		tags = { "WPAnchor", "WPGate", "WPStatePass" },
		notes = "Gate unlock test state. Frames the Highway to the horizon.",
	},
	{
		id = "Garrison", label = "Garrison / Watch Post", kind = "interact",
		x = 676, z = 247, y = 88, radius = 18,
		tags = { "WPAnchor", "WPInteract" },
	},
	{
		id = "Chapel", label = "Chapel of the Waves", kind = "interact",
		x = 722, z = 310, y = 92, radius = 16,
		tags = { "WPAnchor", "WPInteract" },
	},
	{
		id = "Overlook", label = "The Overlook", kind = "vista",
		x = 747, z = 370, y = 104, radius = 16,
		tags = { "WPAnchor", "WPVista" },
		notes = "Terminates at a hard cliff edge. No descent to water from here.",
	},
	{
		id = "BluffRampHead", label = "Bluff ramp head", kind = "route",
		x = 722, z = 395, y = 78,
		tags = { "WPAnchor", "WPRoute", "WPAccessible" },
	},
	{
		id = "WarehouseRow", label = "Warehouse row", kind = "mass",
		x = 423, z = 475, y = 10,
		tags = { "WPAnchor", "WPMass" },
	},
	{
		id = "CargoYard", label = "Cargo yard and cranes", kind = "mass",
		x = 279, z = 380, y = 8,
		tags = { "WPAnchor", "WPMass" },
	},
	{
		id = "RescueWest", label = "Rescue ladder - west quay", kind = "rescue",
		x = 302, z = 502, y = 2, radius = 10,
		tags = { "WPAnchor", "WPRescue" },
	},
	{
		id = "RescueCenter", label = "Rescue ladder - ferry berth", kind = "rescue",
		x = 452, z = 538, y = 2, radius = 10,
		tags = { "WPAnchor", "WPRescue" },
	},
	{
		id = "RescueEast", label = "Rescue ledge - shingle", kind = "rescue",
		x = 596, z = 546, y = 2, radius = 10,
		tags = { "WPAnchor", "WPRescue" },
	},
	{
		id = "VaultReservation", label = "Veiled Beacon Vault (reserved)", kind = "designer",
		x = 783, z = 185, y = 108,
		tags = { "WPAnchor", "WPDesignerOnly" },
		notes = "RESERVATION ONLY. No interior, clue, trigger or Circle marker at greybox. "
			.. "Must not appear on any public planning layer or public geometry.",
	},
} :: { Anchor }

WestPortAnchors.ROUTES = {
	{
		id = "ArrivalSequence", label = "Ferry -> Customs -> Market",
		targetLow = 40, targetHigh = 60,
		via = { "FerryArrival", "BreakfastStall", "CustomsGate", "TideStairFoot", "TideStairHead", "MarketSquare" },
	},
	{
		id = "FerryToCustoms", label = "Ferry Dock -> Customs",
		targetLow = nil, targetHigh = nil,
		via = { "FerryArrival", "CustomsGate" },
	},
	{
		id = "CustomsToMarket", label = "Customs -> Market Square",
		targetLow = 15, targetHigh = 25,
		via = { "CustomsGate", "TideStairFoot", "TideStairHead", "MarketSquare" },
	},
	{
		id = "SpawnToGuild", label = "Spawn -> Guild Branch",
		targetLow = 15, targetHigh = 25,
		via = { "InnRespawn", "MarketSquare", "GuildDesk" },
	},
	{
		id = "GuildToYard", label = "Guild -> Training Yard",
		targetLow = 5, targetHigh = 10,
		via = { "GuildDesk", "TrainingYard" },
	},
	{
		id = "CoreLoop", label = "Inn -> Guild -> vendor -> Inn",
		targetLow = 30, targetHigh = 45,
		via = { "InnRespawn", "GuildDesk", "MarketSquare", "InnRespawn" },
	},
	{
		id = "MarketToGate", label = "Market -> Landward Gate",
		targetLow = 25, targetHigh = 40,
		via = { "MarketSquare", "NoticePost", "LandwardGate" },
	},
	{
		id = "FullCrossing", label = "Ferry Dock -> Garrison bluff",
		targetLow = 60, targetHigh = 90,
		via = { "FerryArrival", "CustomsGate", "TideStairHead", "MarketSquare", "BluffRampHead", "Garrison" },
	},
	{
		id = "AccessibleArrival", label = "Ferry -> Customs -> ramp -> Market",
		targetLow = 40, targetHigh = 60,
		via = { "FerryArrival", "CustomsGate", "CargoRamp", "MarketSquare" },
	},
}

WestPortAnchors.SIGHTLINES = {
	{ from = "MarketSquare", mustSeeAnyOf = { "FerryArrival", "CustomsGate", "Garrison" }, minimum = 2 },
	{ from = "CustomsGate", mustNotSee = { "MarketSquare" },
		note = "The reveal is held until the last Tide Stair landing." },
	{ from = "TideStairHead", mustSeeAnyOf = { "MarketSquare" }, minimum = 1 },
	{ from = "MarketSquare", mustSeeAnyOf = { "LandwardGate" }, minimum = 1 },
	{ from = "LandwardGate", mustSeeAnyOf = { "Garrison" }, minimum = 1 },
}

local byId: { [string]: Anchor } = {}
for _, anchor in WestPortAnchors.ANCHORS do
	byId[anchor.id] = anchor
end

function WestPortAnchors.get(id: string): Anchor?
	return byId[id]
end

function WestPortAnchors.toWorld(anchor: Anchor): Vector3
	local origin = WestPortAnchors.ORIGIN
	return Vector3.new(origin.X + anchor.x, origin.Y + anchor.y, origin.Z + anchor.z)
end

function WestPortAnchors.ofKind(kind: AnchorKind): { Anchor }
	local out = {}
	for _, anchor in WestPortAnchors.ANCHORS do
		if anchor.kind == kind then
			table.insert(out, anchor)
		end
	end
	return out
end

function WestPortAnchors.routeAnchors(routeId: string): { Anchor }
	for _, route in WestPortAnchors.ROUTES do
		if route.id == routeId then
			local out = {}
			for _, anchorId in route.via do
				local anchor = byId[anchorId]
				if not anchor then
					error(`route "{routeId}" references unknown anchor "{anchorId}"`)
				end
				table.insert(out, anchor)
			end
			return out
		end
	end
	error(`unknown route "{routeId}"`)
end

function WestPortAnchors.routeLength(routeId: string): number
	local anchors = WestPortAnchors.routeAnchors(routeId)
	local total = 0
	for i = 2, #anchors do
		local a, b = anchors[i - 1], anchors[i]
		total += (Vector3.new(b.x, b.y, b.z) - Vector3.new(a.x, a.y, a.z)).Magnitude
	end
	return total
end

return WestPortAnchors
