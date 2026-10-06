local Players = game:GetService("Players")
local SS = game:GetService("ServerStorage")
local SSS = game:GetService("ServerScriptService")
local RS = game:GetService("ReplicatedStorage")

local InventoryModule = require(game.ServerScriptService.PlayerData.InventoryManager)
local ToolManager = require(SSS.PlayerData.ToolManager)
local CharacterManager = require(SSS.PlayerData.CharacterManager)
local GripCarryRagdollManager = require(SS.Modules.GripCarryRagdollManager)
local HbTypes = require(game.ServerScriptService.Combat.hbTypes)
local CombatManager = require(game.ServerScriptService.Combat.CombatManager)
local MovementAuthority = require(game.ServerScriptService.Combat.MovementAuthority)
local Defaults = require(script.Defaults)

-- Dash-Stun Combo Starter (Discord: elvicho4636): dashing into a player
-- inflicts a minor stun. AliveData.Dash is set true for the whole dash
-- motion (StarterCharacterScripts/Animate's Dash(), ~0.4s), so this only
-- acts once per dash (falling edge -> rising edge) and does its own
-- server-side proximity check rather than trusting the client — same
-- hbTypes.magnitudeCheck primitive every technique's targeting already uses.
local DASH_STUN_RANGE = 4    -- tight: only a genuine bump, not a normal engage-range dash
local DASH_STUN_ANGLE = 45   -- narrow forward cone — a dash is a straight lunge, not an AOE
local DASH_STUN_DURATION = 0.4 -- "minor" — well under a real hit's stun (calculateDmg defaults to .3 alone)

local function setupDashStunWatcher(character)
	local aliveData = character:WaitForChild("AliveData")
	local dashValue = aliveData:WaitForChild("Dash")
	dashValue.Changed:Connect(function(isDashing)
		if not isDashing then
			return
		end
		local target = HbTypes.magnitudeCheck(character, {
			range = DASH_STUN_RANGE,
			angle = DASH_STUN_ANGLE,
			targetUser = false,
		}, "Target")
		if target and target:FindFirstChild("AliveData") and target.Humanoid.Health > 0 then
			CombatManager.ApplyMinorStun(target, DASH_STUN_DURATION)
		end
	end)
end

-- movement-authority (openspec/changes/movement-authority): mediates the
-- client-side dash (StarterCharacterScripts/Animate/init.local.luau) against
-- the server-authoritative MovementAuthority arbiter, which a LocalScript
-- cannot call directly. Same server-watches-client-owned-Value shape as
-- setupDashStunWatcher just above.
--
-- Both the claim AND the release ride on AliveData.DashPhysicsActive, which is
-- true for exactly the span the client's BodyVelocity/BodyGyro exist. They must
-- be the same signal: claiming on AliveData.Dash's rising edge instead meant the
-- two edges could desynchronize, because Dash stays true for a dashCD/6 recovery
-- (~0.33s) after the physics are already gone. Any dash path that ended without
-- a matching falling edge then leaked a live "Dash" entry in activeForces, and a
-- late release from that stale token would clear whatever claim had since
-- replaced it — including a technique's. That is what made Backstep Stab's lunge
-- silently do nothing when used just after a dash: its per-frame IsHolder check
-- saw its own claim wiped by the previous dash's leftover release and broke out
-- of its movement loop on the first frame (design.md Decision 5).
--
-- DashPhysicsActive is authored in the Studio AliveData template, so unlike a
-- freshly-created instance it persists across dashes and can already be false
-- when a dash tries to end. Guarding the claim on token == nil keeps repeated
-- rising edges from stacking a second claim over the first.
local function setupDashMovementAuthorityWatcher(character)
	local aliveData = character:WaitForChild("AliveData")
	local dashPhysicsActiveValue = aliveData:WaitForChild("DashPhysicsActive")

	local token = nil

	dashPhysicsActiveValue.Changed:Connect(function(isPhysicsActive)
		if isPhysicsActive then
			-- A denied claim (something higher-priority already holds this
			-- character) leaves token nil — IsHolder/Release on nil are no-ops,
			-- so the dash simply never got authority, exactly as intended.
			if token == nil then
				token = MovementAuthority.Claim(character, "Dash", MovementAuthority.Priority.Dash)
			end
		else
			-- Release is ID-guarded, so this can never clear a claim that
			-- something else (a technique, a fling) has since taken over.
			MovementAuthority.Release(token)
			token = nil
		end
	end)
end

local DataManager = require(SS.Modules.DataManager)

local PlayerData = SS:WaitForChild("PlayerData")

local CharacterHandlerEventsBindable = RS.Events.CharacterHandlerBindable
local FinishedLoadingEvent : RemoteEvent = RS:WaitForChild("Events"):WaitForChild("FinishedLoading")
local ReplicatorClient : RemoteEvent = RS:WaitForChild("Events"):WaitForChild("ReplicatorClient")

local StarterPlayerTemplate : Folder = RS:WaitForChild("Assets"):WaitForChild("StarterPlayer")

local function injectStarterAssets(character)
	local hrp = character:WaitForChild("HumanoidRootPart")

	-- 1. Handle Body Part folders (VFX, Attachments, Decals)
	for _, folder in ipairs(StarterPlayerTemplate:GetChildren()) do
		if folder:IsA("Folder") and folder.Name ~= "Model" then
			local targetPart = character:FindFirstChild(folder.Name)

			if targetPart then
				for _, asset in ipairs(folder:GetChildren()) do
					-- Only inject if the asset doesn't already exist in that part
					if not targetPart:FindFirstChild(asset.Name) then
						local clone = asset:Clone()
						clone.Parent = targetPart
					end
				end
			end
		end
	end

	-- 2. Handle the "Model" folder (Hitboxes, Camera Parts)
	local modelFolder = StarterPlayerTemplate:FindFirstChild("Model")
	if modelFolder then
		for _, asset in ipairs(modelFolder:GetChildren()) do
			-- Check if this specific hitbox/part is already in the character model
			if not character:FindFirstChild(asset.Name) then
				local clone = asset:Clone()
				clone.Parent = character

				-- Fix Welds: Set Part0 to the Hitbox and Part1 to the RootPart
				for _, descendant in ipairs(clone:GetDescendants()) do
					if descendant:IsA("Weld") or descendant:IsA("WeldConstraint") then
						descendant.Part0 = clone
						descendant.Part1 = hrp
					end
				end
			end
		end
	end
end

local function onCharacterAdded(Character)
	--task.wait(1)
	local player = Players:GetPlayerFromCharacter(Character)
	if not player then return end

	local humanoid = Character:WaitForChild("Humanoid")
	local userId = player.UserId

	--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
	--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
	--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Physics, false)

	local success, description = pcall(function()
		return Players:GetHumanoidDescriptionFromUserIdAsync(userId)
	end)

	if success and description then
		-- Disable scaling changes
		description.HeightScale = 1
		description.WidthScale = 1
		description.DepthScale = 1
		description.HeadScale = 1
		description.ProportionScale = 0  -- R15 style: 0 = blocky
		description.BodyTypeScale = 0    -- R15 style: 0 = classic body

		-- Full bundle body parts are allowed again: the ragdoll/sever bug on
		-- description-built characters was Roblox's Avatar Joint Upgrade replacing
		-- Motor6Ds with AnimationConstraints in spawn-pipeline R15 rigs — fixed by
		-- setting StarterPlayer.AvatarJointUpgrade = Disabled in Studio, NOT by
		-- stripping avatar parts. (If that property is ever re-enabled/removed by
		-- Roblox in a later rollout phase, GripCarryRagdollManager's Motor6D-based
		-- ragdoll must be migrated to AnimationConstraints first.)

		-- Layered clothing that wraps ACROSS the waist could still visually
		-- stretch when the torso severs (cage-deformed meshes span the cut line).
		-- Keeping this filter for now — test a sever with it removed before
		-- deciding; rigid accessories and classic 2D clothes always pass through.
		local blockedLayered = {
			[Enum.AccessoryType.TShirt] = true,
			[Enum.AccessoryType.Shirt] = true,
			[Enum.AccessoryType.Jacket] = true,
			[Enum.AccessoryType.Sweater] = true,
			[Enum.AccessoryType.DressSkirt] = true,
		}
		local keptAccessories = {}
		for _, accessory in ipairs(description:GetAccessories(true)) do
			if not (accessory.IsLayered and blockedLayered[accessory.AccessoryType]) then
				table.insert(keptAccessories, accessory)
			end
		end
		description:SetAccessories(keptAccessories, true)

		-- Apply everything else (clothes, accessories, etc.)
		humanoid:ApplyDescriptionAsync(description)
		humanoid.RigType = Enum.HumanoidRigType.R15

		injectStarterAssets(Character)
	else
		warn("Failed to get HumanoidDescription for", player)
	end


	Character.Parent = workspace.Entities
	Defaults.SetUp(Character) --Sets Health regen and WallBounce listeners
	setupDashStunWatcher(Character)
	setupDashMovementAuthorityWatcher(Character)

	--CharacterHandlerEventsBindable:Fire(player, "Character", "RedMonster")

	CharacterManager.ModeListener(player)

	--Quagmire
	--CharacterHandlerEventsBindable:Fire(player, "Character", "Quagmire")
