local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")

-- Single in-memory table, per server instance, never persisted or replicated
-- as raw values (design.md Decision 2). Clients only ever see the *effects*
-- (actual damage numbers, actual speed) — never these fields directly.
local ServerSettings = {}

ServerSettings.DamageMultiplier = 1
ServerSettings.SpeedMultiplier = 1
ServerSettings.GravityOverride = nil :: number?
ServerSettings.FriendlyFireDisabled = false
ServerSettings.NoKnockback = false
ServerSettings.InfiniteCooldowns = false
ServerSettings.MusicId = nil :: string?
ServerSettings.RoundTimerEnabled = false
ServerSettings.RoundBased = false
ServerSettings.AutoRestart = false
ServerSettings.VictoryCondition = nil :: {Type: string, Value: number?}?
ServerSettings.SelectedMap = nil :: string?
ServerSettings.Weather = nil :: string? -- "Rain" | "Snow" | "Fog" | nil

-- Map/CombatPads GiveMode + TakeMode. Default TRUE so public servers and any
-- private server that never touches the host panel behave exactly as they do
-- today — this is an opt-OUT for hosts running a no-mode match, not a feature
-- that has to be switched on to get normal behavior.
ServerSettings.CombatPadsEnabled = true

-- NOT written to Humanoid.WalkSpeed directly: StarterCharacterScripts/Animate
-- (client-side) recomputes and overwrites WalkSpeed every RenderStepped frame
-- from its own AnimSystem speed constants, which would stomp a direct server
-- write almost immediately. Instead this sets a replicated Humanoid attribute
-- that Animate's SetSpeed() multiplies its own result by every frame — see
-- the "SpeedMultiplier" attribute read at the end of that function.
--
-- InfiniteCooldowns rides along on the same attribute mechanism for a different
-- reason: cooldowns are enforced entirely CLIENT-side (Techniques.luau's
-- CoolDown flag, gated in GeneralTool.client.luau) — there is no server-side
-- cooldown check anywhere to bypass. So the flag has to reach the client to do
-- anything at all. This is the narrow, deliberate exception to the
-- "never replicated" rule at the top of this file: a single boolean the client
-- already had the authority to ignore, not a raw settings dump. It does not
-- weaken anything — a modified client could already spam abilities, since the
-- server never validates cooldowns in the first place.
local function applyAttributes(humanoid: Humanoid)
	humanoid:SetAttribute("SpeedMultiplier", ServerSettings.SpeedMultiplier)
	humanoid:SetAttribute("InfiniteCooldowns", ServerSettings.InfiniteCooldowns)
end

function ServerSettings.ApplyToAllPlayers()
	for _, player in ipairs(Players:GetPlayers()) do
		local character = player.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		if humanoid then
			applyAttributes(humanoid)
		end
	end
end

function ServerSettings.ApplyToPlayer(player: Player)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		applyAttributes(humanoid)
	end
end

function ServerSettings.ApplyGravity()
	Workspace.Gravity = ServerSettings.GravityOverride or 196.2 -- Roblox default
end

function ServerSettings.ApplyLighting(overrides: {[string]: any}?)
	if not overrides then return end
	for property, value in pairs(overrides) do
		local ok = pcall(function()
			(Lighting :: any)[property] = value
		end)
		if not ok then
			warn("ServerSettings.ApplyLighting: invalid Lighting property '" .. tostring(property) .. "'")
		end
	end
end

-- Weather (design.md Decision 9): Luau-authored ParticleEmitters, not Studio
-- assets. Rain/Snow clone a runtime-built Part into workspace.Weather (a
-- sibling to the combat-VFX workspace.FX, since weather persists until
-- toggled off rather than being Debris-cleaned like a one-shot spell effect).
-- Fog needs no Part — it's pure Lighting/Atmosphere property values, applied
-- the same way ApplyLighting works above, with the pre-fog values snapshotted
-- once so ClearWeather can restore them exactly.
local WEATHER_PARTICLE_TEMPLATES = {
	Rain = {
		Texture = "rbxasset://textures/particles/rain_main.dds",
		Color = ColorSequence.new(Color3.fromRGB(174, 191, 209)),
		Size = NumberSequence.new(0.15),
		Transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.4),
			NumberSequenceKeypoint.new(1, 0.7),
		}),
		Lifetime = NumberRange.new(1.2, 1.5),
		Rate = 400,
		Speed = NumberRange.new(60, 70),
		SpreadAngle = Vector2.new(1, 1),
		Acceleration = Vector3.new(0, -80, 0),
	},
	Snow = {
		Texture = "rbxasset://textures/particles/snow_main.dds",
		Color = ColorSequence.new(Color3.fromRGB(255, 255, 255)),
		Size = NumberSequence.new(0.25),
		Transparency = NumberSequence.new(0.15),
		Lifetime = NumberRange.new(4, 6),
		Rate = 150,
		Speed = NumberRange.new(4, 8),
		SpreadAngle = Vector2.new(25, 25),
		Acceleration = Vector3.new(0, -4, 0),
	},
}

