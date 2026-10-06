local part = script.Parent

part.Touched:Connect(function(part)
	local player = game.Players:GetPlayerFromCharacter(part.Parent)
	if player then
		player.PlayerData.PlayerInfo.ModeBar.Value = 451
	end
end)