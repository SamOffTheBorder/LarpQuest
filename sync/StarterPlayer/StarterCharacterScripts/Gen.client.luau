local player = game.Players.LocalPlayer
local Character = player.Character

Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.FallingDown, false)
--Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
Character.Humanoid:SetStateEnabled(Enum.HumanoidStateType.Physics, false)