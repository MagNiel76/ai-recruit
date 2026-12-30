!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfSilent silentUninstall
      MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON1 "是否保留 AI Recruit 的用户数据？$\r$\n$\r$\n选择“是”：保留本地数据库、简历、账号、备份和日志，重新安装后可继续使用。$\r$\n选择“否”：删除本机 AI Recruit 的全部用户数据，且无法恢复。$\r$\n$\r$\n你主动保存到其他位置的备份文件不会被删除。" IDYES doneData IDNO deleteData
    deleteData:
      RMDir /r "$LOCALAPPDATA\AI Recruit"
      Goto doneData
    silentUninstall:
      ${GetParameters} $R0
      ${GetOptions} $R0 "--delete-app-data" $R1
      ${ifNot} ${Errors}
        RMDir /r "$LOCALAPPDATA\AI Recruit"
      ${endIf}
    doneData:
  ${endIf}
!macroend
