local RS = game:GetService("ReplicatedStorage")

local CharacterHandlerEvent : RemoteEvent = RS.Events.CharacterHandler
local UserSettingsBindable : BindableEvent = RS.Events.UserSettingsBindable
local ShopHandler : RemoteFunction = RS.Events.ShopHandler

local Settings = {}

Settings.InputSettings = {
	Crouch = Enum.KeyCode.LeftControl,
	PickUp = Enum.KeyCode.V,
	Grip = Enum.KeyCode.B,
	Block = Enum.KeyCode.F,
	EmoteWheel = Enum.KeyCode.N,
	Mode = Enum.KeyCode.G,

	Techniques = {
		[1] = Enum.KeyCode.One,
		[2] = Enum.KeyCode.Two,
		[3] = Enum.KeyCode.Three,
	},

	VoiceSFX = 1,
	MovesetSFX = 1,
	MovementSFX = 1,
	AutoRun = true,
	CameraShake = true,
}

-- Only these keys round-trip through ShopHandler's "Get Settings"/"Save
-- Settings" (server persists them under profile.Data.PreferredSettings).
-- Keybinds/Techniques are session-local and never saved this way.
local PERSISTED_KEYS = {
	VoiceSFX = true,
	MovesetSFX = true,
	MovementSFX = true,
	AutoRun = true,
	CameraShake = true,
}

-- Blocking on purpose: this runs once at module load (ModuleScripts cache
-- after their first require), so every script requiring PlayerSettings for
-- the first time waits a single round trip and then always sees the real,
-- already-loaded values — no risk of UIHandler reading stale defaults because
-- the fetch was still in flight.
local ok, saved = pcall(function()
	return ShopHandler:InvokeServer("Get Settings")
end)
if ok and type(saved) == "table" then
	for key, value in pairs(saved) do
		if PERSISTED_KEYS[key] then
			Settings.InputSettings[key] = value
		end
	end
end

-- Central write path: updates the live value, tells other client scripts
-- (AnimateRBS, etc. via UserSettingsBindable), and persists it if it's a
-- saved preference. Use this instead of writing InputSettings directly.
function Settings.SetPreference(name, value)
	Settings.InputSettings[name] = value
	UserSettingsBindable:Fire(name, value)

	if PERSISTED_KEYS[name] then
		task.spawn(function()
			ShopHandler:InvokeServer("Save Settings", {[name] = value})
		end)
	end
end

Settings.TechniqueLookup = {}
for id, key in pairs(Settings.InputSettings.Techniques) do
	Settings.TechniqueLookup[key] = id
end

function Settings.RebindTechnique(techniqueId, newKeyCode)
	local oldKey = Settings.InputSettings.Techniques[techniqueId]
	Settings.TechniqueLookup[oldKey] = nil

	Settings.InputSettings.Techniques[techniqueId] = newKeyCode
	Settings.TechniqueLookup[newKeyCode] = techniqueId
end

-- Utility to refresh TechniqueLookup
local function RefreshTechniqueLookup()
	Settings.TechniqueLookup = {}
	for id, key in pairs(Settings.InputSettings.Techniques) do
		Settings.TechniqueLookup[key] = id
	end
end

CharacterHandlerEvent.OnClientEvent:Connect(function(data)
	if data == "New Character" then
		-- Remove techniques 4 & 5 if they exist
		Settings.InputSettings.Techniques[4] = nil
		Settings.InputSettings.Techniques[5] = nil
		RefreshTechniqueLookup()

	elseif data == "Activate Mode" then
		-- Add techniques 4 & 5
		Settings.InputSettings.Techniques[4] = Enum.KeyCode.Four
		Settings.InputSettings.Techniques[5] = Enum.KeyCode.Five
		RefreshTechniqueLookup()

	elseif data == "End Mode" then
		Settings.InputSettings.Techniques[4] = nil
		Settings.InputSettings.Techniques[5] = nil
		RefreshTechniqueLookup()
	end
end)

return Settings
