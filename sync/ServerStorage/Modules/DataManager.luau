local Players = game:GetService("Players")
local SS = game:GetService("ServerStorage")
local SSS = game:GetService("ServerScriptService")
local RS = game:GetService("ReplicatedStorage")

local InventoryModule = require(SSS.PlayerData.InventoryManager)
local ToolManager = require(SSS.PlayerData.ToolManager)
local CharacterManager = require(SSS.PlayerData.CharacterManager)
local GripCarryRagdollManager = require(SS.Modules.GripCarryRagdollManager)

local ProfileService = require(game.ServerStorage.Modules.ProfileService)

local PlayerDataInfo = SS:WaitForChild("PlayerData"):WaitForChild("PlayerInfo")

local ProfileTemplate = {
	Kills = 0,
	Dabloons = 25,
	Emotes = {},
	EmoteLoadout = {"", "", "", "", ""}, -- wheel slots 1-5; Reconcile() adds this to existing profiles
	-- "RedMonster" isn't a real character — CharacterManager only defines
	-- MadDog/SuperdWarrior/Quagmire/FallenNobel/PaulDualWield/LoneArcher (and
	-- their *Mode variants), so any profile that reconciled to this default
	-- crashed the moment PlayerJoin's FinishedLoadingEvent handler called
	-- CharacterManager[data](player) with data == "RedMonster" ("attempt to
	-- call a nil value"). MadDog matches the fallback PlayerJoin/init.legacy.
	-- luau's own handler already uses when SelectedCharacter is empty/nil.
	SelectedCharacter = "MadDog",
	DeveloperProducts = {},
	PreferredSettings = {},
	-- Private-server PS+ setting presets, keyed by preset name (design.md
	-- Decision 3) — the one place ServerSettings intentionally persists.
	ServerPresets = {},
}

local ProfileStore = ProfileService.GetProfileStore(
	"PlayerBGData",
	ProfileTemplate
)

local Profiles = {}

local DataManager = {}

local function updatePlayerDataFolder(player, data)
	local playerInfo = player:FindFirstChild("PlayerData")
		and player.PlayerData:FindFirstChild("PlayerInfo")
	if not playerInfo then return end
	for _, valueObject in ipairs(playerInfo:GetChildren()) do
		if valueObject:IsA("ValueBase") and data[valueObject.Name] ~= nil then
			valueObject.Value = data[valueObject.Name]
		end
	end
end

function DataManager:LoadPlayerData(player)
	local profile = ProfileStore:LoadProfileAsync(
		"Player_" .. player.UserId,
		"ForceLoad"
	)
	if profile then
		profile:Reconcile()
		profile:ListenToRelease(function()
			Profiles[player] = nil
			player:Kick("Your data was released. Please rejoin.")
		end)
		if player:IsDescendantOf(game:GetService("Players")) then
			Profiles[player] = profile
			updatePlayerDataFolder(player, profile.Data)
		else
			profile:Release()
		end
	else
		warn("Failed to load profile for", player.Name)
		player:Kick("Failed to load your data. Please rejoin.")
	end
end

function DataManager:UnloadPlayerData(player)
	local profile = Profiles[player]
	if profile then
		print("Releasing ", player, " Profile: ", profile)
		profile:Release()
		Profiles[player] = nil
	end
end

function DataManager:GetProfile(player)
	local profile = Profiles[player]
	if profile then
		print("Retrieved Profile Data for: ", player)
		return profile.Data
	end
	return nil
end

function DataManager:SaveProfile(player)
	local profile = Profiles[player]
	if not profile then return end
	local playerInfo = player:FindFirstChild("PlayerData")
		and player.PlayerData:FindFirstChild("PlayerInfo")
	if playerInfo then
		for _, valueObject in ipairs(playerInfo:GetChildren()) do
			if valueObject:IsA("ValueBase") and profile.Data[valueObject.Name] ~= nil then
				profile.Data[valueObject.Name] = valueObject.Value
			end
		end
	end
	profile:Save()
end

function DataManager:WipeProfile(player)
	local success = ProfileStore:WipeProfileAsync("Player_" .. player.UserId)
	if success then
		print("Wiped profile for", player.Name)
	else
		warn("Failed to wipe profile for", player.Name)
	end
end

return DataManager
