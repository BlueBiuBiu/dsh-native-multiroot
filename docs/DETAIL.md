# 工作区项目组（Workspace Project Groups）— 纯插件版 v2

一个 DSH 工作区可以包含**一组互相关联的项目文件夹**（例如同一系统的前端和后端）。

- **模型**能看到同组的全部项目及其路径，知道它们属于同一个工作区/同一套系统；
- **文件树和搜索**一次只显示**当前激活的项目**（会话的 cwd），不再出现别名目录；
- 通过 `/multiws-cd <路径或项目名>` 切换当前项目，切换后文件树、搜索、终端 cwd 都跟着走。

> 本版本是**纯插件**：不改 `app.asar`、不依赖补丁，可直接用于 DSH 0.3.x（rc.2 / rc.3 已验证；engines 声明 `>=0.3.0-rc.2 <0.4.0-0`）。

## 使用

1. 点左侧栏官方「添加工作区」按钮。
2. 在弹窗里依次添加同一工作区的项目文件夹（第一个是主项目 / 工作区路径），填名称，点「创建工作区」。
3. 想查看/编辑已有工作区的项目组：再点「添加工作区」→ 左下角「管理已有工作区」→ 选择工作区 → 增删项目 → 保存。
4. 在会话里切换项目：`/multiws-cd`（不带参数列出全部项目及当前项目）；`/multiws-cd backend` 或 `/multiws-cd <绝对路径>`。

## 内部行为

- 项目组保存在 `$DSH_HOME/storages/multiroot-projects.json`（`workspaceId → projects`）；不修改 DSH 的 workspace 记录。
- 首次加载会把旧版多根补丁留在 `workspace.json` 里的 `roots` 自动迁移为项目组。
- 工作区的官方 `path` 永远是主项目，不能从组里移除。
- 切换项目调用官方 `workingDirectory.set(agent, path)`。
- 对其他项目：通过官方 `sandboxPolicy.registerWritableRoot(session, path)` 登记为可写；模型用绝对路径读取。
- 模型上下文（`multiws:workspace-projects`）列出项目组的全部项目、当前激活项目，并提示可用 `/multiws-cd` 切换。
- 客户端通过插件自己的 HTTP 路由 `/plugins/dsh-multi-workspace/api`（同源、需登录）读写项目组；不读写宿主存储文件。

## 限制

- 文件树/搜索同一时间只显示当前激活项目；搜索不会跨项目合并（模型仍可以用绝对路径访问其他项目）。
- 切换 cwd 后会话仍属于同一个官方工作区，但其他按单 cwd 工作的功能（部分面板）会跟随当前项目，不会同时显示多个项目。
- 在沙箱 `workspace-write` 模式下，其他项目通过 `registerWritableRoot` 取得**文件工具**的可写授权；受限终端进程是否可写其他项目未验证（`danger-full-access` 下无影响）。
- 旧的多根 `app.asar` 补丁与插件 v1 已弃用；本插件 v2 不需要它。
