# 原生多根工作区（DSH Native Multi-root Workspace）— Beta

把 DSH 的工作区扩展为**原生多根**：一个工作区 = 一个主根 `path` + 额外的 `roots` 列表。
这些文件夹只是**被引用**，不会复制，也不会建立 junction。

> 需要配套的 `app.asar` 补丁（仅 DSH Desktop 0.3.0-rc.2 / Windows）。
> 只装插件是不生效的；请用发行包里的 `install.ps1 install`（见发行包 README）。

## 使用

1. 点左侧栏官方「添加工作区」按钮。
2. 在弹出的「新建工作区」里点「点击添加文件夹」，可添加多个文件夹（第一个是主根）。
3. 填写工作区名称，点「创建工作区」。
4. 建好后要增删文件夹：再点「添加工作区」→ 左下角「管理已有工作区」→ 选择工作区 → 增删 → 「保存修改」。
5. 在对话里切换当前根：`/multiws-cd`（不带参数列出所有根及当前根）；`/multiws-cd <根路径或文件夹名>`。

## 行为

- 模型上下文里会出现 `Workspace roots: [...]`，列出该工作区所有根。
- 文件树：当前根下面会出现其他根的“别名目录”（如 `backend`）；重名时会带父目录名区分（`common (dup-a)`）。
- 搜索覆盖全部根；其他根的结果以别名开头（如 `backend/main.go`）。
- 额外根加入可写范围（Windows ACL 也授权）。
- `workspaceFiles.read/readBytes/stat/list/changes` 都接受别名路径并映射到真实目录。

## 限制与注意

- 仅支持 **Windows + DSH Desktop 0.3.0-rc.2**；其他版本会被安装器拒绝。
- DSH 升级会覆盖 `app.asar`；升级后需重新打补丁或回滚。
- 文件树里其他根仍是别名目录，不是平级顶层根；嵌套根会重复显示。
- 终端 cwd 默认仍是主根；用 `/multiws-cd` 切换，或使用绝对路径。
- 这是 beta：崩溃/升级风险需自行评估；出现异常先运行 `install.ps1 uninstall` 还原。
