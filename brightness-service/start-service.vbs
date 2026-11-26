Option Explicit

Dim shell, files, directory, nodePath
Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
directory = files.GetParentFolderName(WScript.ScriptFullName)
nodePath = "node.exe"
If WScript.Arguments.Count > 0 Then nodePath = WScript.Arguments(0)

shell.CurrentDirectory = directory
shell.Run """" & nodePath & """ """ & files.BuildPath(directory, "server.js") & """", 0, False
