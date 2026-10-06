local SSS = game:GetService("ServerScriptService")
local SS = game:GetService("ServerStorage")
local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local MessagingService = game:GetService("MessagingService")
local CollectionService = game:GetService("CollectionService")

local Ragdoll = require(SS.Modules.GripCarryRagdollManager)
local CombatManager = require(SSS.Combat.CombatManager)
local DataManager = require(SS.Modules.DataManager)

local GlobalAnnouncement : RemoteEvent = RS.Events:WaitForChild("GlobalAnnouncement")
local GLOBAL_ANNOUNCEMENT_TOPIC = "GlobalAnnouncement"

-- SECURITY: the dev console grants full admin (kill/ragdoll any player, set own
-- health, toggle i-frames, wipe another player's saved emote inventory, and
-- broadcast a MessagingService announcement to EVERY live server). Access used
-- to be gated solely on a client sending the shared passcode "177013" over the
-- DevConsole RemoteFunction — a secret that travels the wire in plaintext on
-- every use and is guessable/sniffable by any exploiter, after which they held
-- all of the above against real players in production.
--
-- Identity is now the gate: UserId is assigned by Roblox and cannot be spoofed
-- over a remote, so a non-listed player cannot get in regardless of what they
-- send. The passcode is kept as a SECOND factor for listed developers only
-- (so a hijacked/shared session still needs it), never as the sole check.
--
-- The UserId list and passcode now live in Server/DevAccess.luau so the host
-- panel (HostPermissions) can gate on the same list without a second copy that
-- could drift out of sync. Behavior here is unchanged.
local DevAccess = require(SSS.Server.DevAccess)

local function isDeveloper(player)
	return DevAccess.IsDeveloper(player)
end

local plrAccess = {}

-- Same template NPCBehaviors.TrainingDummy/TrainingDummy2's RespawnTemplate
-- points at ({"Assets", "Training Dummy"}) — reused here so a dev-spawned
-- dummy is identical to a normal in-combat respawn.
local TrainingDummyTemplate = SS:WaitForChild("Assets"):WaitForChild("Training Dummy")
local EntitiesFolder = workspace:WaitForChild("Entities")

-- Spawns a clone of the Training Dummy template a few studs in front of
-- `player`. Passing a tag (e.g. "TrainingDummy") lets NPCController.legacy.luau's
-- own CollectionService:GetInstanceAddedSignal listener pick it up and drive
-- it exactly like a normal AI respawn; passing nil leaves it untagged, so it
-- just stands there with no AI — a plain hittable target dummy.
local function spawnDummy(player, tag)
	local character = player.Character
	local hrp = character and character:FindFirstChild("HumanoidRootPart")
	if not hrp then
		print("[DevConsole] Cannot spawn dummy — no character/HumanoidRootPart for ", player)
		return
	end

	local clone = TrainingDummyTemplate:Clone()
	clone:PivotTo(hrp.CFrame * CFrame.new(0, 0, -6))
	clone.Parent = EntitiesFolder

	if tag then
		CollectionService:AddTag(clone, tag)
	end

	print(("[DevConsole] %s spawned a%s dummy for %s"):format(player.Name, tag and (" tagged " .. tag) or "n untagged", player.Name))
end

-- Every server (including this one) is subscribed, so publishing here is also
-- how THIS server's own players see the banner — there's no separate local-only path
local ok, err = pcall(function()
	MessagingService:SubscribeAsync(GLOBAL_ANNOUNCEMENT_TOPIC, function(message)
		local data = message.Data
		if not data or not data.text then return end
		GlobalAnnouncement:FireAllClients(data.text, data.sender)
	end)
end)
if not ok then
	warn("[DevConsole] Failed to subscribe to global announcements: " .. tostring(err))
end

