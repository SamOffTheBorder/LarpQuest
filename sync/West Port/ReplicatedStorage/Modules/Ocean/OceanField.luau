--!strict
--[[
	OceanField

	The single shared wave function every water-following system reads from:
	the visual mesh (OceanMesh), boat buoyancy, and the swim-state trigger.

	Height(x, z, t, profile) and Normal(x, z, t, profile) are PURE — no side
	effects, no internal mutable state. Given the same (x, z, t, profile),
	every caller on every machine gets the same answer, so the wave field never
	needs to be replicated: client and server agree by construction, not by
	syncing state. `t` must come from a server-synced clock (see Clock.luau)
	so a client that joins mid-session still agrees with everyone else.

	This is a small Gerstner sum (4-8 components), not a full JONSWAP spectrum
	sampled at runtime — JONSWAP is used offline to choose each profile's
	component amplitudes/wavelengths/directions (see WaterProfiles.luau), so a
	runtime query stays O(component count) regardless of how "realistic" the
	authored sea state is. See the design rationale in:
		openspec/changes/ocean-water-system/design.md (Decision D1)
	and the vault note:
		World Systems/Water & Large Bodies of Water.md (§3C-1)

	Do NOT add caching, mutable state, or per-frame accumulation here. Any
	consumer (mesh bones, boat probes, swim trigger) must be able to call
	Height/Normal at an arbitrary (x, z, t) with no prior calls required.
]]

local OceanField = {}

export type WaveComponent = {
	wavelength: number, -- crest-to-crest distance, in studs
	amplitude: number, -- half of trough-to-crest height, in studs
	direction: Vector2, -- propagation direction; normalized on load
	steepness: number, -- 0-1, how peaked (Gerstner sharpening) the crest is
	phase: number?, -- starting phase in radians; changes the pattern, not speed
	speedScale: number?, -- 1 = physical deep-water speed; lower = slower art-directed motion
	amplitudePulse: number?, -- 0-0.5 slow deterministic amplitude variation
	amplitudePulsePeriod: number?, -- seconds for one amplitude-breathing cycle
	amplitudePulsePhase: number?, -- starting phase in radians for the pulse
}