end


function onPlayerAdded(player : Player)

	--task.wait(1)
	player.CharacterAdded:Connect(function(character)
		onCharacterAdded(character)
	end)

	player.CharacterRemoving:Connect(function(character)
		local GripNCarryDatabase = GripCarryRagdollManager.database
		if GripNCarryDatabase then
			for _, dataTable in pairs(GripNCarryDatabase) do
				if type(dataTable) == "table" then
					dataTable[character] = nil
				end
			end
		end
	end)

	local playerDataFolder = PlayerData:Clone()
	playerDataFolder.Name = "PlayerData"
	playerDataFolder.Parent = player

	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	leaderstats.Parent = player

	local kills = Instance.new("IntValue")
	kills.Name = "Kills"
	kills.Value = 0
	kills.Parent = leaderstats

	--[[
	kills.Changed:Connect(function(value)
		local plrInfo = player:FindFirstChild("PlayerData"):FindFirstChild("PlayerInfo")
		if plrInfo then
			plrInfo.Kills.Value = value
		end
	end)
	]]

	DataManager:LoadPlayerData(player)
	-- Sync kills leaderstat from profile data
	local data = DataManager:GetProfile(player)
	if data then
		print("DataManager Data Loaded: ", data)
		kills.Value = data.Kills or 0
	end

	local plrInfo = player:FindFirstChild("PlayerData"):FindFirstChild("PlayerInfo")

	if plrInfo then
		local plrKills : IntValue = plrInfo:FindFirstChild("Kills")
		plrKills.Changed:Connect(function(value)
			kills.Value = value
		end)
	end
	--InventoryModule.newInventory(player)
	--print(player, " Has joined the game")
