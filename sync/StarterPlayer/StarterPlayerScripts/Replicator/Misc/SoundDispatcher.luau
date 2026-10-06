local SoundService = game:GetService("SoundService")
local RS = game:GetService("ReplicatedStorage")

local PlayerSettings = require(RS.Modules.Index.PlayerSettings)

local UserSettingsBindable : BindableEvent = RS:WaitForChild("Events"):WaitForChild("UserSettingsBindable")

local SFXAudioBarks = {
	["Welcome_To_MTO_Battle_Grounds"] = {script["Welcome_To_MTO-Battle_Grounds_01"], script["Welcome_To_MTO-Battle_Grounds_02"]},
	["A_Friend_Has_Arrived"] = {script["A_Friend_Has_Arrived_01"], script["A_Friend_Has_Arrived_02"]},
	["Your_Friend_Joined"] = {script["Your_Friend_Joined.._01"], script["Your_Friend_Joined.._02"]},
	["New_Character_Unlocked"] = {script["New_Character_Unlocked_01"]},
	["Escape_Menu"] = {script["Leaving_Already_01"], script["Leaving_Already_02"], script["Aww_But_The_Fun.._01"], script["Aww_But_The_Fun.._02"]},
	
	["Shop_Open"] = {script["Looking_For_Something_01"], script["Looking_For_Something_02"], script["What_Can_I_Do_For_You_01"]},
	["Too_Broke"] = {script["Is_That_It_02"]},
	["No_More_Emotes"] = {script["Better_Luck_Next_Time_02"]},
	["Emote_Revealed"] = {script["Oh_Whats_This_02"], script["Oh_Whats_This_02"], script["Oh_Whats_This_01"]},
	["Sigh"] = {script["Sigh"]},
	
	["Awakening_Ready"] = {script["Awakening_Ready_01"]},
	["Death_Message"] = {script["Is_That_It_02"], script["Better_Luck_Next_Time_02"], script["Better_Luck_Next_Time_03"]},
	["Double_Kill"] = {script["Double_Kill_01"], script["Double_Kill_02"], script["Double_Kill_03"]},
	["Triple_Kill"] = {script["Triple_Kill_01"], script["Triple_Kill_02"]},
	["Unstoppable"] = {script["Unstoppable_01"], script["Unstoppable_02"]},
	
	["A_True_Turning_Point"] = {script["A_True_Turning_Point_01"], script["A_True_Turning_Point_02"], script["A_True_Turning_Point_03"]},

	["Happy_Fathers_Day"] = {script["Happy_Fathers_Day_02"], script["Happy_Fathers_Day_03"]},

	-- Fallen Nobel death bark: pools both groups so either can be picked.
	["Fallen_Nobel_Death"] = {
		script["A_True_Turning_Point_01"], script["A_True_Turning_Point_02"], script["A_True_Turning_Point_03"],
		script["Happy_Fathers_Day_02"], script["Happy_Fathers_Day_03"],
	},
}