export type WaterVisualProfile = {
	baseColor: Color3,
	surfaceColor: Color3,
	depthColor: Color3,
	highlightColor: Color3,
	detailColor: Color3,
	surfaceTransparency: number,
	surfaceReflectance: number,
	-- Angle-dependent reflection/transparency (OceanMeshBones drives these per
	-- frame from the camera angle). Optional: profiles without them fall back
	-- to sensible defaults at the call site.
	fresnelMinReflectance: number?,
	fresnelMaxReflectance: number?,
	fresnelGrazingTransparency: number?,
	-- Sub-vertex shading detail; see OceanMeshBones.rippleNormal.
	rippleNormalStrength: number?,
	-- Renderer-only short-wave attenuation. Gameplay Height/Normal calls keep
	-- the full analytic component set.
	visualShortWaveScale: number?,
	visualShortWaveFadeStart: number?,
	visualShortWaveFullStrength: number?,
	-- Crest and shoreline foam are bounded visual samples owned by OceanFoam;
	-- they do not change this analytic field contract.
	-- Fraction of the near patch's half-width over which wave amplitude tapers
	-- to zero at the border, so the mesh meets the flat distant-coverage tiles
	-- flush. Defaults to 0.18 (~49 studs on a 544-stud patch).
	edgeFadeFraction: number?,
	-- Subtle scrolling ripple texture on the distant-coverage mid ring (see
	-- OceanDistantVfx / WestPortHarborBootstrap's buildDistantVfx). Defaults:
	-- enabled, 140-stud tile, transparency 0.94, scroll (2.4, 1.1) studs/sec.
	scrollTextureEnabled: boolean?,
	scrollTileSize: number?,
	scrollTextureTransparency: number?,
	scrollSpeedU: number?,
	scrollSpeedV: number?,
	depthOffset: number,
	foamStrength: number,
	foamTileSize: number,
	detailTileSize: number,
	whitecapColor: Color3,
	whitecapShoulderColor: Color3?,
	whitecapStrength: number,
	whitecapThreshold: number,
	whitecapPeakStart: number?,
	whitecapPeakFull: number?,
	whitecapEdgeFadeFraction: number?,
	whitecapGrid: number,
	whitecapSpacing: number,
	whitecapLength: number,
	whitecapWidth: number,
	foamBlobCount: number,
	foamBlobSize: number,
	whitecapMaxBlobs: number,
	-- Crest spray VFX (OceanFoam). Optional: profiles without them fall back to
	-- defaults at the call site.
	sprayEmitterCount: number?,
	sprayThreshold: number?,
	sprayRate: number?,
	whitecapHeightOffset: number,
	shoreFoamEnabled: boolean,
	shoreFoamScanSpacing: number,
	shoreFoamRayLength: number,
	shoreFoamMaxSegments: number,
	shoreFoamLength: number,
	shoreFoamWidth: number,
	shoreFoamStrength: number,
	shoreFoamHeightOffset: number,
	visualLodNearDistance: number,
	visualLodFarDistance: number,
	distantSwellScale: number,
	shortWaveFade: number,
	visualFullRateDistance: number,
	visualFarUpdateDistance: number,
	visualMidUpdateEvery: number,
	visualFarUpdateEvery: number,
	visualBehindUpdateEvery: number,
}

export type WaterProfile = {
	name: string,
	waves: { WaveComponent },
	visual: WaterVisualProfile?,
}

local GRAVITY = 196.2 -- Roblox default workspace gravity (studs/s^2)

--- Precomputes derived per-component constants once, at profile-load time,
--- rather than every Height/Normal call. Pure data in, pure data out.
local function prepareComponent(raw: WaveComponent)
	local dir = raw.direction
	local mag = dir.Magnitude
	local unit = if mag > 0 then dir / mag else Vector2.new(1, 0)

	local wavelength = math.max(raw.wavelength, 0.01)
	local k = (2 * math.pi) / wavelength -- angular wavenumber
	local speedScale = math.max(raw.speedScale or 1, 0.01)
	local w = math.sqrt(GRAVITY * k) * speedScale -- art-directed deep-water frequency
	local q = math.clamp(raw.steepness, 0, 1) / (k * math.max(raw.amplitude, 0.0001) * 1)
	local amplitudePulse = math.clamp(raw.amplitudePulse or 0, 0, 0.5)
	local amplitudePulsePeriod = math.max(raw.amplitudePulsePeriod or 1, 0.01)

	return {
		dirX = unit.X,
		dirY = unit.Y, -- Vector2's Y maps onto world Z (see Height below)
		amplitude = raw.amplitude,
		wavelength = wavelength,
		phase = raw.phase or 0,
		k = k,
		w = w,
		q = q,
		amplitudePulse = amplitudePulse,
		amplitudePulseW = 2 * math.pi / amplitudePulsePeriod,
		amplitudePulsePhase = raw.amplitudePulsePhase or 0,
	}
end

--- Returns a component's deterministic, slowly varying authored amplitude.
--- Keeping this here means Height, Normal, foam, and the visual LOD all read
--- the exact same changing wave shape.
function OceanField.ComponentAmplitude(component: any, t: number): number
	if component.amplitudePulse <= 0 then
		return component.amplitude
	end
	local pulse = math.sin(component.amplitudePulseW * t + component.amplitudePulsePhase)
	return component.amplitude * (1 + component.amplitudePulse * pulse)
end

--- Prepares a raw WaterProfile (author-facing data) into the derived form
--- OceanField queries against. Call once when a profile is loaded/authored,
--- never per-frame.
function OceanField.PrepareProfile(profile: WaterProfile)
	local prepared = table.create(#profile.waves)
	for i, wave in profile.waves do
		prepared[i] = prepareComponent(wave)
	end
	return {
		name = profile.name,
		components = prepared,
		visual = profile.visual,
	}
end

export type PreparedProfile = typeof(OceanField.PrepareProfile({ name = "", waves = {}, visual = nil }))

--[[
	Height at a world (x, z) at time t, summing each Gerstner component's
	vertical displacement. `preparedProfile` must come from PrepareProfile —
	pass the profile once-prepared, not the raw authoring table, so this stays
	a cheap per-component multiply-add rather than re-deriving k/w/q per call.
]]
function OceanField.Height(x: number, z: number, t: number, preparedProfile: PreparedProfile): number
	local height = 0
	for _, c in preparedProfile.components do
		local theta = c.k * (c.dirX * x + c.dirY * z) - c.w * t + c.phase
		height += OceanField.ComponentAmplitude(c, t) * math.cos(theta)
	end
	return height
end

--[[
	Surface normal at a world (x, z) at time t. Derived from the same Gerstner
	sum's partial derivatives, so it is always consistent with Height for the
	same inputs — the mesh and any lighting/foam-crest test never disagree
	with the height used for buoyancy/swim checks.
]]
function OceanField.Normal(x: number, z: number, t: number, preparedProfile: PreparedProfile): Vector3
	local dHdx, dHdz = 0, 0
	for _, c in preparedProfile.components do
		local theta = c.k * (c.dirX * x + c.dirY * z) - c.w * t + c.phase
		local slope = OceanField.ComponentAmplitude(c, t) * c.k * math.sin(theta)
		dHdx += slope * c.dirX
		dHdz += slope * c.dirY
	end
	-- Surface normal from the height field's gradient: N = normalize(-dH/dx, 1, -dH/dz).
	return Vector3.new(-dHdx, 1, -dHdz).Unit
end

return OceanField