end

local function onPlayerRemoving(player)
	DataManager:SaveProfile(player)
	DataManager:UnloadPlayerData(player)
end

FinishedLoadingEvent.OnServerEvent:Connect(function(player)
	-- ReplicatedFirst/LoadingScript.local.luau fires this purely on its own
	-- client-side loading-screen timer (task.wait(1)), with no coordination
	-- against whether onPlayerAdded's ProfileStore:LoadProfileAsync (a
	-- network round-trip) has actually finished and cloned PlayerData onto
	-- this player yet. That race is normally narrow enough to not lose in
	-- solo Play testing, but Team Test's different startup/profile-load
	-- timing lost it outright, crashing here on direct player.PlayerData
	-- indexing ("PlayerData is not a valid member of Player"). WaitForChild
	-- with a bounded timeout survives the race without ever hanging this
	-- connection forever if a profile load genuinely fails and the player
	-- gets kicked (DataManager:LoadPlayerData) before PlayerData ever lands.
	local playerData = player:WaitForChild("PlayerData", 10)
	if not playerData then
		warn(("[PlayerJoin] %s: PlayerData never appeared within 10s of FinishedLoading — profile load likely failed or is still in flight; skipping character setup for this event.")
			:format(player.Name))
		return
	end

	local selectedCharacter = playerData.PlayerInfo.SelectedCharacter.Value
	-- Not just "is this non-blank" — a saved value that doesn't correspond to
	-- a real CharacterManager[name] function (e.g. a stale/corrupted save
	-- from when the default profile template briefly pointed at a
	-- non-existent "RedMonster" character) would otherwise sail through this
	-- check and crash CharacterManager.luau's CharacterManager[data](player)
	-- call downstream with "attempt to call a nil value". Falling back to
	-- MadDog here is a self-healing fix: any player with a bad saved value
	-- just gets reset to a real default character on their next join,
	-- instead of being stuck crashing every time.
	if selectedCharacter ~= "" and selectedCharacter ~= nil and selectedCharacter ~= " " and selectedCharacter
		and typeof(CharacterManager[selectedCharacter]) == "function" then
		print("Selected Character: ", selectedCharacter)
		CharacterHandlerEventsBindable:Fire(player, "Character", selectedCharacter)
	else --Defaults
		if selectedCharacter and selectedCharacter ~= "" and typeof(CharacterManager[selectedCharacter]) ~= "function" then
			warn(("[PlayerJoin] %s: saved SelectedCharacter %q has no matching CharacterManager function — falling back to MadDog.")
				:format(player.Name, tostring(selectedCharacter)))
		end
		CharacterHandlerEventsBindable:Fire(player, "Character", "MadDog")
	end

	if player.Character and player.Character:FindFirstChild("AliveData") then
		player.Character.AliveData.IFrame.Value = false
		player.Character.AliveData.Cutscene.Value = false
		player.Character.AliveData.ForceAction.Value = false
	end

	FinishedLoadingEvent:FireClient(player, "UI")

	task.spawn(function()
		local incomingUserId = player.UserId
		local friendIds = {}

		-- 1. Fetch the player's friends list (Only 1 web request total)
		local success, friendsPages = pcall(function()
			return Players:GetFriendsAsync(incomingUserId)
		end)

		if success and friendsPages then
			-- Loop through the pages to store friend UserIds in a fast lookup table
			while true do
				for _, friendInfo in ipairs(friendsPages:GetCurrentPage()) do
					friendIds[friendInfo.Id] = true
				end
				if friendsPages.IsFinished then break end
				friendsPages:AdvanceToNextPageAsync()
			end
		else
			warn("Failed to fetch friends list for " .. player.Name)
			return -- Exit early if the web request fails
		end

		local FriendsInServer = false
		-- 2. Check the fast lookup table against players currently in the server
		for _, existingPlayer in ipairs(Players:GetPlayers()) do
			--if existingPlayer == player then continue end

			-- Instant memory lookup, no extra web requests!
			if friendIds[existingPlayer.UserId] then
				-- Tell the incoming player that their buddy is already here
				if existingPlayer ~= player then --Friend
					FriendsInServer = true
					HbTypes.replicateToSingleClient(existingPlayer.Character, {ModuleName = "SoundDispatcher",
						FunctionName = "QueueAudioBark",
						category = "A_Friend_Has_Arrived"}) 
				end
			end
		end

		if FriendsInServer then
			HbTypes.replicateToSingleClient(player.Character, {ModuleName = "SoundDispatcher",
				FunctionName = "QueueAudioBark",
				category = "Your_Friend_Joined"}) 
		end
	end)
end)

Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)