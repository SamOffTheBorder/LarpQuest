local ReplicatedStorage = game:GetService("ReplicatedStorage")

local TEMPLATE_ROOT = ReplicatedStorage.Assets.Magic.Earth.EarthFortressWall
local VARIANT_NAMES = {
	"B0_V3_base",
	"B1_V3_bigger",
	"B2_V3_deeper",
	"B3_V3_elbow",
	"B4_V3_calmer",
	"B5_V3_thickbr",
}

local EarthFortressVFX = {}

local columns = {}
for _, variantName in ipairs(VARIANT_NAMES) do
	local variant = TEMPLATE_ROOT:FindFirstChild(variantName)
	if variant then
		for _, half in ipairs({"C1", "C2"}) do
			table.insert(columns, {
				R1 = variant:FindFirstChild(variantName .. "_R1" .. half),
				R2 = variant:FindFirstChild(variantName .. "_R2" .. half),
			})
		end
	end
end

-- `columnCenter` is the column's GROUND-LEVEL point (row 1's bottom face),
-- not its center -- rows stack upward from there so the wall's visible base
-- sits flush with the ground instead of being sunk half a row's height into
-- it.
function EarthFortressVFX.cloneColumn(columnCenter, facingDirection, panelWidth, rowHeight)
	local template = columns[math.random(1, #columns)]
	local rowParts = {}

	for rowIndex, key in ipairs({"R1", "R2"}) do
		local source = template[key]
		local clone = source:Clone()

		clone.Size = Vector3.new(panelWidth, rowHeight, clone.Size.Z)

		local panelCenter = columnCenter + Vector3.new(0, (rowIndex - 1) * rowHeight, 0)
		clone.CFrame = CFrame.lookAt(panelCenter, panelCenter + facingDirection)
		clone.Anchored = true

		rowParts[rowIndex] = clone
	end

	return rowParts
end

return EarthFortressVFX
