local IntitalStrikeServer = {}

local SS = game:GetService("ServerStorage")
local RS = game:GetService("ReplicatedStorage")

local Animation = ""

local Mesh = Instance.new("Part")
Mesh.Shape = Enum.PartType.Block
Mesh.Anchored = true
Mesh.CanCollide = false
Mesh.Orientation = Vector3.new(0, 0, 90)
Mesh.Size = Vector3.new(4, 5, 6)
Mesh.Transparency = 1
Mesh.Material = Enum.Material.ForceField

function IntitalStrikeServer.Activation(Data)
    local CharHumanoid = Data.Character:FindFirstChild("Humanoid")
    local CharHumanoidRootPart = Data.Character:FindFirstChild("HumanoidRootPart")
    if not CharHumanoid or not CharHumanoidRootPart then return end
    
    local Strike = CharHumanoid:LoadAnimation(RS.Animations.Melee.SwordGod["Initial Strike"])
    
    local checkForStun = false
    local StunSignal = Data.Character.AliveData.ChildAdded:Connect(function(ch)
        if ch.Name == "Stun" then
            checkForStun = true
        end
    end)
    
    Strike:Play()
    
    if checkForStun then Strike:Stop() end
    if not CharHumanoid or not CharHumanoidRootPart then return end

    local HitBox = {
        whitelist = {Data.Character},
        range = 20,
        origin = CharHumanoidRootPart.CFrame,
        character = Data.Character,
        Width = 3.5,
        Height = 4.5
    }
    
    local finalDamage = 20
    
    HitBox.damage = {
        action = "InitialStrike",
        category = "SwordGod",
        character = Data.Character,
        m1 = false,
        blockBreaker = true,
        parriable = true,
        damage = finalDamage
    }
    local t = MagnitudeCheck.magnitudeCheck(HitBox)
    StunSignal:Disconnect()
    
    local RollVelocity = Instance.new("BodyVelocity")
	RollVelocity.MaxForce = Vector3.new(10000000,0,10000000) --The bigger the value, the more likely it is to fling
	RollVelocity.P = 9e9
	RollVelocity.Parent = CharHumanoidRootPart
	
    local startTime = tick()
    repeat
        task.wait()
        local elapsed = tick() - startTime
        local currentSpeed = 160 * math.exp(-9 * elapsed) -- First number is the initial Speed, second number is how fast it slows down
        RollVelocity.Velocity = CharHumanoidRootPart.CFrame.LookVector * currentSpeed
    until not Strike.IsPlaying or tick() - startTime >= .75
    
    RollVelocity:Destroy()
    game.Debris:AddItem(Strike, 2)
    
    return Data
end

return IntitalStrikeServer