-- Categories that only play some of the time even when queued (e.g. flavor
-- barks tied to a specific character's death). Chance is checked once per
-- QueueAudioBark call, before the anti-spam/queue logic runs.
local SFXPlayChance = {
	["Fallen_Nobel_Death"] = .7,
}

local QUEUE_EXPIRY = 15      -- seconds a bark may sit in the queue before it's discarded
local PAUSE_BETWEEN = 1.5    -- conversational gap after each bark

local AudioBarkQueue = {}    -- { category: string, timestamp: number }
local activeTracks = {}      -- [category] = true while that category is playing
local isProcessing = false
local lockDeadline = 0       -- os.clock() time after which a held lock is considered dead
local currentSound = nil

local SoundDispatcher = {}

UserSettingsBindable.Event:Connect(function(Category, Data)
	if Category == "VoiceSFX" then
		
	end
end)

local function processQueue()
	if isProcessing then
		if os.clock() < lockDeadline then return end
		-- The thread holding the lock died mid-playback (e.g. its script was destroyed)
		warn("SoundDispatcher: stale lock detected — recovering")
		if currentSound then currentSound:Destroy() end
		currentSound = nil
		table.clear(activeTracks)
		isProcessing = false
	end

	-- Pull the next non-expired entry
	local entry = table.remove(AudioBarkQueue, 1)
	while entry and os.clock() - entry.timestamp > QUEUE_EXPIRY do
		warn("SoundDispatcher: bark expired in queue ->", entry.category)
		entry = table.remove(AudioBarkQueue, 1)
	end
	if not entry then return end

	local variants = SFXAudioBarks[entry.category]
	if not variants or #variants == 0 then
		warn("SoundDispatcher: no variants ->", entry.category)
		return processQueue()
	end

	-- Same category already playing: put it back at the front, retry shortly
	if activeTracks[entry.category] then
		table.insert(AudioBarkQueue, 1, entry)
		task.delay(0.25, processQueue)
		return
	end

	isProcessing = true
	lockDeadline = os.clock() + 15 -- provisional deadline while the asset loads
	
	local source = variants[math.random(1, #variants)]
	local sound = source:Clone()
	sound.Volume = source.Volume * PlayerSettings.InputSettings.VoiceSFX
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Parent = SoundService
	currentSound = sound
	
	print("VolumeMultiplier: ", PlayerSettings.InputSettings.VoiceSFX)
	
	if not sound.IsLoaded then
		sound.Loaded:Wait()
	end

	-- Real deadline now that the true duration is known
	lockDeadline = os.clock() + sound.TimeLength + PAUSE_BETWEEN + 3

	activeTracks[entry.category] = true
	print("SoundDispatcher: Playing ->", entry.category, "| Duration:", sound.TimeLength)
	
	sound.Ended:Connect(function()
		activeTracks[entry.category] = nil
		sound:Destroy()
		currentSound = nil
		print("SoundDispatcher: Finished ->", entry.category)

		task.wait(PAUSE_BETWEEN)
		isProcessing = false

		if #AudioBarkQueue > 0 then
			return processQueue()
		end
	end)
	
	sound:Play()
end

function SoundDispatcher.QueueAudioBark(props)
	if PlayerSettings.InputSettings.VoiceSFX == 0 then return end
	local category = type(props) == "table" and props.category or props
	print("ReachedAudioBark, category:", category)

	if not SFXAudioBarks[category] then
		warn("SoundDispatcher: unknown category '" .. tostring(category) .. "'")
		return
	end

	local playChance = SFXPlayChance[category]
	if playChance and math.random() > playChance then
		print("SoundDispatcher: '" .. category .. "' skipped (chance roll)")
		return
	end

	-- Expiry check at queue time: purge anything that sat too long
	for i = #AudioBarkQueue, 1, -1 do
		if os.clock() - AudioBarkQueue[i].timestamp > QUEUE_EXPIRY then
			warn("SoundDispatcher: bark expired in queue ->", AudioBarkQueue[i].category)
			table.remove(AudioBarkQueue, i)
		end
	end

	-- Anti-spam: if this category is already waiting in the queue, don't stack a copy
	for _, e in ipairs(AudioBarkQueue) do
		if e.category == category then
			print("SoundDispatcher: '" .. category .. "' already queued — skipping duplicate")
			return
		end
	end

	table.insert(AudioBarkQueue, { category = category, timestamp = os.clock() })
	print("AudioBarkQueue (" .. #AudioBarkQueue .. " entries):")
	for i, e in ipairs(AudioBarkQueue) do
		print("  [" .. i .. "] " .. e.category)
	end

	task.spawn(processQueue)
	-- Delayed retries from this (hopefully longer-lived) caller: if the thread
	-- above dies with its script, these recover the queue via the stale-lock check
	task.delay(5, processQueue)
	task.delay(15, processQueue)
end

return SoundDispatcher
