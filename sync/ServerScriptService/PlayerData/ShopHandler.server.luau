local RS = game:GetService("ReplicatedStorage")
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local SSS = game:GetService("ServerScriptService")
local SS = game:GetService("ServerStorage")
local MarketplaceService = game:GetService("MarketplaceService")

local hbTypes = require(SSS.Combat.hbTypes)
local DataManager = require(SS.Modules.DataManager)
local HostPermissions = require(SSS.Server.HostPermissions)
local ServerSettings = require(SSS.Server.ServerSettings)
local TeamManager = require(SSS.Server.TeamManager)
local RoundManager = require(SSS.Server.RoundManager)
local GripCarryRagdollManager = require(SS.Modules.GripCarryRagdollManager)

local Events = RS:WaitForChild("Events")
local ShopHandler : RemoteFunction = Events:WaitForChild("ShopHandler")
local ReplicatorClient : RemoteEvent = Events:WaitForChild("ReplicatorClient")
local CharacterHandlerEvent : RemoteEvent = Events:WaitForChild("CharacterHandler")
local GlobalAnnouncement : RemoteEvent = Events:WaitForChild("GlobalAnnouncement")

-- Created here instead of requiring manual Studio setup — UIHandler.lua just
-- WaitForChild()s the same name once this script has run.
local RobuxPurchaseClient : RemoteEvent = Events:FindFirstChild("RobuxPurchaseClient")

--if not RobuxPurchaseClient then
--	RobuxPurchaseClient = Instance.new("RemoteEvent")
--	RobuxPurchaseClient.Name = "RobuxPurchaseClient"
--	RobuxPurchaseClient.Parent = Events
--end

local AnimationFolder = RS:WaitForChild("Animations")
local EmoteFolder : Folder = AnimationFolder:WaitForChild("Emotes")

local Stalls = workspace:WaitForChild("Stalls")
local EmoteShop = Stalls:WaitForChild("EmoteShop")
local ShopKeep = EmoteShop:WaitForChild("Shop Keep")
local TreasureChest = EmoteShop:WaitForChild("Treasure Chest")

local EmoteShopPlayerPosition : Part = EmoteShop.PlayerPosition

local CHEST_SPOT = CFrame.new(32.141, 16.335, -71.691) * CFrame.Angles(0, math.rad(-90), 0)
local DOLL_SPOT  = CFrame.new(34.891, 17.097, -69.941) * CFrame.Angles(0, math.rad(180), 0)

local StoneDummy = RS:WaitForChild("Assets"):WaitForChild("General"):WaitForChild("StoneDummy")

local Animations = {
	EmoteBuy = "rbxassetid://122225748238420",
	TreasureChest = "rbxassetid://127572936135208",
}

local SFX = {
	CoinPouch = "rbxassetid://79332776069837",
	ChestPickUp = "rbxassetid://115474683167758",
	ChestSetDown = "rbxassetid://130088470633537",
	ChestLatch = "rbxassetid://117047681844521",
	ChestLid = "rbxassetid://87833862533257",
	ChestRummage = "rbxassetid://85992044550556",
	ChestPlaceDownDoll = "rbxassetid://112749877463854"
}

local SoundTemplate = Instance.new("Sound")
SoundTemplate.Volume = .5
SoundTemplate.RollOffMode = Enum.RollOffMode.InverseTapered
SoundTemplate.RollOffMaxDistance = 100

-- Only these keys persist via "Get Settings"/"Save Settings"; each maps to the
-- type it must be, so a malformed/malicious client payload can't corrupt the
-- profile or crash a listener expecting a specific type
local SETTINGS_TYPES = {
	VoiceSFX = "number",
	MovesetSFX = "number",
	MovementSFX = "number",
	AutoRun = "boolean",
	CameraShake = "boolean",
}

local EMOTE_COST = 20
-- Developer Product from the Creator Dashboard's Monetization tab: "buy a
-- random unowned emote with Robux". Replace with the real product ID.
local ROBUX_EMOTE_PRODUCT_ID = 3610279343
local DUMMY_LIFETIME = 8 -- how long the doll keeps emoting after the reveal
local WHEEL_SLOTS = 5
local ANIMATE_SCRIPT_NAME = "Animate" -- ADJUST if your AnimateRBS script is named differently in the character

-- GamePass from the Creator Dashboard's Monetization tab: PS+ (private server
-- host tools upgrade), priced at 400 Robux (design.md Decision 4). Not yet
-- created — replace with the real GamePass ID once it exists.
local PS_PLUS_GAMEPASS_ID = 0

-- How long "Host: Ragdoll All" keeps everyone floored before auto-releasing.
-- There's no un-ragdoll-all control, so this is what stops one click from
-- disabling the whole server permanently.
local RAGDOLL_ALL_DURATION = 5

local animationInstance = Instance.new("Animation")

local sequenceRunning = false -- shared stall props: one performance at a time

-- Cached per server instance: the owner's PS+ ownership never changes mid-session,
-- so this avoids a UserOwnsGamePassAsync call (a real HTTP request) per toggle.
local psPlusCache = nil :: boolean?