-- Lighting.Atmosphere is a real, always-present child in this game (see the
-- existing Day/Night toggle in UIHandler.local.luau, which already tweens
-- Lighting.Atmosphere.Density directly) — included here since on maps that
-- lean on Atmosphere for depth haze, Fog properties alone barely read visually.
local FOG_LIGHTING_PRESET = {
	FogEnd = 250,
	FogStart = 0,
	FogColor = Color3.fromRGB(192, 192, 192),
}
local FOG_ATMOSPHERE_DENSITY = 0.6

local WEATHER_COVERAGE_SIZE = Vector3.new(500, 1, 500) -- blankets the play area, not a single-cast VFX scale
local WEATHER_HEIGHT_OFFSET = 120 -- studs above the coverage center; particles fall from here

-- No single known "map root" Part exists to anchor weather coverage on, so
-- this centers on the average X/Z position of players currently in the
-- server instead — works regardless of where the live map/arena actually
-- sits, and re-centers if the server's population moves around before the
-- next preset change (does not track continuously; re-evaluated only when
-- ApplyWeather runs). Falls back to world origin if no players are present.
local function currentCoverageCenter(): Vector3
	local sumX, sumZ, count = 0, 0, 0
	for _, otherPlayer in ipairs(Players:GetPlayers()) do
		local root = otherPlayer.Character and otherPlayer.Character:FindFirstChild("HumanoidRootPart")
		if root then
			sumX += root.Position.X
			sumZ += root.Position.Z
			count += 1
		end
	end
	if count == 0 then return Vector3.new(0, 0, 0) end
	return Vector3.new(sumX / count, 0, sumZ / count)
end

local weatherContainer = Instance.new("Folder")
weatherContainer.Name = "Weather"
weatherContainer.Parent = Workspace

local activeWeatherPart : Part? = nil
local preFogLighting : {[string]: any}? = nil

local function buildWeatherPart(presetName: string): Part
	local part = Instance.new("Part")
	part.Name = presetName
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.Transparency = 1
	part.Size = WEATHER_COVERAGE_SIZE
	local center = currentCoverageCenter()
	part.CFrame = CFrame.new(center.X, WEATHER_HEIGHT_OFFSET, center.Z)

	local emitter = Instance.new("ParticleEmitter")
	local template = WEATHER_PARTICLE_TEMPLATES[presetName]
	for property, value in pairs(template) do
		(emitter :: any)[property] = value
	end
	emitter.Parent = part

	return part
end

local preFogAtmosphereDensity : number? = nil

-- Clears whichever weather is currently active (Part-based or Fog) before a
-- new one is applied, or when the host turns weather off entirely.
local function clearActiveWeather()
	if activeWeatherPart then
		activeWeatherPart:Destroy()
		activeWeatherPart = nil
	end
	if preFogLighting then
		ServerSettings.ApplyLighting(preFogLighting)
		preFogLighting = nil
	end
	if preFogAtmosphereDensity then
		local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
		if atmosphere then
			atmosphere.Density = preFogAtmosphereDensity
		end
		preFogAtmosphereDensity = nil
	end
end

-- preset: "Rain" | "Snow" | "Fog" | nil (nil clears weather entirely)
function ServerSettings.ApplyWeather(preset: string?)
	clearActiveWeather()
	ServerSettings.Weather = preset

	if preset == "Rain" or preset == "Snow" then
		local part = buildWeatherPart(preset)
		part.Parent = weatherContainer
		activeWeatherPart = part
	elseif preset == "Fog" then
		preFogLighting = {
			FogEnd = Lighting.FogEnd,
			FogStart = Lighting.FogStart,
			FogColor = Lighting.FogColor,
		}
		ServerSettings.ApplyLighting(FOG_LIGHTING_PRESET)

		local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
		if atmosphere then
			preFogAtmosphereDensity = atmosphere.Density
			atmosphere.Density = FOG_ATMOSPHERE_DENSITY
		end
	elseif preset ~= nil then
		warn("ServerSettings.ApplyWeather: unknown preset '" .. tostring(preset) .. "'")
	end
end

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function()
		ServerSettings.ApplyToPlayer(player)
	end)
end)

return ServerSettings
