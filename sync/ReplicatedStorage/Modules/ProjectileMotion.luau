local RunService = game:GetService("RunService")

-- Shared gravity-arc raycast projectile stepper, used by both server hit
-- detection (Fireball/Waterball/...) and client VFX replication so the two
-- don't hand-roll the same Heartbeat/RenderStepped raycast loop per spell.
local ProjectileMotion = {}

export type ProjectileConfig = {
	StartPosition: Vector3,
	TargetPosition: Vector3,
	Speed: number,
	Gravity: number?, -- defaults to 40, matches Fireball/Waterball's existing arc feel
	MaxTime: number?, -- defaults to 4
	RaycastParams: RaycastParams,
	Heartbeat: boolean?, -- true = RunService.Heartbeat (server), false/nil = RenderStepped (client)
	OnStep: ((position: Vector3) -> ())?, -- called every tick with the new position, before a hit/timeout check
	OnHit: (raycastResult: RaycastResult) -> (),
	OnTimeout: (() -> ())?,
}

-- Fires OnHit(result) the tick a raycast connects, OnTimeout() if MaxTime
-- elapses first, OnStep(position) every tick in between. Returns the
-- RBXScriptConnection so a caller can Disconnect early (e.g. cutscene cancel).
function ProjectileMotion.Simulate(config: ProjectileConfig): RBXScriptConnection
	local gravity = config.Gravity or 40
	local maxTime = config.MaxTime or 4

	local position = config.StartPosition
	local velocity = (config.StartPosition - config.TargetPosition).Unit * -config.Speed
	local startTime = time()

	local heartbeatSignal = config.Heartbeat and RunService.Heartbeat or RunService.RenderStepped

	local connection
	connection = heartbeatSignal:Connect(function(dt)
		if time() - startTime > maxTime then
			connection:Disconnect()
			if config.OnTimeout then
				config.OnTimeout()
			end
			return
		end

		local step = velocity * dt - Vector3.new(0, gravity, 0) * dt * dt
		local result = workspace:Raycast(position, step, config.RaycastParams)
		if result then
			connection:Disconnect()
			config.OnHit(result)
			return
		end

		position += step
		velocity -= Vector3.new(0, gravity, 0) * dt
		if config.OnStep then
			config.OnStep(position)
		end
	end)

	return connection
end

return ProjectileMotion
