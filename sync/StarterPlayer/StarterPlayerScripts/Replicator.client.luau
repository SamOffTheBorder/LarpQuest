local RS = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")

local Events = RS:WaitForChild("Events")
local ReplicatorClient = Events.ReplicatorClient
local ReplicatorServer = Events.ReplicatorServer

local Effects = {}

for i, ModuleFolder in pairs(script:GetChildren()) do --Loading all the modules
	for j, Module in pairs(ModuleFolder:GetChildren()) do
		Effects[Module.Name] = require(Module)
		Module:Destroy()
	end
	ModuleFolder:Destroy()
end


--Set/Class is just the name of the module script
--Skill/Effect is name of the function being ran in the module script

ReplicatorClient.OnClientEvent:Connect(function(Set : "Name of Module Script", Action : "Function of Module Script", Data : "Data of Module Script")
	--print("Replicator. SET: ", Set, " Acton: ", Action, " DATA: ", Data)
	--print("SET: ", Set)
	--print("ACTION: ", Action)
	--print("DATA: ", Data)
	Effects[Set] [Action] (Data)
end)

ReplicatorServer.OnClientInvoke = function(Set : "Name of Module Script", Action : "Function of Module Script", Data : "Data of Module Script")
	Effects[Set] [Action] (Data)
end

--ReplicatorHandler.OnClientEvent:Connect(function(Properties) --TagHandler
--	--print(Properties)
--	--print(Effects)
--	--print(Effects[Properties.category])
--	--print(Effects[Properties.category][Properties.action])
--	Effects[Properties.category] [Properties.action] (Properties)
--	Effects["Default"] [Properties.state] (Properties)
--end)

--Cutscene Stuff