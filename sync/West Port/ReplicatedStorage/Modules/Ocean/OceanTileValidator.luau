--!strict
-- Shared Studio readback/runtime admission checks. Never creates topology or
-- repairs an invalid template silently. Expected values match the v1 manifest.
local Config = require(script.Parent.OceanRendererConfig)
local Validator = {}
local EPSILON = 0.01

local function close(a: number, b: number): boolean
	return a == a and math.abs(a - b) <= EPSILON
end

function Validator.Validate(
	template: Instance?,
	expectedName: string?,
	expectedWidth: number?,
	expectedDepth: number?,
	expectedRevision: string?,
	expectedManifestSchemaVersion: number?
): (boolean, string, any?)
	if not template then
		return false, "template missing", nil
	end
	if not template:IsA("MeshPart") then
		return false, "template must be a MeshPart", nil
	end
	local name = expectedName or Config.Imported.TemplateName
	local width = expectedWidth or 100
	local depth = expectedDepth or width
	if template.Name ~= name then
		return false, "template name mismatch", nil
	end
	local expected = {
		OceanAssetRevision = expectedRevision or Config.Imported.ExpectedRevision,
		OceanManifestSchemaVersion = expectedManifestSchemaVersion or Config.Imported.ManifestSchemaVersion,
		OceanGridColumns = 6,
		OceanGridRows = 6,
		OceanTileWidth = width,
		OceanTileDepth = depth,
	}
	for key, value in expected do
		if template:GetAttribute(key) ~= value then
			return false, "metadata mismatch: " .. key, nil
		end
	end
	if not template.Anchored or template.CanCollide or template.CanTouch
		or template.CanQuery or template.CastShadow or not template.Archivable then
		return false, "template must be anchored, non-physical, shadowless and archivable", nil
	end
	if not close(template.Size.X, width) or not close(template.Size.Z, depth) then
		return false, string.format("template X/Z dimensions must be %.0f x %.0f studs", width, depth), nil
	end
	local byName: { [string]: Bone } = {}
	local count = 0
	for _, descendant in template:GetDescendants() do
		if descendant:IsA("Bone") then
			if descendant.Parent ~= template then
				return false, "nested bone: " .. descendant.Name, nil
			end
			if byName[descendant.Name] then
				return false, "duplicate bone: " .. descendant.Name, nil
			end
			byName[descendant.Name] = descendant
			count += 1
		elseif descendant:IsA("BasePart") or descendant:IsA("LuaSourceContainer")
			or descendant:IsA("AnimationController") then
			return false, "unexpected descendant: " .. descendant.ClassName, nil
		end
	end
	if count ~= 36 then
		return false, string.format("bone count %d, expected 36", count), nil
	end
	local bones = table.create(36)
	for index = 0, 35 do
		local name = "WaveBone_" .. index
		local bone = byName[name]
		if not bone then
			return false, "missing bone: " .. name, nil
		end
		-- FBX importer readback: both horizontal axes are reversed. Preserve
		-- the imported bind frames; moving/renaming bones would break skinning.
		local expectedPosition = Vector3.new(
			width / 2 - (index % 6) * width / 5,
			0,
			depth / 2 - math.floor(index / 6) * depth / 5
		)
		local delta = (bone.Position - expectedPosition).Magnitude
		if delta ~= delta or delta > EPSILON then
			return false, "rest position mismatch: " .. name, nil
		end
		if not bone.CFrame.Rotation:FuzzyEq(CFrame.identity, EPSILON) then
			return false, "rest rotation mismatch: " .. name, nil
		end
		if not bone.Transform:FuzzyEq(CFrame.identity, EPSILON) then
			return false, "non-flat bind pose: " .. name, nil
		end
		bones[index + 1] = { bone = bone, rest = bone.CFrame }
	end
	local readable, skinned = pcall(function()
		return template.HasSkinnedMesh
	end)
	if not readable then
		return false, "HasSkinnedMesh readback unavailable", nil
	end
	if not skinned then
		return false, "HasSkinnedMesh is false", nil
	end
	return true, "valid", {
		revision = expectedRevision or Config.Imported.ExpectedRevision,
		bones = bones,
		boneCount = count,
		sourceWidth = width,
		sourceDepth = depth,
	}
end

function Validator.Discover(
	storage: Instance,
	templateName: string?,
	folderName: string?,
	expectedWidth: number?,
	expectedDepth: number?,
	expectedRevision: string?,
	expectedManifestSchemaVersion: number?
): (MeshPart?, string, any?)
	local folder = storage:FindFirstChild(Config.Imported.AssetFolderName)
	if not folder or not folder:IsA("Folder") then
		return nil, "OceanAssets folder missing or wrong class", nil
	end
	if folderName and folderName ~= Config.Imported.AssetFolderName then
		folder = folder:FindFirstChild(folderName)
		if not folder or not folder:IsA("Folder") then
			return nil, "tier asset folder missing or wrong class: " .. folderName, nil
		end
	end
	local template = folder:FindFirstChild(templateName or Config.Imported.TemplateName)
	local ok, reason, result = Validator.Validate(template, templateName, expectedWidth, expectedDepth, expectedRevision, expectedManifestSchemaVersion)
	if not ok then
		return nil, reason, nil
	end
	return template :: MeshPart, reason, result
end

return Validator
