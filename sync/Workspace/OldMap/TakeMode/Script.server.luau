local part = script.Parent

part.Touched:Connect(function(part)
	local player = game.Players:GetPlayerFromCharacter(part.Parent)
	if player then
		player.PlayerData.PlayerInfo.ModeBar.Value = 1
	end
end)