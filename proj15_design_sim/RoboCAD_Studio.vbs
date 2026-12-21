Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
pythonw = baseDir & "\engines\.venv\Scripts\pythonw.exe"
If Not fso.FileExists(pythonw) Then
    pythonw = baseDir & "\engines\.venv\Scripts\python.exe"
End If
appScript = baseDir & "\desktop_app.py"
shell.CurrentDirectory = baseDir
shell.Run Chr(34) & pythonw & Chr(34) & " " & Chr(34) & appScript & Chr(34), 0, False