-- input can be a String, "BTN", or a number depending on inputType
game.ReplicatedStorage.Events.DevConsole.OnServerInvoke = function(Player, inputType, input)
	-- Hard identity gate, checked before anything else (including "Access"):
	-- a non-developer gets an immediate, silent nil no matter what they send,
	-- so the passcode branch below is unreachable for them and can't be probed.
	if not isDeveloper(Player) then return end

	if inputType == "Access" then
		-- DevAccess.Unlock re-checks both factors itself (listed UserId + correct
		-- passcode) and records the unlock, which is also what grants this player
		-- host-panel access via HostPermissions.IsDevHost on any server.
		if DevAccess.Unlock(Player, input) then
			print(Player, " Has accessed the Developer Console")
			table.insert(plrAccess, Player)
			return "Access Granted"
		end
		return
	end

	local character = Player.Character
	if not table.find(plrAccess, Player) or not character then return end

	print("Dev Console Command: ", inputType, " , Input: ", input)
	if inputType == "Kill Player" then
		local targetPlayer = Players:FindFirstChild(input)

		if targetPlayer and targetPlayer.Character then
			local humanoid = targetPlayer.Character:FindFirstChild("Humanoid")
			if humanoid then
				humanoid.Health = 0
				print("Successfully killed: ", input)
			end
		else
			print("Could not find player or character for: ", input)
		end
	elseif inputType == "Teleport Player" then
		local targetPlayer = Players:FindFirstChild(input)
		local targetHRP = targetPlayer and targetPlayer.Character and targetPlayer.Character:FindFirstChild("HumanoidRootPart")
		local senderHRP = character:FindFirstChild("HumanoidRootPart")

		if targetHRP and senderHRP then
			senderHRP.CFrame = targetHRP.CFrame
			print(("Teleported %s to %s"):format(Player.Name, input))
		else
			print("Could not find player or character for: ", input)
		end

	elseif inputType == "Set Health" then
		character.Humanoid.MaxHealth = input
		character.Humanoid.Health = input
	elseif inputType == "Set Mode" then
		Player.PlayerData.PlayerInfo.ModeBar.Value = (input/100) * 450
	elseif inputType == "Set Block Volume" then
		Player.Character.AliveData.BlockVolume.Value = input
	elseif inputType == "Turn On IFrames" then
		Player.Character.AliveData.IFrame.Value = not Player.Character.AliveData.IFrame.Value
	elseif inputType == "Reset CoolDowns" then

	elseif inputType == "Ragdoll Player" then
		local targetPlayer = Players:FindFirstChild(input)

		if targetPlayer and targetPlayer.Character then
			local humanoid = targetPlayer.Character:FindFirstChild("Humanoid")
			if humanoid then
				CombatManager.CharacterFling(targetPlayer.Character, {Ragdoll = true, Duration = 3})
			end
		else
			print("Could not find player or character for: ", input)
		end

	elseif inputType == "Spawn Dummy" then
		spawnDummy(Player, nil)
	elseif inputType == "Spawn Attacking Dummy" then
		spawnDummy(Player, "TrainingDummy")

	elseif inputType == "Clear Server FX" then

	elseif inputType == "Free Cam" then

	elseif inputType == "Clear Emote Inventory" then
		-- Input is a player name (like Kill Player); blank/invalid falls back to yourself
		local targetPlayer = Players:FindFirstChild(tostring(input)) or Player

		local profileData = DataManager:GetProfile(targetPlayer)
		if not profileData then
			print("No profile loaded for: ", targetPlayer.Name)
			return
		end

		-- Wipe owned emotes + saved wheel loadout (ProfileService auto-saves table fields)
		table.clear(profileData.Emotes)
		for i = 1, #profileData.EmoteLoadout do
			profileData.EmoteLoadout[i] = ""
		end

		-- Empty the live wheel: clearing the Animate slot StringValues replicates to
		-- the client, same path the shop's Equip Emote uses
		local targetCharacter = targetPlayer.Character
		local animate = targetCharacter and targetCharacter:FindFirstChild("Animate")
		if animate then
			for i = 1, 5 do
				local slot = animate:FindFirstChild(tostring(i))
				if slot and slot:IsA("StringValue") then
					slot.Value = ""
				end
			end
		end

		print("Cleared emote inventory for: ", targetPlayer.Name)
	elseif inputType == "Global Message" then
		local text = tostring(input)
		if text == "" then return end

		local publishOk, publishErr = pcall(function()
			MessagingService:PublishAsync(GLOBAL_ANNOUNCEMENT_TOPIC, {
				text = text,
				sender = Player.Name,
			})
		end)

		if not publishOk then
			warn("[DevConsole] Failed to publish global announcement: " .. tostring(publishErr))
		else
			print("Global message broadcast by ", Player.Name, ": ", text)
		end
	end
end
