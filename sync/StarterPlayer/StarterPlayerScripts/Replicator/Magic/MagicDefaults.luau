local TS = game:GetService("TweenService")
local RunService = game:GetService("RunService")

local cam = game.Workspace.Camera
local FOVChecker

local SFX = {
	Damage = {"rbxassetid://129261193241256", "rbxassetid://113201578444282"},
	Block = "rbxassetid://80154181173931",
	BlockBreaker = "rbxassetid://18879924932",
	Parry = "rbxassetid://15817917163",
}

local MagicModule = {}

local activeIKControls = {}
local activeAimTargets = {}
local activeAimDirections = {}
local activeSmoothedDirs = {}
local activeHeartbeatConns = {}
local castTokens = {}
local castTweens = {}
local remoteAimLoopActive = false

function MagicModule.Cast(Properties)
	if Properties.active then
		local castLight : PointLight = Properties.character:FindFirstChild(Properties.WeaponModelName, true):FindFirstChild("CastLight", true)
		if castLight then
			local Gem : MeshPart = castLight.Parent
			local alreadyActive = castLight.Enabled

			local token = (castTokens[castLight] or 0) + 1
			castTokens[castLight] = token

			if not alreadyActive then
				castLight.Enabled = true
				castLight.Brightness = 0
				castLight.Range = 0

				TS:create(castLight, TweenInfo.new(1, Enum.EasingStyle.Bounce, Enum.EasingDirection.InOut), {Brightness = 10, Range = 14}):Play()

				if Gem:FindFirstChild("NeonInner") then Gem.NeonInner.Transparency = 0 end
				if Gem:FindFirstChild("Inner") then Gem.Inner.Transparency = 1 end

				task.wait(1)
				if castTokens[castLight] ~= token then return end

				-- Chaotic phase
				local chaoticTween = TS:create(castLight, TweenInfo.new(.3, Enum.EasingStyle.Back, Enum.EasingDirection.InOut, -1, true), {Brightness = 4, Range = 6})
				castTweens[castLight] = chaoticTween
				chaoticTween:Play()
				task.wait(1.5)

				if castTokens[castLight] ~= token then
					chaoticTween:Cancel()
					return
				end

				-- Stabilize
				chaoticTween:Cancel()
				TS:create(castLight, TweenInfo.new(.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {Brightness = 8, Range = 6}):Play()
				task.wait(.5)
				if castTokens[castLight] ~= token then return end

				local stableTween = TS:create(castLight, TweenInfo.new(1.5, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {Brightness = 8, Range = 6})
				castTweens[castLight] = stableTween
				stableTween:Play()
			end

			task.wait(5)

			if castTokens[castLight] ~= token then return end

			if castTweens[castLight] then
				castTweens[castLight]:Cancel()
				castTweens[castLight] = nil
			end

			local fadeTween = TS:create(castLight, TweenInfo.new(.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {Brightness = 0, Range = 0})
			fadeTween:Play()
			fadeTween.Completed:Connect(function()
				castLight.Enabled = false
				Gem.NeonInner.Transparency = 1
				Gem.Inner.Transparency = 0
				castTokens[castLight] = nil
			end)
		end
	else
		local castLight : PointLight = Properties.character:FindFirstChild(Properties.WeaponModelName, true):FindFirstChild("CastLight", true)
		if castLight then
			local Gem = castLight.Parent
			if castTweens[castLight] then
				castTweens[castLight]:Cancel()
				castTweens[castLight] = nil
			end
			castTokens[castLight] = nil
			castLight.Enabled = false
			Gem.NeonInner.Transparency = 1
			Gem.Inner.Transparency = 0
		end
	end
end

function MagicModule.Damage(Properties)

end

function MagicModule.Block(Properties)

end

function MagicModule.Parry(Properties)

end

local function updateAimLoop()
	if remoteAimLoopActive then return end
	remoteAimLoopActive = true
	RunService:BindToRenderStep("RemoteAimUpdate", Enum.RenderPriority.Character.Value + 1, function()
		local anyActive = false
		for enemyChar, aimTarget in pairs(activeAimTargets) do
			if aimTarget and aimTarget.Parent then
				anyActive = true
				local targetDir = activeAimDirections[enemyChar]
				if targetDir then
					if not activeSmoothedDirs[enemyChar] then activeSmoothedDirs[enemyChar] = targetDir end
					local smoothed = activeSmoothedDirs[enemyChar]:Lerp(targetDir, 0.15)
					if smoothed.Magnitude > 0.001 then smoothed = smoothed.Unit end
					activeSmoothedDirs[enemyChar] = smoothed

					local upperTorso = enemyChar:FindFirstChild("UpperTorso")
					local shoulderPos = upperTorso and (upperTorso.CFrame * CFrame.new(0.75, 0.5, 0)).Position or enemyChar.HumanoidRootPart.Position
					aimTarget.Position = shoulderPos + smoothed * 1000 - Vector3.new(0, 1, 0)
				end
			end
		end
		if not anyActive then
			remoteAimLoopActive = false
			RunService:UnbindFromRenderStep("RemoteAimUpdate")
		end
	end)
end

function MagicModule.StartAiming(Properties)
	local enemyChar = Properties.Character
	local targetPos = Properties.TargetPosition

	if not enemyChar or enemyChar == game.Players.LocalPlayer.Character or not targetPos then return end

	local humanoid = enemyChar:FindFirstChildOfClass("Humanoid")
	if not humanoid then return end

	local upperTorso = enemyChar:FindFirstChild("UpperTorso")
	local shoulderPos = upperTorso and (upperTorso.CFrame * CFrame.new(0.75, 0.5, 0)).Position or enemyChar.HumanoidRootPart.Position
	activeAimDirections[enemyChar] = (targetPos - shoulderPos).Unit

	if not activeIKControls[enemyChar] then
		local aimTarget = Instance.new("Part")
		aimTarget.Name = "RightArmAimTarget"
		aimTarget.Anchored = true
		aimTarget.CanCollide = false
		aimTarget.CanTouch = false
		aimTarget.CanQuery = false
		aimTarget.Massless = true
		aimTarget.Size = Vector3.new(0.1, 0.1, 0.1)
		aimTarget.Transparency = 1
		aimTarget.Position = shoulderPos + activeAimDirections[enemyChar] * 1000 - Vector3.new(0, 1, 0)
		aimTarget.Parent = workspace

		local rua = enemyChar:FindFirstChild("RightUpperArm")
		local rla = enemyChar:FindFirstChild("RightLowerArm")
		local armExtLocal = rua.CFrame:VectorToObjectSpace(
			(rla.Position - rua.Position).Unit)
		local lookFrom = Vector3.new(0, 0, -1)
		local offsetCross = lookFrom:Cross(armExtLocal)
		local endOffset
		if offsetCross.Magnitude < 0.001 then
			endOffset = (lookFrom:Dot(armExtLocal) > 0) and CFrame.new() or CFrame.Angles(math.pi, 0, 0)
		else
			endOffset = CFrame.fromAxisAngle(offsetCross.Unit, math.acos(math.clamp(lookFrom:Dot(armExtLocal), -1, 1)))
		end

		local ikControl = Instance.new("IKControl")
		ikControl.Name = "RightArmAim"
		ikControl.Type = Enum.IKControlType.LookAt
		ikControl.ChainRoot = rua
		ikControl.EndEffector = rua
		ikControl.EndEffectorOffset = endOffset
		ikControl.Target = aimTarget
		ikControl.SmoothTime = 0.025
		ikControl.Weight = 1
		ikControl.Parent = humanoid

		activeIKControls[enemyChar] = ikControl
		activeAimTargets[enemyChar] = aimTarget

		updateAimLoop()
	end
end

function MagicModule.StopAiming(Properties)
	local enemyChar = Properties.Character
	if not enemyChar then return end

	activeAimDirections[enemyChar] = nil
	activeSmoothedDirs[enemyChar] = nil
	if activeHeartbeatConns[enemyChar] then
		activeHeartbeatConns[enemyChar]:Disconnect()
		activeHeartbeatConns[enemyChar] = nil
	end

	if activeIKControls[enemyChar] then
		activeIKControls[enemyChar]:Destroy()
		activeIKControls[enemyChar] = nil
	end
	if activeAimTargets[enemyChar] then
		activeAimTargets[enemyChar]:Destroy()
		activeAimTargets[enemyChar] = nil
	end
end

return MagicModule
