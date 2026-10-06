-- Gradually regenerates the Humanoid's Health over time.

local REGEN_RATE = 0 -- Regenerate this fraction of MaxHealth per second. original value: 1/100
local REGEN_STEP = 0 -- Wait this long between each regeneration step. original value: 1

--------------------------------------------------------------------------------

local Character = script.Parent
local Humanoid = Character:WaitForChild'Humanoid'

--------------------------------------------------------------------------------

while true do
	while Humanoid.Health < Humanoid.MaxHealth and not Character.AliveData.Dying.Value do
		task.wait(2)
		Humanoid.Health += (Humanoid.MaxHealth * .0125)
	end
	Humanoid.HealthChanged:Wait()
end
