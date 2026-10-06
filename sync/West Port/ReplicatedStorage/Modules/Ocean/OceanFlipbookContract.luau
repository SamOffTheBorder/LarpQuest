--!strict
-- Pure admission/time rules, shared by diagnostics and the client controller.
local Contract = {}

local function finite(value: any): boolean
	return type(value) == "number" and value == value and math.abs(value) < math.huge
end

function Contract.Validate(manifest: any, expectedRevision: string): (boolean, string)
	if type(manifest) ~= "table" or manifest.SchemaVersion ~= 1 then
		return false, "unsupported frame manifest schema"
	end
	if type(manifest.Revision) ~= "string" or manifest.Revision == "" or manifest.Revision ~= expectedRevision then
		return false, "frame revision mismatch"
	end
	local count, fps = manifest.FrameCount, manifest.FramesPerSecond
	if not finite(count) or count % 1 ~= 0 or count < 8 or count > 16 then
		return false, "frame count must be an integer from 8 to 16"
	end
	if not finite(fps) or fps <= 0 or fps > 30 then
		return false, "frame cadence must be finite and in (0, 30]"
	end
	if type(manifest.Frames) ~= "table" then return false, "missing frame list" end
	local entries = 0
	local seen: {[string]: boolean} = {}
	for index, uri in manifest.Frames do
		if not finite(index) or index % 1 ~= 0 or index < 1 or index > count then
			return false, "frame list must be a dense ordered array"
		end
		if type(uri) ~= "string" or not string.match(uri, "^rbxassetid://[1-9]%d*$") then
			return false, "invalid image asset ID at frame " .. tostring(index)
		end
		if seen[uri] then return false, "duplicate frame asset ID" end
		seen[uri] = true
		entries += 1
	end
	if entries ~= count then return false, "frame count does not match declared assets" end
	return true, "valid"
end

function Contract.FrameAt(t: number, fps: number, count: number): number
	assert(finite(t) and finite(fps) and fps > 0 and finite(count) and count > 0 and count % 1 == 0)
	return math.floor(t * fps) % count + 1
end

return table.freeze(Contract)