local function isPSPlusServer(): boolean
	if psPlusCache ~= nil then return psPlusCache end
	if game.PrivateServerId == "" or game.PrivateServerOwnerId == 0 then
		psPlusCache = false
		return false
	end
	local ok, owns = pcall(function()
		return MarketplaceService:UserOwnsGamePassAsync(game.PrivateServerOwnerId, PS_PLUS_GAMEPASS_ID)
	end)
	psPlusCache = ok and owns or false
	return psPlusCache
end

local serverMusic : Sound? = nil

local function applyServerMusic(soundId: string?)
	if serverMusic then
		serverMusic:Destroy()
		serverMusic = nil
	end
	if not soundId or soundId == "" then return end

	local sound = Instance.new("Sound")
	sound.Name = "PrivateServerMusic"
	sound.SoundId = soundId
	sound.Looped = true
	sound.Volume = 0.15
	sound.Parent = game:GetService("SoundService")
	sound:Play()
	serverMusic = sound
end

local function getAnimator(model)
	local host = model:FindFirstChildOfClass("Humanoid") or model:FindFirstChildOfClass("AnimationController")
	if not host then return nil end
	local animator = host:FindFirstChildOfClass("Animator")
	if not animator then
		animator = Instance.new("Animator")
		animator.Parent = host
	end
	return animator
end

--========== vv Emote inventory / persistence vv ==========--

local function isOwned(profileData, emoteName)
	for _, name in ipairs(profileData.Emotes) do
		if name == emoteName then return true end
	end
	return false
end

