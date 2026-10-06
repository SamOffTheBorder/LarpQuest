--!strict
-- One client controller owns preload and playback for every imported tile.
-- Dependency overrides are solely for deterministic failure/lifecycle tests.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ContentProvider = game:GetService("ContentProvider")
local Clock = require(ReplicatedStorage.Modules.Ocean.Clock)
local Contract = require(ReplicatedStorage.Modules.Ocean.OceanFlipbookContract)

local Flipbook = {}

function Flipbook.new(settings: any, manifest: any, overrides: any?): any
	local deps = overrides or {}
	local preload = deps.preload or function(ids, callback)
		-- Preload through instances that reference each image. Raw ContentId strings
		-- can report transient Failure in a fresh client even when the same images
		-- resolve successfully once referenced by an engine content property.
		local holders = {}
		local ok, loadError = pcall(function()
			for index, uri in ids do
				local decal = Instance.new("Decal")
				decal.Name = "OceanTexturePreload_" .. tostring(index)
				decal.ColorMapContent = Content.fromUri(uri)
				holders[index] = decal
			end
			ContentProvider:PreloadAsync(holders, callback)
		end)
		for _, holder in holders do holder:Destroy() end
		if not ok then error(loadError, 0) end
	end
	local spawn = deps.spawn or task.spawn
	local delay = deps.delay or task.delay
	local elapsed = deps.elapsed or os.clock
	local content = deps.content or Content.fromUri
	local preloadInstances = deps.preloadInstances or function(instances)
		ContentProvider:PreloadAsync(instances)
	end
	local tiles: {[MeshPart]: any} = {}
	local frames: {Content} = {}
	local appearanceTemplates: {SurfaceAppearance} = {}
	local generation, destroyed, enabled = 0, false, false
	local snapshot: any = {
		state = "Disabled", reason = "", revision = manifest.Revision or "",
		registeredTiles = 0, eligibleTiles = 0, animatedTiles = 0, stillTiles = 0,
		frameIndex = 0, preloadSuccess = 0, preloadFailure = 0, preloadMs = 0,
		fallbackCount = 0, textureSwitches = 0, updateMs = 0,
	}
	local self = {}

	local function attr(mesh: MeshPart, name: string, value: any)
		if mesh:GetAttribute(name) ~= value then mesh:SetAttribute(name, value) end
	end

	local function detachAppearance(entry: any)
		if entry.activeAppearance then
			entry.activeAppearance.Parent = nil
			entry.activeAppearance = nil
		end
	end

	local function destroyAppearances(entry: any)
		detachAppearance(entry)
		if entry.appearances then
			for _, appearance in entry.appearances do appearance:Destroy() end
			entry.appearances = nil
		end
	end

	local function restore(mesh: MeshPart, entry: any)
		if entry.applied then
			local ok, reason = pcall(function()
				if entry.surfaceAppearance then
					detachAppearance(entry)
				else
					mesh.TextureContent = entry.original
				end
			end)
			if not ok then snapshot.reason = "texture restore failed: " .. tostring(reason); return end
			entry.applied = false
		end
		entry.index = 0
		attr(mesh, "OceanTextureFrame", 0)
	end

	local function clear()
		for mesh, entry in tiles do restore(mesh, entry) end
		snapshot.eligibleTiles, snapshot.animatedTiles, snapshot.stillTiles = 0, 0, 0
		snapshot.frameIndex = 0
	end

	local function fail(reason: string)
		generation += 1 -- outstanding preload callbacks can no longer activate
		snapshot.state, snapshot.reason = "Failed", reason
		snapshot.fallbackCount += 1
		clear()
		warn("OceanTextureFlipbook: " .. reason)
	end

	local function loadAppearanceTemplates(): (boolean, string)
		table.clear(appearanceTemplates)
		local folder = deps.appearanceFolder
		if folder == nil then
			local assets = ReplicatedStorage:FindFirstChild("OceanAssets")
			folder = if assets then assets:FindFirstChild(settings.SurfaceAppearanceFolderName or "") else nil
		end
		if not folder then
			return false, "missing ReplicatedStorage.OceanAssets."
				.. tostring(settings.SurfaceAppearanceFolderName)
				.. "; run assets/ocean/create_v8_surface_appearances.luau in Studio Edit mode"
		end
		if folder:GetAttribute("OceanTextureRevision") ~= manifest.Revision then
			return false, "SurfaceAppearance frame-bank revision does not match " .. tostring(manifest.Revision)
		end
		local prefix = settings.SurfaceAppearanceFramePrefix or "OceanV8Frame_"
		for index = 1, manifest.FrameCount do
			local template = folder:FindFirstChild(prefix .. string.format("%02d", index))
			if not template or not template:IsA("SurfaceAppearance") then
				return false, "missing SurfaceAppearance frame template " .. prefix .. string.format("%02d", index)
			end
			if template.AlphaMode ~= Enum.AlphaMode.Transparency then
				return false, template.Name .. " must use AlphaMode Transparency"
			end
			if template:GetAttribute("OceanTextureFrame") ~= index
				or template:GetAttribute("OceanTextureUri") ~= manifest.Frames[index]
				or template:GetAttribute("OceanTextureRevision") ~= manifest.Revision then
				return false, template.Name .. " has stale frame metadata; rerun the Edit-mode authoring script"
			end
			appearanceTemplates[index] = template
		end
		return true, ""
	end

	local function ensureAppearances(entry: any): {SurfaceAppearance}
		if entry.appearances then return entry.appearances end
		local appearances = table.create(#appearanceTemplates)
		for index, template in appearanceTemplates do
			local appearance = template:Clone()
			appearance.Name = "OceanV8ActiveFrame_" .. string.format("%02d", index)
			appearances[index] = appearance
		end
		entry.appearances = appearances
		return appearances
	end

	function self:SetEnabled(value: boolean)
		if destroyed or enabled == value then return end
		enabled = value
		generation += 1
		local token = generation
		clear()
		snapshot.reason = ""
		if not enabled then snapshot.state = "Disabled"; return end
		local valid, reason = Contract.Validate(manifest, settings.ExpectedRevision)
		if not valid then fail(reason); return end
		if settings.SurfaceAppearanceFolderName then
			local appearancesValid, appearanceReason = loadAppearanceTemplates()
			if not appearancesValid then fail(appearanceReason); return end
		end
		snapshot.state = "Loading"
		snapshot.preloadSuccess, snapshot.preloadFailure, snapshot.preloadMs = 0, 0, 0
		local started = elapsed()
		local ids = table.clone(manifest.Frames)
		local statuses: {[string]: boolean} = {}
		local function finishCounts()
			snapshot.preloadSuccess, snapshot.preloadFailure = 0, 0
			for _, uri in ids do
				if statuses[uri] then snapshot.preloadSuccess += 1 else snapshot.preloadFailure += 1 end
			end
			snapshot.preloadMs = (elapsed() - started) * 1000
		end
		delay(settings.PreloadTimeoutSeconds, function()
			if destroyed or generation ~= token or snapshot.state ~= "Loading" then return end
			finishCounts()
			fail("frame preload timed out")
		end)
		spawn(function()
			local ok, loadError = pcall(preload, ids, function(uri, status)
				if generation ~= token or destroyed then return end
				statuses[uri] = status == Enum.AssetFetchStatus.Success
			end)
			if ok and #appearanceTemplates > 0 then
				ok, loadError = pcall(preloadInstances, appearanceTemplates)
			end
			if generation ~= token or destroyed then return end
			finishCounts()
			if not ok or snapshot.preloadFailure > 0 then
				fail("frame preload failed: " .. (if ok then tostring(snapshot.preloadFailure) .. " unavailable frames" else tostring(loadError)))
				return
			end
			local converted, conversionError = pcall(function()
				table.clear(frames)
				for i, uri in ids do frames[i] = content(uri) end
			end)
			if not converted then fail("texture content conversion failed: " .. tostring(conversionError)); return end
			snapshot.state = "Ready"
		end)
	end

	function self:Register(mesh: MeshPart, tier: string, tileName: string, options: any?)
		if destroyed or tiles[mesh] then return end
		tiles[mesh] = {tier = tier, name = tileName, original = mesh.TextureContent, visible = true,
			applied = false, index = 0, surfaceAppearance = options and options.surfaceAppearance == true}
		snapshot.registeredTiles += 1
		attr(mesh, "OceanTextureRevision", snapshot.revision)
		attr(mesh, "OceanTextureFrame", 0)
		attr(mesh, "OceanTexturePresentation", if options and options.surfaceAppearance
			then "SurfaceAppearanceCutout"
			else "TextureContent")
	end

	function self:SetVisible(mesh: MeshPart, visible: boolean)
		local entry = tiles[mesh]
		if entry then
			entry.visible = visible
			if not visible then restore(mesh, entry) end
		end
	end

	function self:Unregister(mesh: MeshPart)
		local entry = tiles[mesh]
		if not entry then return end
		restore(mesh, entry)
		destroyAppearances(entry)
		tiles[mesh] = nil
		snapshot.registeredTiles -= 1
	end

	function self:Update(t: number?, cameraPosition: Vector3?)
		local started = elapsed()
		if destroyed or not enabled or snapshot.state ~= "Ready" then
			snapshot.updateMs = 0
			return
		end
		local frame = Contract.FrameAt(t or Clock.Now(), manifest.FramesPerSecond, manifest.FrameCount)
		snapshot.frameIndex = frame
		snapshot.eligibleTiles, snapshot.animatedTiles, snapshot.stillTiles = 0, 0, 0
		local candidates = {}
		for mesh, entry in tiles do
			local mode = settings.Tiers[entry.tier] or "Off"
			local named = settings.PrototypeTileName == "" or entry.name == settings.PrototypeTileName
			local distance = if cameraPosition then (mesh.Position - cameraPosition).Magnitude else math.huge
			local radius = math.max(mesh.Size.X, mesh.Size.Z) * 0.5
			local eligible = entry.visible and mesh.Parent ~= nil and named and mode ~= "Off"
				and distance <= settings.MaxDistance + radius
				and (entry.surfaceAppearance or mesh:FindFirstChildOfClass("SurfaceAppearance") == nil)
			if eligible then
				snapshot.eligibleTiles += 1
				table.insert(candidates, {mesh = mesh, entry = entry, distance = distance, mode = mode})
			else restore(mesh, entry) end
		end
		table.sort(candidates, function(a, b)
			if a.distance == b.distance then return a.entry.name < b.entry.name end
			return a.distance < b.distance
		end)
		for i, item in candidates do
			local mesh, entry = item.mesh, item.entry
			if i > settings.MaxTexturedTiles then restore(mesh, entry); continue end
			local index = if item.mode == "Animated" then frame else 1
			if entry.index ~= index then
				local ok, reason = pcall(function()
					if entry.surfaceAppearance then
						local appearances = ensureAppearances(entry)
						detachAppearance(entry)
						entry.activeAppearance = appearances[index]
						entry.activeAppearance.Parent = mesh
					else
						mesh.TextureContent = frames[index]
					end
				end)
				if not ok then fail("texture assignment failed for " .. entry.name .. ": " .. tostring(reason)); break end
				entry.index, entry.applied = index, true
				snapshot.textureSwitches += 1
				attr(mesh, "OceanTextureFrame", index)
			end
			if item.mode == "Animated" then snapshot.animatedTiles += 1 else snapshot.stillTiles += 1 end
		end
		snapshot.updateMs = (elapsed() - started) * 1000
	end

	function self:GetSnapshot(): any
		local result = table.clone(snapshot)
		result.enabled = enabled
		return result
	end

	function self:IsPresentationEnabled(): boolean
		return not destroyed and enabled and snapshot.state == "Ready"
	end

	function self:GetFrameContent(index: number): (Content?, number?)
		if not self:IsPresentationEnabled() or #frames == 0 then
			return nil, nil
		end
		local wrapped = ((math.floor(index) - 1) % #frames) + 1
		return frames[wrapped], wrapped
	end

	function self:Destroy()
		if destroyed then return end
		self:SetEnabled(false)
		destroyed = true
		generation += 1
		for _, entry in tiles do destroyAppearances(entry) end
		table.clear(tiles)
		table.clear(frames)
		table.clear(appearanceTemplates)
		snapshot.registeredTiles = 0
	end

	self:SetEnabled(settings.Enabled)
	return self
end

return Flipbook
