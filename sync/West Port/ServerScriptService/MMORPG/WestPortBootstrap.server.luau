--!strict
--[[
	WestPortBootstrap

	Development server bootstrap for the WestPort greybox. The harbor water
	client renderer needs Workspace.WestPort_Greybox.HarborWaterPatch, so this
	creates the greybox automatically when a Studio server starts. If the
	greybox was already stamped in Edit mode, it preserves it and only fills in
	the missing water configuration.
]]

local Workspace = game:GetService("Workspace")
local WestPortGreybox = require(script.Parent.WestPortGreybox)
local WaterSwimState = require(script.Parent.WaterSwimState)

local function registerExistingWater(container: Instance)
	local config = container:FindFirstChild("HarborWaterPatch")
	if not config then
		return
	end
	local value = config:GetAttribute("RegionName")
	local regionName = if typeof(value) == "string" then value else "WestPortHarbor"
	WaterSwimState.RegisterRegion(regionName)
	WaterSwimState.Start()
end

local container = Workspace:FindFirstChild("WestPort_Greybox") or Workspace:FindFirstChild("WestPort_WaveA")
if not container then
	WestPortGreybox.build()
elseif not container:FindFirstChild("HarborWaterPatch") then
	WestPortGreybox.buildWater()
else
	-- Edit-mode stamps already contain the config but have not run the
	-- buildWater registration side effect in this server session.
	registerExistingWater(container)
end
