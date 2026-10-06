local ContentProvider = game:GetService("ContentProvider")
local TweenService = game:GetService("TweenService") 
local RS = game:GetService("ReplicatedStorage")

local UI = script:WaitForChild("ScreenGui"):Clone()

repeat task.wait() until game:IsLoaded()

local assets = game:GetDescendants()
local maxAssets = math.floor(#assets/15)
local skip = false
local isLoading = true -- We'll use this to tell our loops when to stop

local plr = game.Players.LocalPlayer
local plrGui = plr:WaitForChild("PlayerGui")
local ProgBar = UI:WaitForChild("ProgBarToFill"):WaitForChild("ProgBarFilled")
local warper = UI:WaitForChild("Warper")
local LoadLabel = UI:WaitForChild("LoadLabel") -- Fixed uppercase 'W'

local backGround = UI:WaitForChild("Background")
local BGFrame = UI:WaitForChild("BGFrame")

local FinishedLoadingEvent : RemoteEvent = RS:WaitForChild("Events"):WaitForChild("FinishedLoading")
local ReplicatorClient : RemoteEvent = RS:WaitForChild("Events"):WaitForChild("ReplicatorClient")

-- Store the original position so it doesn't eventually wander off the screen entirely
local origXScale = backGround.Position.X.Scale
local origXOffset = backGround.Position.X.Offset
local origYScale = backGround.Position.Y.Scale
local origYOffset = backGround.Position.Y.Offset

local origXScale2 = BGFrame.Position.X.Scale
local origXOffset2 = BGFrame.Position.X.Offset
local origYScale2 = BGFrame.Position.Y.Scale
local origYOffset2 = BGFrame.Position.Y.Offset


UI.Parent = plrGui

task.wait(.5)

local sound = UI["Simple Loading Music"]
sound:Play()

-- Define how far (in scale) the background is allowed to randomly wander (0.2 = 20% of screen)
local maxWanderScale = 0.2

-- Set up how the movement feels (2 seconds to reach the new random spot, easing smoothly)
local driftSettings = TweenInfo.new(1.5, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut)

-- == BACKGROUND DRIFT LOOP ==
task.spawn(function()
	while isLoading do
		-- Generate a random float between -0.2 and 0.2
		local randomX = (math.random() * (maxWanderScale * 2)) - maxWanderScale
		local randomY = (math.random() * (maxWanderScale * 2)) - maxWanderScale

		-- Calculate the new position by adding the random values to the ORIGINAL scale
		local targetPosition = UDim2.new(
			origXScale + randomX, origXOffset, 
			origYScale + randomY, origYOffset
		)
		
		local targetPosition2 = UDim2.new(
			origXScale2 + randomX, origXOffset2, 
			origYScale2 + randomY, origYOffset2
		)

		-- Create and play the tween
		local moveTween = TweenService:Create(backGround, driftSettings, {Position = targetPosition})
		moveTween:Play()
		
		local moveTween2 = TweenService:Create(BGFrame, driftSettings, {Position = targetPosition2})
		moveTween2:Play()

		-- Wait for this specific tween to finish before picking a new random spot
		moveTween.Completed:Wait()
		
	end
end)

-- == LOADING TEXT ANIMATION LOOP ==
task.spawn(function()
	local dots = 0
	while isLoading do
		-- string.rep repeats a string a certain number of times
		LoadLabel.Text = "Loading" .. string.rep(".", dots)

		-- Increase dots, reset to 0 if it hits 4
		dots = dots + 1
		if dots > 3 then
			dots = 0
		end

		-- Update the text every 0.4 seconds
		task.wait(0.4)
	end
end)

local startTime = tick()
local elapsed = 0

-- == ASSET LOADING LOOP ==

-- ContentProvider:PreloadAsync has no timeout of its own, and this loop only
-- re-checks the elapsed > 10 ceiling BETWEEN calls, not during one — under
-- normal (solo Play) conditions each call resolves fast enough that this
-- never mattered, but Team Test's heavier resource contention (a real
-- separate server process plus multiple real clients all competing for
-- CPU/network/disk on the same machine) can make a single PreloadAsync call
-- stall well past what the loop's own ceiling was ever meant to allow,
-- hanging the whole loading screen on that one asset — this is what read as
-- "infinite loading" in Team Test specifically. Racing each call against its
-- own short per-asset timeout (below) means one stalled asset just gets
-- skipped instead of blocking everything after it.
local PER_ASSET_TIMEOUT = 1.5

local function preloadWithTimeout(asset)
	local done = false
	task.spawn(function()
		ContentProvider:PreloadAsync({ asset })
		done = true
	end)
	local waited = 0
	while not done and waited < PER_ASSET_TIMEOUT do
		task.wait(0.1)
		waited += 0.1
	end
end

-- Remaining assets (everything past the first 1/15 slice, plus the animation
-- preload list) continue loading here in the background AFTER the player has
-- already spawned in — this only covers assets still on screen/in queue by
-- then, so it's pure upside with no wait added to the loading screen itself.
local function continuePreloadingInBackground(startIndex)
	task.spawn(function()
		for i = startIndex, #assets do
			preloadWithTimeout(assets[i])
			if skip then break end
		end
	end)

	task.spawn(function()
		local animationList = {}
		for _, item in ipairs(RS:WaitForChild("Animations"):WaitForChild("Preload"):GetDescendants()) do
			if item:IsA("Animation") then
				table.insert(animationList, item)
			end
		end

		for _, anim in ipairs(animationList) do
			ContentProvider:PreloadAsync({ anim })
			if skip then break end
		end
	end)
end

task.spawn(function()
	local lastLoaded = 0
	for i, assetToLoad in assets do
		preloadWithTimeout(assetToLoad)
		lastLoaded = i

		-- Update the progress bar
		warper.Position = UDim2.fromScale(i/maxAssets, warper.Position.Y.Scale)
		elapsed = tick() - startTime
		if i == maxAssets or skip or elapsed > 10 then break end
	end


	-- Loading is done, signal the background and text loops to stop
	isLoading = false

	ReplicatorClient:FireServer("replicateToSingleClient", {ModuleName = "SoundDispatcher",
		FunctionName = "QueueAudioBark",
		category = "Welcome_To_MTO_Battle_Grounds"})

	task.wait(1)

	-- PlayerJoin/init.legacy.luau's FinishedLoadingEvent handler reads
	-- player.PlayerData.PlayerInfo.SelectedCharacter.Value the moment this
	-- fires. PlayerData is cloned onto the player server-side only after
	-- ProfileStore:LoadProfileAsync resolves (a network round-trip) — this
	-- script had no coordination with that at all, just a fixed local
	-- task.wait(1) after the asset-preload loop above. That race is narrow
	-- enough to usually win in solo Play testing, but a Team Test session's
	-- different startup/profile-load timing lost it outright and crashed the
	-- server ("PlayerData is not a valid member of Player"). Waiting here
	-- too, with a generous bounded timeout, means this only fires once
	-- PlayerData actually exists, without risking hanging forever if a
	-- profile load genuinely fails (the server kicks the player in that case
	-- anyway, so nothing here would be waiting for something that's coming).
	plr:WaitForChild("PlayerData", 15)

	FinishedLoadingEvent:FireServer("UI")

	UI:Destroy()
	--script:Destroy()

	-- Player is in now — keep loading whatever's left of the asset list
	-- (and the animation preload folder) in the background so first-use
	-- hitches on not-yet-preloaded assets become rarer without adding a
	-- single second to the loading screen itself.
	continuePreloadingInBackground(lastLoaded + 1)
end)
