' Launches start-server.cmd with no window.
'
' A cmd.exe action run straight from Task Scheduler is handed a console, which Windows
' Terminal adopts as a tab in whatever window is already open; closing that tab sends Ctrl+C
' and kills the server. That happened three times over two weeks. WshShell.Run with
' intWindowStyle 0 starts it hidden instead, so no tab ever appears.
'
' S4U ("run whether the user is logged on or not") would avoid a console entirely, but
' registering it is denied without administrator rights, and the install stays non-elevated.
Set fso = CreateObject("Scripting.FileSystemObject")
scripts = fso.GetParentFolderName(WScript.ScriptFullName)

Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = fso.GetParentFolderName(scripts)
sh.Run """" & scripts & "\start-server.cmd""", 0, False
