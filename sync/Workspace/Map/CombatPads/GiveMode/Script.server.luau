local ServerSettings = require(game:GetService("ServerScriptService").Server.ServerSettings)

local part = script.Parent

-- Gate read at touch time, not cached at require time: the host can flip
-- CombatPads mid-match from the host panel and the pads must respect it
-- immediately without a server restart.
part.Touched:Connect(function(hit)
	if not ServerSettings.CombatPadsEnabled then return end

	local player = game.Players:GetPlayerFromCharacter(hit.Parent)
	if player then
		player.PlayerData.PlayerInfo.ModeBar.Value = 451
	end
end)
