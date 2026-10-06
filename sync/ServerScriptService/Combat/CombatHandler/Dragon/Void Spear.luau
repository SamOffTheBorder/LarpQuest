local VoidSpearServer = {}

local Players = game:GetService("Players")

local Animation = ""

local Mesh = Instance.new("Part")
Mesh.Shape = Enum.PartType.Block
Mesh.Anchored = true
Mesh.CanCollide = false
Mesh.Orientation = Vector3.new(0, 0, 90)
Mesh.Size = Vector3.new(20, 5, 20)
Mesh.Transparency = 0
Mesh.Material = Enum.Material.ForceField

local Properties = {}
Properties.category = "Dragon"
Properties.action = "VoidSpear"
Properties.state = "Zero"

local function DisableCollisions(Character, Target)
	for _, Part in Character:GetDescendants() do
		if Part:IsA("BasePart") then
			Part.CollisionGroup = "Entity"
		end
	end
	for _, Part in Target:GetDescendants() do
		if Part:IsA("BasePart") then
			Part.CollisionGroup = "Entity2"
		end
	end
	
	Character:SetAttribute("CutScene", true)
	Character.Humanoid.AutoRotate = false
	Target:SetAttribute("CutScene", true)
	Target.Humanoid.AutoRotate = false
end

function VoidSpearServer.Activation(Data)
	print("VOID SPEAR - Check 1")
	local properties = {
		whitelist = {Data.Character},
		range = 15,
		origin = Data.Character.HumanoidRootPart.CFrame,
		character = Data.Character,
		Width = 4,
		Height = 5,
		angle = 200
	}
	local Target = MagnitudeCheck.magnitudeCheck(properties)
	Target = Target[1]
	if not Target then return end
	DisableCollisions(Data.Character, Target)
	local a = Instance.new("BoolValue")
	a.Name = "CutScene"
	local b = Instance.new("BoolValue")
	b.Name = "CutScene"
	a.Parent = Data.Character.AliveData
	b.Parent = Target.AliveData
	game.Debris:AddItem(a, 10)
	game.Debris:AddItem(b, 10)
	--Target.HumanoidRootPart.CFrame = Data.Character.HumanoidRootPart.CFrame * CFrame.new(2, .6, 0)
	Target.HumanoidRootPart.CFrame = CFrame.lookAt(Data.Character.HumanoidRootPart.Position, Target.HumanoidRootPart.Position)
	--Target.HumanoidRootPart.CFrame = Data.Character.HumanoidRootPart.CFrame * CFrame.new(0, 0, 0)
	local UserAnimation = Data.Character.Humanoid.Animator:LoadAnimation(script.User)
	local TargetAnimation = Target.Humanoid.Animator:LoadAnimation(script.Target)
	UserAnimation:Play()
	TargetAnimation:Play()

	if Data.Character.Name == "Dragon God" then
		--teleportation
		local plr = Players:GetPlayerFromCharacter(Target)
		--game.ReplicatedStorage.Events.Cutscene:FireClient(plr, "VoidSpear", Data.Character.HumanoidRootPart)
		game.ReplicatedStorage.Events.ReplicatorHandler:FireClient(plr, Properties)
		--plr:Kick()
		task.wait(3)
		--game.ServerStorage.Requests.Cinematic:Fire("CinematicStart")
		--task.wait(10)
		TeleportationManager:Teleport(plr, plr.PlayerData_1.PlayerInfo.SelectedSlot.Value)
	else
		local p1 = Players:GetPlayerFromCharacter(Data.Character)
		local p2 = Players:GetPlayerFromCharacter(Target)
		if p2 then
			--game.ReplicatedStorage.Events.Cutscene:FireClient(p2, "VoidSpear", Data.Character.HumanoidRootPart)
			game.ReplicatedStorage.Events.ReplicatorHandler:FireClient(p2, Properties)
		end
		if p1 then
			--game.ReplicatedStorage.Events.Cutscene:FireClient(p1, "VoidSpear", Data.Character.HumanoidRootPart)
			game.ReplicatedStorage.Events.ReplicatorHandler:FireClient(p1, Properties)
		end
		task.wait(5)
		Target.Humanoid:TakeDamage(999)
	end
	
	return Data
end


return VoidSpearServer