-- Rolls only emotes the player doesn't own yet; nil + "AllOwned" when the catalog is complete
local function pickRandomEmote(player)
	local profileData = DataManager:GetProfile(player)
	if not profileData then return nil end

	local unowned = {}
	for _, emote in ipairs(EmoteFolder:GetChildren()) do
		if not isOwned(profileData, emote.Name) then
			table.insert(unowned, emote)
		end
	end

	if #unowned == 0 then return nil, "AllOwned" end
	return unowned[math.random(1, #unowned)]
end

-- Setting the Animate script's StringValue replicates to the client, whose
-- existing .Changed listener loads the emote into the wheel slot
local function applyLoadoutSlot(character, slot, emoteName)
	if not character then return end
	local animate = character:FindFirstChild(ANIMATE_SCRIPT_NAME)
	local slotValue = animate and animate:FindFirstChild(tostring(slot))
	if slotValue then
		slotValue.Value = emoteName
	end
end

local function applyFullLoadout(player, character)
	-- Profile may still be loading on first spawn
	local profileData
	for _ = 1, 50 do
		profileData = DataManager:GetProfile(player)
		if profileData then break end
		task.wait(0.2)
	end
	if not profileData or not profileData.EmoteLoadout then return end

	local animate = character:WaitForChild(ANIMATE_SCRIPT_NAME, 10)
	if not animate then return end

	for slot = 1, WHEEL_SLOTS do
		local emoteName = profileData.EmoteLoadout[slot]
		if emoteName and emoteName ~= "" then
			local slotValue = animate:FindFirstChild(tostring(slot))
			if slotValue then
				slotValue.Value = emoteName
			end
		end
	end
end

local function hookPlayer(player)
	player.CharacterAdded:Connect(function(character)
		applyFullLoadout(player, character)
	end)
	if player.Character then
		task.spawn(applyFullLoadout, player, player.Character)
	end
end

Players.PlayerAdded:Connect(hookPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	hookPlayer(player)
end

--========== ^^ Emote inventory / persistence ^^ ==========--
local function setModelAnchored(model, anchored)
	for _, p in ipairs(model:GetDescendants()) do
		if p:IsA("BasePart") then
			p.Anchored = anchored
		end
	end
end

local function playPurchaseSequence(player, chosenEmote)
	sequenceRunning = true

	local AliveData = player.Character and player.Character:FindFirstChild("AliveData")
	if AliveData then
		AliveData.Cutscene.Value = true
		AliveData.IFrame.Value = true -- the buy is the commit point: safe from here on
	end

	player.Character.HumanoidRootPart.CFrame = EmoteShopPlayerPosition.CFrame * CFrame.new(0, 2.5, 0)

	-- Clone FIRST (so the clone copies visible transparency), THEN hide the real chest
	local ChestClone = TreasureChest:Clone()
	ChestClone.Name = "FakeChest"
	ChestClone:PivotTo(TreasureChest:GetPivot())
	ChestClone.Parent = workspace.FX

	local hiddenParts = {}
	for _, v in ipairs(TreasureChest:GetDescendants()) do
		if v:IsA("BasePart") then
			hiddenParts[v] = v.Transparency
			v.Transparency = 1
		end
	end

	-- Weld to the hand so props follow the grabbing motion (HRP would keep them static)
	local carryPart = ShopKeep:FindFirstChild("LeftHand") or ShopKeep:FindFirstChild("HumanoidRootPart")

	local ShopKeepAnimeClone1 = animationInstance:Clone()
	ShopKeepAnimeClone1.AnimationId = Animations.EmoteBuy
	local TreasureChestAnimeClone2 = animationInstance:Clone()
	TreasureChestAnimeClone2.AnimationId = Animations.TreasureChest

	local ShopKeepTrack : AnimationTrack = getAnimator(ShopKeep):LoadAnimation(ShopKeepAnimeClone1)
	local chestAnimator = getAnimator(ChestClone)
	local TreasureChestTrack : AnimationTrack = chestAnimator and chestAnimator:LoadAnimation(TreasureChestAnimeClone2)

	local TreasureChestWeld = nil
	local StoneDummyWeld = nil
	local StoneDummyClone = nil

	local SFX0 = SoundTemplate:Clone()
	SFX0.SoundId = SFX.CoinPouch
	SFX0.Parent = ChestClone
	SFX0.Volume = 2
	SFX0:Play()

	local SFX1 = SoundTemplate:Clone()
	SFX1.SoundId = SFX.ChestPickUp
	SFX1.Parent = ChestClone

	local SFX2 = SoundTemplate:Clone()
	SFX2.SoundId = SFX.ChestSetDown
	SFX2.Parent = ChestClone

	local SFX3 = SoundTemplate:Clone()
	SFX3.SoundId = SFX.ChestLatch
	SFX3.Parent = ChestClone

	local SFX4 = SoundTemplate:Clone()
	SFX4.SoundId = SFX.ChestLid
	SFX4.Parent = ChestClone

	local SFX5 = SoundTemplate:Clone()
	SFX5.SoundId = SFX.ChestRummage
	SFX5.Parent = ChestClone

	local SFX6 = SoundTemplate:Clone()
	SFX6.SoundId = SFX.ChestPlaceDownDoll
	SFX6.Parent = StoneDummy
	SFX6.Volume = 1.25

	ShopKeepTrack:GetMarkerReachedSignal("Grab"):Connect(function(val)
		if val == "Start" then --Attach Fake Chest to Shop Keep
			SFX1:Play()
			setModelAnchored(ChestClone, false) -- ALL parts, or the weld drags only the root
			TreasureChestWeld = Instance.new("Weld")
			TreasureChestWeld.Part0 = carryPart
			TreasureChestWeld.Part1 = ChestClone.RootPart
			-- Capture the CURRENT offset, exactly like a WeldConstraint does on creation:
			TreasureChestWeld.C0 = carryPart.CFrame:ToObjectSpace(ChestClone.RootPart.CFrame)
			TreasureChestWeld.Parent = ChestClone.RootPart

			task.wait(.6)

			hbTypes.replicateToSingleClient(player.Character, {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Sigh"})

			--[[
			TreasureChestWeld = Instance.new("WeldConstraint")
			TreasureChestWeld.Part0 = ShopKeep.RightHand
			TreasureChestWeld.Part1 = ChestClone.RootPart
			--TreasureChestWeld.C0 = CFrame.new(0, 0, 0) * CFrame.Angles(0, 0, math.rad(0)) -- tune how the chest sits in the grip
			TreasureChestWeld.Parent = ChestClone.RootPart
			]]
		elseif val == "End" then --Detach chest and set it down at its display spot
			if TreasureChestWeld then TreasureChestWeld:Destroy() end
			ChestClone.RootPart.Anchored = true -- anchor first so the tween drives it kinematically
			SFX2:Play()

			local TS = game:GetService("TweenService")
			local setDown = TS:Create(ChestClone.RootPart, TweenInfo.new(0.1, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
				CFrame = CHEST_SPOT
			})
			setDown:Play()

			task.wait(.5)
			SFX3:Play()
			task.wait(.25)
			SFX4:Play()
			task.wait(.25)
			SFX5:Play()
		end
	end)

	ShopKeepTrack:GetMarkerReachedSignal("DummyHand"):Connect(function(val)
		if val == "Start" then --Attach Stone Dummy to Shop Keep
			StoneDummyClone = StoneDummy:Clone()
			StoneDummyClone:PivotTo(carryPart.CFrame)
			StoneDummyClone.Parent = workspace.FX

			setModelAnchored(StoneDummyClone, false)
			local dummyRoot = StoneDummyClone:FindFirstChild("HumanoidRootPart")
			StoneDummyWeld = Instance.new("Weld")
			StoneDummyWeld.Part0 = carryPart
			StoneDummyWeld.Part1 = dummyRoot
			StoneDummyWeld.C0 = CFrame.Angles(0, 0, math.rad(90)) -- How the dummy sits in the grip
			StoneDummyWeld.Parent = dummyRoot
		elseif val == "End" then --Set the dummy at its spot; it performs the bought emote
			if StoneDummyWeld then StoneDummyWeld:Destroy() end
			if StoneDummyClone then
				StoneDummyClone:PivotTo(DOLL_SPOT)
			end
			local dummyRoot = StoneDummyClone and StoneDummyClone:FindFirstChild("HumanoidRootPart")
			if dummyRoot then dummyRoot.Anchored = true end

			hbTypes.replicateToSingleClient(player.Character, {ModuleName = "SoundDispatcher", FunctionName = "QueueAudioBark", category = "Emote_Revealed"})

			local dummyAnimator = StoneDummyClone and getAnimator(StoneDummyClone)
			if dummyAnimator then
				local track = dummyAnimator:LoadAnimation(chosenEmote)
				track.Looped = true
				track:Play()
			end
			if StoneDummyClone then Debris:AddItem(StoneDummyClone, DUMMY_LIFETIME) end

			task.wait(.1)
			SFX6:Play()
		end
	end)

	if TreasureChestTrack then TreasureChestTrack:Play() end

	--task.wait(1)

	ShopKeepTrack:Play()

	-- status must go through the 4th arg — replicateToSingleClient overwrites props.status with it
	hbTypes.replicateToSingleClient(player.Character, {ModuleName = "Misc", FunctionName = "BuyingEmote"}, true)

	--if TreasureChestTrack then TreasureChestTrack:Play() end

	-- Wait for the performance to finish, with a timeout so a broken animation can't brick the shop
	local finished = false
	ShopKeepTrack.Ended:Once(function() finished = true end)
	local waited = 0
	while not finished and waited < 20 do
		waited += task.wait(0.1)
	end

	ChestClone:Destroy()
	for part, originalTransparency in pairs(hiddenParts) do
		if part.Parent then part.Transparency = originalTransparency end
	end

	--task.wait(4)

	if AliveData and AliveData.Parent then
		AliveData.Cutscene.Value = false
		AliveData.IFrame.Value = false
	end

	-- Tell the buyer's client the show is over so UIHandler can run leftShop()
	CharacterHandlerEvent:FireClient(player, "ShopKeep Finished")

	sequenceRunning = false
end

-- Robux purchase: the same random-unowned-emote roll as the Dabloon Buy
-- button, just paid for with real money instead of in-game currency.
local function grantRobuxEmote(player)
	local profileData = DataManager:GetProfile(player)
	if not profileData then return end

	local chosenEmote = pickRandomEmote(player)
	if chosenEmote then
		table.insert(profileData.Emotes, chosenEmote.Name)
		if not sequenceRunning then
			task.spawn(playPurchaseSequence, player, chosenEmote)
		end
		RobuxPurchaseClient:FireClient(player, {Success = true, EmoteName = chosenEmote.Name})
	else
		-- Already own every emote — the Robux was still spent, so hand back
		-- Dabloons instead of granting nothing.
		local playerInfo = player:FindFirstChild("PlayerData") and player.PlayerData:FindFirstChild("PlayerInfo")
		local dabloons = playerInfo and playerInfo:FindFirstChild("Dabloons")
		if dabloons then
			dabloons.Value += 100
		end
		RobuxPurchaseClient:FireClient(player, {Success = true, AllOwned = true})
	end
end

MarketplaceService.ProcessReceipt = function(receiptInfo)
	if receiptInfo.ProductId ~= ROBUX_EMOTE_PRODUCT_ID then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end

	local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
	if not player then return Enum.ProductPurchaseDecision.NotProcessedYet end

	local profileData = DataManager:GetProfile(player)
	if not profileData then return Enum.ProductPurchaseDecision.NotProcessedYet end

	-- Roblox can call ProcessReceipt again for the same purchase (retries,
	-- server restarts) until it gets PurchaseGranted back — track granted
	-- PurchaseIds so a retry can't hand out a second emote for one payment.
	if profileData.DeveloperProducts[receiptInfo.PurchaseId] then
		return Enum.ProductPurchaseDecision.PurchaseGranted
	end

	grantRobuxEmote(player)
	profileData.DeveloperProducts[receiptInfo.PurchaseId] = true

	return Enum.ProductPurchaseDecision.PurchaseGranted
end

ShopHandler.OnServerInvoke = function(player, msg, data)
	if msg == "Buying Emote" then
		local playerInfo = player:FindFirstChild("PlayerData") and player.PlayerData:FindFirstChild("PlayerInfo")
		local dabloons = playerInfo and playerInfo:FindFirstChild("Dabloons")
		if not dabloons or not player.Character then return {Success = false} end
		if sequenceRunning then return {Success = false} end -- stall props are mid-performance

		if dabloons.Value < EMOTE_COST then
			return {Success = false, Reason = "TooBroke"}
		end

		-- Roll BEFORE charging: owning everything never costs a dabloon
		local chosenEmote, reason = pickRandomEmote(player)
		if not chosenEmote then
			return {Success = false, Reason = reason or "NoEmotes"}
		end

		dabloons.Value -= EMOTE_COST

		local profileData = DataManager:GetProfile(player)
		if profileData then
			table.insert(profileData.Emotes, chosenEmote.Name) -- ProfileService auto-saves
		end

		task.spawn(playPurchaseSequence, player, chosenEmote)

		return {Success = true, EmoteName = chosenEmote.Name}

	elseif msg == "Has Unowned Emotes" then
		-- Lets the client gate the Robux prompt so it never even opens once
		-- every emote is owned, instead of relying on the post-purchase
		-- "AllOwned" Dabloon refund in ProcessReceipt.
		local profileData = DataManager:GetProfile(player)
		if not profileData then return false end
		for _, emote in ipairs(EmoteFolder:GetChildren()) do
			if not isOwned(profileData, emote.Name) then
				return true
			end
		end
		return false

	elseif msg == "Get Emotes" then
		local profileData = DataManager:GetProfile(player)
		if not profileData then return nil end
		return {Emotes = profileData.Emotes, Loadout = profileData.EmoteLoadout}

	elseif msg == "Equip Emote" then
		local profileData = DataManager:GetProfile(player)
		if not profileData or type(data) ~= "table" then return {Success = false} end

		local slot = tonumber(data.Slot)
		local emoteName = data.Emote
		if not slot or slot % 1 ~= 0 or slot < 1 or slot > WHEEL_SLOTS then return {Success = false} end
		if type(emoteName) ~= "string" then return {Success = false} end

		-- "" clears the slot; anything else must be owned AND still exist in the catalog
		if emoteName ~= "" then
			if not isOwned(profileData, emoteName) or not EmoteFolder:FindFirstChild(emoteName) then
				return {Success = false}
			end
		end

		profileData.EmoteLoadout[slot] = emoteName
		applyLoadoutSlot(player.Character, slot, emoteName)

		return {Success = true, Loadout = profileData.EmoteLoadout}

	elseif msg == "Get Settings" then
		local profileData = DataManager:GetProfile(player)
		if not profileData then return nil end
		return profileData.PreferredSettings

	elseif msg == "Save Settings" then
		local profileData = DataManager:GetProfile(player)
		if not profileData or type(data) ~= "table" then return {Success = false} end

		for key, value in pairs(data) do
			local expectedType = SETTINGS_TYPES[key]
			if expectedType and type(value) == expectedType then
				if expectedType == "number" then
					value = math.clamp(value, 0, 1)
				end
				profileData.PreferredSettings[key] = value -- ProfileService auto-saves
			end
		end

		return {Success = true}

	--========== vv Private Server Host Settings vv ==========--
	-- Every branch below is gated on HostPermissions.HasAccess: the real
	-- Private Server owner (game.PrivateServerOwnerId), or a player the owner
	-- has promoted this session. These are session-only server settings
	-- (ServerSettings), never per-player persisted data.

	elseif msg == "Am I Host" then
		-- IsPSPlus is included here (not a separate call) so the host panel UI
		-- gets host + PS+ status in one round-trip on open.
		return {IsHost = HostPermissions.HasAccess(player), IsOwner = HostPermissions.IsOwner(player), IsPSPlus = isPSPlusServer()}

	elseif msg == "Get Server Settings" then
		-- Lets the host panel sync its row visuals to the ACTUAL live values on
		-- open, instead of always showing hardcoded defaults regardless of a
		-- previously-loaded preset or a co-host's prior changes.
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		return {
			Success = true,
			DamageMultiplier = ServerSettings.DamageMultiplier,
			SpeedMultiplier = ServerSettings.SpeedMultiplier,
			GravityOverride = ServerSettings.GravityOverride,
			FriendlyFireDisabled = ServerSettings.FriendlyFireDisabled,
			NoKnockback = ServerSettings.NoKnockback,
			InfiniteCooldowns = ServerSettings.InfiniteCooldowns,
			RoundTimerEnabled = ServerSettings.RoundTimerEnabled,
			RoundBased = ServerSettings.RoundBased,
			AutoRestart = ServerSettings.AutoRestart,
			Weather = ServerSettings.Weather,
			CombatPadsEnabled = ServerSettings.CombatPadsEnabled,
			VictoryCondition = ServerSettings.VictoryCondition,
			Teams = TeamManager.ListTeams(),
		}

	elseif msg == "Host: Promote" then
		if not HostPermissions.IsOwner(player) or typeof(data) ~= "Instance" or not data:IsA("Player") then
			return {Success = false}
		end
		return {Success = HostPermissions.Promote(player, data)}

	elseif msg == "Host: Demote" then
		if not HostPermissions.IsOwner(player) or typeof(data) ~= "Instance" or not data:IsA("Player") then
			return {Success = false}
		end
		return {Success = HostPermissions.Demote(player, data)}

	elseif msg == "Host: Set Friendly Fire" then
		-- PS+ only (design.md Decision 4) — same gate shape as every other
		-- PS+ branch below: HasAccess AND the owner owns the PS+ GamePass.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		ServerSettings.FriendlyFireDisabled = data
		return {Success = true}

	elseif msg == "Host: Set Damage Multiplier" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "number" then return {Success = false} end
		ServerSettings.DamageMultiplier = math.clamp(data, 0.25, 10)
		return {Success = true, Value = ServerSettings.DamageMultiplier}

	elseif msg == "Host: Set Speed Multiplier" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "number" then return {Success = false} end
		ServerSettings.SpeedMultiplier = math.clamp(data, 0.5, 3)
		ServerSettings.ApplyToAllPlayers()
		return {Success = true, Value = ServerSettings.SpeedMultiplier}

	elseif msg == "Host: Set Gravity" then
		-- PS+ only (design.md Decision 4).
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		if data == nil then
			ServerSettings.GravityOverride = nil
		elseif type(data) == "number" then
			ServerSettings.GravityOverride = math.clamp(data, 10, 300)
		else
			return {Success = false}
		end
		ServerSettings.ApplyGravity()
		return {Success = true, Value = ServerSettings.GravityOverride}

	elseif msg == "Host: Ragdoll All" then
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		-- Auto-release after RAGDOLL_ALL_DURATION rather than leaving everyone
		-- floored indefinitely — there's no "un-ragdoll all" control, so without
		-- this a host could permanently disable the whole server with one click.
		-- Each character is released on its own timer so a player who ragdolls,
		-- dies, and respawns mid-window isn't un-ragdolled as a fresh character:
		-- setUpRagdollFalse already no-ops on a dead humanoid or missing motor
		-- data, and the identity check below covers the respawn case.
		for _, otherPlayer in ipairs(Players:GetPlayers()) do
			local character = otherPlayer.Character
			if character then
				GripCarryRagdollManager.setUpRagdollTrue(character)
				task.delay(RAGDOLL_ALL_DURATION, function()
					-- Only release the character we actually ragdolled; if they've
					-- respawned since, otherPlayer.Character is a different model
					-- and the new one was never ragdolled by us.
					if otherPlayer.Character == character then
						GripCarryRagdollManager.setUpRagdollFalse(character)
					end
				end)
			end
		end
		return {Success = true}

	elseif msg == "Host: Kill" then
		-- data == nil kills everyone; data == a Player kills just that target.
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		if data ~= nil and (typeof(data) ~= "Instance" or not data:IsA("Player")) then return {Success = false} end
		local targets = data and {data} or Players:GetPlayers()
		for _, otherPlayer in ipairs(targets) do
			local humanoid = otherPlayer.Character and otherPlayer.Character:FindFirstChildOfClass("Humanoid")
			if humanoid then
				humanoid.Health = 0
			end
		end
		return {Success = true}

	elseif msg == "Host: Heal" then
		-- data == nil heals everyone; data == a Player heals just that target.
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		if data ~= nil and (typeof(data) ~= "Instance" or not data:IsA("Player")) then return {Success = false} end
		local targets = data and {data} or Players:GetPlayers()
		for _, otherPlayer in ipairs(targets) do
			local humanoid = otherPlayer.Character and otherPlayer.Character:FindFirstChildOfClass("Humanoid")
			if humanoid then
				humanoid.Health = humanoid.MaxHealth
			end
		end
		return {Success = true}

	elseif msg == "Host: Teleport" then
		-- data = {Mode = "ToHost" | "ToPlayer" | "ToPoint", Player = <Player>?, Point = <CFrame>?}
		if not HostPermissions.HasAccess(player) or type(data) ~= "table" then return {Success = false} end
		local hostRoot = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
		if not hostRoot then return {Success = false} end

		if data.Mode == "ToHost" then
			local targetPlayer = data.Player
			if typeof(targetPlayer) ~= "Instance" or not targetPlayer:IsA("Player") then return {Success = false} end
			local targetRoot = targetPlayer.Character and targetPlayer.Character:FindFirstChild("HumanoidRootPart")
			if not targetRoot then return {Success = false} end
			targetRoot.CFrame = hostRoot.CFrame

		elseif data.Mode == "ToPlayer" then
			local targetPlayer = data.Player
			if typeof(targetPlayer) ~= "Instance" or not targetPlayer:IsA("Player") then return {Success = false} end
			local targetRoot = targetPlayer.Character and targetPlayer.Character:FindFirstChild("HumanoidRootPart")
			if not targetRoot then return {Success = false} end
			hostRoot.CFrame = targetRoot.CFrame

		elseif data.Mode == "ToPoint" then
			if typeof(data.Point) ~= "CFrame" then return {Success = false} end
			hostRoot.CFrame = data.Point

		else
			return {Success = false}
		end

		return {Success = true}

	elseif msg == "Host: Set Freeze" then
		-- data = {Player = <Player>, Frozen = boolean}
		if not HostPermissions.HasAccess(player) or type(data) ~= "table" then return {Success = false} end
		local targetPlayer = data.Player
		if typeof(targetPlayer) ~= "Instance" or not targetPlayer:IsA("Player") or type(data.Frozen) ~= "boolean" then
			return {Success = false}
		end
		local targetRoot = targetPlayer.Character and targetPlayer.Character:FindFirstChild("HumanoidRootPart")
		if not targetRoot then return {Success = false} end
		targetRoot.Anchored = data.Frozen
		return {Success = true}

	elseif msg == "Host: Set Noclip" then
		-- Host-only, own character only. Deliberately skips HumanoidRootPart —
		-- the Humanoid's own ground/state detection (falling, jumping, ragdoll
		-- re-entry) partly relies on its root part's collision, so disabling
		-- CanCollide there breaks that state machine instead of just letting
		-- the host pass through walls.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		local character = player.Character
		if not character then return {Success = false} end
		for _, part in ipairs(character:GetDescendants()) do
			if part:IsA("BasePart") and part.Name ~= "HumanoidRootPart" then
				part.CanCollide = not data
			end
		end
		return {Success = true}

	elseif msg == "Host: Set God Mode" then
		-- data = {Player = <Player>?, Enabled = boolean} — Player nil means the host themself.
		if not HostPermissions.HasAccess(player) or type(data) ~= "table" or type(data.Enabled) ~= "boolean" then
			return {Success = false}
		end
		local targetPlayer = data.Player or player
		if typeof(targetPlayer) ~= "Instance" or not targetPlayer:IsA("Player") then return {Success = false} end
		local aliveData = targetPlayer.Character and targetPlayer.Character:FindFirstChild("AliveData")
		if not aliveData then return {Success = false} end
		-- Reuses the existing IFrame flag: handleMeleeTaggedTarget already
		-- short-circuits all melee damage when AliveData.IFrame.Value is true.
		aliveData.IFrame.Value = data.Enabled
		return {Success = true}

	elseif msg == "Host: Set Round Timer" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		ServerSettings.RoundTimerEnabled = data
		return {Success = true}

	elseif msg == "Host: Set Combat Pads" then
		-- Free tier: this gates an existing map mechanic rather than unlocking a
		-- new capability, and a host running a no-mode match shouldn't need PS+
		-- to stop players grabbing mode off the floor. Read live by both
		-- Map/CombatPads pad scripts on each Touched.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		ServerSettings.CombatPadsEnabled = data
		return {Success = true}

	elseif msg == "Host: Set Lighting" then
		-- data = a table of Lighting property -> value (ClockTime/Brightness/FogEnd/etc).
		if not HostPermissions.HasAccess(player) or type(data) ~= "table" then return {Success = false} end
		ServerSettings.ApplyLighting(data)
		return {Success = true}

	elseif msg == "Host: Announcement" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "string" then return {Success = false} end
		if #data == 0 or #data > 200 then return {Success = false} end
		-- Deliberately NOT MessagingService — this must stay confined to this
		-- server instance (design.md Decision 7), unlike Dev.legacy.luau's
		-- cross-server admin broadcast.
		GlobalAnnouncement:FireAllClients(data, player.Name)
		return {Success = true}

	elseif msg == "Host: Set Weather" then
		-- data = "Rain" | "Snow" | "Fog" | nil (nil clears weather entirely).
		-- Luau-authored ParticleEmitters/Lighting preset (design.md Decision 9).
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		if data ~= nil and data ~= "Rain" and data ~= "Snow" and data ~= "Fog" then
			return {Success = false}
		end
		ServerSettings.ApplyWeather(data)
		return {Success = true}

	elseif msg == "Host: Set No Knockback" then
		-- PS+ only. Read directly by CombatManager.applyCriticalKnockback.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		ServerSettings.NoKnockback = data
		return {Success = true}

	elseif msg == "Host: Set Infinite Cooldowns" then
		-- PS+ only. Cooldowns are enforced client-side (no server gate exists),
		-- so this replicates via a Humanoid attribute that GeneralTool reads —
		-- see the applyAttributes comment in ServerSettings.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		ServerSettings.InfiniteCooldowns = data
		ServerSettings.ApplyToAllPlayers()
		return {Success = true}

	elseif msg == "Host: Set Music Id" then
		-- PS+ only. Single looping Sound under SoundService, low default volume.
		if not HostPermissions.HasAccess(player) or not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		if data ~= nil and type(data) ~= "string" then return {Success = false} end
		ServerSettings.MusicId = data
		applyServerMusic(data)
		return {Success = true}

	elseif msg == "Host: Select Map" then
		-- PS+ only. No map registry/alternate-arena system exists yet — wired
		-- for a future map-select system to check ServerSettings.SelectedMap.
		if not HostPermissions.HasAccess(player) or type(data) ~= "string" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		return {Success = false, Reason = "NotImplemented"}

	elseif msg == "Host: Set Round Based" then
		-- PS+ only. Drives Server/RoundManager: enabling starts round 1
		-- immediately (if enough players are present), disabling stops the loop
		-- and unfreezes everyone.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		ServerSettings.RoundBased = data
		RoundManager.SetEnabled(data)
		return {Success = true}

	elseif msg == "Host: Set Auto Restart" then
		-- PS+ only. No server-reset system exists yet — wired for a future
		-- auto-restart loop to check ServerSettings.AutoRestart.
		if not HostPermissions.HasAccess(player) or type(data) ~= "boolean" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		ServerSettings.AutoRestart = data
		return {Success = true}

	elseif msg == "Host: Set Victory Condition" then
		-- PS+ only. data = {Type = "FirstToKills" | "LastManStanding", Value = number?}
		-- Consumed by Server/RoundManager's evaluateVictory.
		if not HostPermissions.HasAccess(player) or type(data) ~= "table" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		if data.Type ~= "FirstToKills" and data.Type ~= "LastManStanding" then return {Success = false} end

		-- FirstToKills' Value is a real kill target now that a round loop reads
		-- it — clamp it to a sane whole number so a 0/negative/fractional target
		-- can't make a round win instantly or never resolve.
		local value = nil
		if data.Type == "FirstToKills" then
			if data.Value ~= nil and type(data.Value) ~= "number" then return {Success = false} end
			value = math.clamp(math.floor(data.Value or 10), 1, 100)
		end

		ServerSettings.VictoryCondition = {Type = data.Type, Value = value}
		return {Success = true, Value = value}

	elseif msg == "Host: Save Preset" then
		-- PS+ only. Snapshots the live ServerSettings table under the OWNER's
		-- profile (not the invoking co-host's), matching design.md Decision 3.
		if not HostPermissions.HasAccess(player) or type(data) ~= "string" or data == "" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		local owner = Players:GetPlayerByUserId(game.PrivateServerOwnerId)
		local profileData = owner and DataManager:GetProfile(owner)
		if not profileData then return {Success = false} end

		profileData.ServerPresets[data] = {
			DamageMultiplier = ServerSettings.DamageMultiplier,
			SpeedMultiplier = ServerSettings.SpeedMultiplier,
			GravityOverride = ServerSettings.GravityOverride,
			FriendlyFireDisabled = ServerSettings.FriendlyFireDisabled,
			NoKnockback = ServerSettings.NoKnockback,
			InfiniteCooldowns = ServerSettings.InfiniteCooldowns,
			MusicId = ServerSettings.MusicId,
			RoundTimerEnabled = ServerSettings.RoundTimerEnabled,
			RoundBased = ServerSettings.RoundBased,
			AutoRestart = ServerSettings.AutoRestart,
			VictoryCondition = ServerSettings.VictoryCondition,
			SelectedMap = ServerSettings.SelectedMap,
			Weather = ServerSettings.Weather,
			CombatPadsEnabled = ServerSettings.CombatPadsEnabled,
		} -- ProfileService auto-saves
		return {Success = true}

	elseif msg == "Host: Load Preset" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "string" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		local owner = Players:GetPlayerByUserId(game.PrivateServerOwnerId)
		local profileData = owner and DataManager:GetProfile(owner)
		local preset = profileData and profileData.ServerPresets[data]
		if not preset then return {Success = false, Reason = "NoSuchPreset"} end

		for key, value in pairs(preset) do
			-- Weather has real side effects (spawns Parts / changes Lighting) —
			-- must go through ApplyWeather, not a plain field assignment, or
			-- the loaded preset's weather would silently not actually apply.
			if key ~= "Weather" then
				ServerSettings[key] = value
			end
		end
		ServerSettings.ApplyToAllPlayers()
		ServerSettings.ApplyGravity()
		ServerSettings.ApplyWeather(preset.Weather)
		applyServerMusic(ServerSettings.MusicId)

		-- RoundBased has live behavior behind it, so the bulk field copy above
		-- isn't enough — without this the flag and the actual round loop desync
		-- in both directions (a preset with RoundBased=true wouldn't start a
		-- round; one with false wouldn't stop a running one).
		RoundManager.SetEnabled(ServerSettings.RoundBased)

		return {Success = true}

	elseif msg == "Host: List Presets" then
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		local owner = Players:GetPlayerByUserId(game.PrivateServerOwnerId)
		local profileData = owner and DataManager:GetProfile(owner)
		if not profileData then return {Success = false} end

		local names = {}
		for name in pairs(profileData.ServerPresets) do
			table.insert(names, name)
		end
		return {Success = true, Presets = names}

	elseif msg == "Host: Create Team" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "string" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		local team = TeamManager.CreateTeam(data)
		return {Success = team ~= nil}

	elseif msg == "Host: Remove Team" then
		if not HostPermissions.HasAccess(player) or type(data) ~= "string" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		return {Success = TeamManager.RemoveTeam(data)}

	elseif msg == "Host: Assign Team" then
		-- data.TeamName == nil unassigns the player back to neutral, which is
		-- the panel's "None" option — so nil is valid input here, not a miss.
		if not HostPermissions.HasAccess(player) or type(data) ~= "table" then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		local targetPlayer = data.Player
		if typeof(targetPlayer) ~= "Instance" or not targetPlayer:IsA("Player") then return {Success = false} end
		if data.TeamName ~= nil and type(data.TeamName) ~= "string" then return {Success = false} end
		return {Success = TeamManager.AssignPlayer(targetPlayer, data.TeamName)}

	elseif msg == "Host: List Teams" then
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		return {Success = true, Teams = TeamManager.ListTeams()}

	elseif msg == "Host: Auto Balance Teams" then
		if not HostPermissions.HasAccess(player) then return {Success = false} end
		if not isPSPlusServer() then return {Success = false, Reason = "PSPlusRequired"} end
		return {Success = TeamManager.AutoBalance(), Teams = TeamManager.ListTeams()}

	end
	--========== ^^ Private Server Host Settings ^^ ==========--
end
