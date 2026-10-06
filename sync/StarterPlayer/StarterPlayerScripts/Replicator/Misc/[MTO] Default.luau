local DefaultModule = {}

local RS = game:GetService("ReplicatedStorage")
local TS = game:GetService("TweenService")

local CraterPieces = 16

function DefaultModule.Crater(Rotation, Radius, Result)
	for i = 0, CraterPieces - 1 do
		local part = Instance.new("Part", workspace.FX)
		part.Size = Vector3.new((2 * math.pi * Radius)/CraterPieces, math.random(Radius * .1 * 10, Radius * .3 * 10)/10, math.random(Radius *.1 *10, Radius *.3 * 10)/10)
		part.Anchored = true
		part.CFrame = CFrame.new(Result.Position, Result.Position + Result.Normal)
		part.CFrame = part.CFrame * CFrame.Angles(math.rad(90), math.rad((i-1) * 360/CraterPieces), 0) * CFrame.new(0, 0, -Radius) * CFrame.Angles(math.rad(Rotation), 0, 0)
		part.CanQuery = false
		part.CanCollide = false
		part.CanTouch = false

		local NParams = RaycastParams.new()
		NParams.FilterType = Enum.RaycastFilterType.Include
		NParams.FilterDescendantsInstances = {workspace.Map, workspace.Terrain}

		local Detect = workspace:Raycast(part.Position + Result.Normal * 4, Result.Normal * -5, NParams)
		if Detect then
			part.Position = Detect.Position
			part.Material = Detect.Material
			part.Color = Detect.Instance.Color
			part.Position += Result.Normal * -4
			TS:Create(part, TweenInfo.new(.2, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out, 0, false, 0), {Position = part.Position + Result.Normal * 4}):Play()

			task.spawn(function()
				game.Debris:AddItem(part, 4)
				task.wait(2)
				TS:Create(part, TweenInfo.new(1, Enum.EasingStyle.Cubic, Enum.EasingDirection.Out, 0, false, 0), {Position = part.Position + Result.Normal * -8}):Play()
			end)
		else
			part:Destroy()
		end

	end
end

return DefaultModule
