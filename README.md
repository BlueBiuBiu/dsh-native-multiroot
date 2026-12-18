# DSH 工作区项目组（Workspace Project Groups）

给 DeepSeek Harness 的工作区加上“**一组相关项目**”：比如同一系统的前端和后端。

- **模型**能看到同组的全部项目及路径，知道它们属于同一个工作区，可以用绝对路径跨项目读取；
- **文件树和搜索**一次只显示**当前激活的项目**（会话的 cwd），不再把所有文件夹混在一棵树里；
- 文件页工具条里的**项目下拉**可随时切换当前项目；切换后文件树、搜索、终端 cwd 一起跟着走。

**纯插件**：不修改 `app.asar`，不再需要按 DSH 版本打补丁。适用于 DSH Desktop 0.3.x（`engines.dsh: >=0.3.0-rc.2 <0.4.0-0`，在 0.3.0-rc.3 上验证）。

> ⚠️ 早期 1.x 是“改 app.asar 的原生多根补丁”版，已废弃（相关 tag 仍在历史中）。2.0 是重写后的纯插件，安装前请确认 `app.asar` 是官方原版（即从未装过 1.x 补丁，或已回滚）。安装本插件不会动 `app.asar`。

## 功能

- 点官方「添加工作区」→ 弹窗里选择同一工作区的多个项目文件夹（第一个是主项目，即工作区的 `path`）、填名称；也可「管理已有工作区」增删项目组。
- 同一个工作区可以只有 1 个项目（等同官方单目录），也可以有多个。
- 模型上下文注入 `Workspace projects`：列出项目组的全部项目、当前激活项目，并提示可用 `/multiws-cd` 切换。
- `工作区项目组` 存在 `$DSH_HOME/storages/multiroot-projects.json`；首次加载会把旧版补丁留在 `workspace.json` 里的 `roots` 自动迁移成项目组。
- 文件页工具条里的项目下拉：只显示当前项目组成员；选择另一个项目就切换。
- `/multiws-cd`：不带参数列出项目组和当前项目；`/multiws-cd <项目名或绝对路径>` 切换。

## 安装

环境：Windows + DeepSeek Harness Desktop 0.3.x；需要 Python 3（安装脚本会自动找 DSH 自带 Python）。

1. 完全退出 DSH。
2. 解压 `dist/dsh-native-multiroot-2.0.0-beta.1.zip`。
3. 在解压目录运行：

   ```powershell
   .\install.ps1 install
   ```

   或 `install.cmd install`。
4. 看到 `Done` 后重新打开 DSH。在某个已有工作区的「文件」页应能看到项目下拉；要新建项目组就点官方「添加工作区」。

安装器会：

- 把插件文件复制到 `<DSH_HOME>\plugins\dsh-native-multiroot`（`DSH_HOME` 默认 `~\.dsh`）
- 在 `profiles\desktop\package.json` 的 `dependencies` 写入 `link:`，并把 `@local/dsh-multi-workspace` 加进 `dsh.profile.bundles`
- 在 profile 的 `node_modules\@local\dsh-multi-workspace` 建链接（目录联接/junction）

`status` / `uninstall`：

```powershell
.\install.ps1 status
.\install.ps1 uninstall
.\install.ps1 install -ProfileDir "C:\Users\me\.dsh\profiles\desktop"
```

**卸载**会从 bundles 里移除 `@local/dsh-multi-workspace`（保留已复制的插件文件和项目组数据，重新 install 可恢复）。重启 DSH 后该插件不再加载。

> 为什么不能直接 `dsh plugin --profile desktop add`？DSH 的 desktop profile 被 Electron 应用独占，CLI 会拒绝（`profile "desktop" is managed exclusively by the Electron application`）。纯插件版安装器只修改 profile 的包清单与链接，不碰 `app.asar`。

## 与旧 1.x 的关系

- 1.x 修改 `app.asar` 的 workspace 数据模型、`workspaceFiles` 搜索/文件树、sandbox policy 等，实现“多个根同时显示/搜索”；它按 DSH 版本打补丁（`v1.0.0-beta.*` tag 可查），升级或重启时有稳定性问题，已弃用。
- 2.0 只使用官方插件扩展点：`workingDirectory.set`、`sandboxPolicy.registerWritableRoot`、`systemPrompt.context`、Slots；不再要求特定 `app.asar` 哈希。
- 如果之前装过 1.x 补丁：请先从旧版 release 的 `patcher` 回滚/恢复官方 `app.asar` 再装 2.0；`storages/multiroot-projects.json` 迁移会读取旧 workspace.json 的 `roots`。

## 已知限制

- 文件树与工作区搜索**只覆盖当前激活项目**，不会同时搜全部项目（模型仍能用绝对路径看其他项目）。
- 切换项目会改变会话 cwd；其他按单 cwd 的功能会跟随当前项目。
- `workspace-write` 沙箱下，其他项目通过官方 `registerWritableRoot` 登记**文件工具**可写；受限终端进程是否可写其他项目未验证（`danger-full-access` 下不受影响）。
- DSH 0.4+ 尚未验证；engines 目前只开放 `<0.4.0-0`。
- 项目组数据在 DSH 主目录的 storages 下；删除/重建工作区后旧组可能成为孤儿（暂不自动清理）。

## 开发

```
package.json       插件包清单（根目录即插件包）
index.js           Host 插件：项目组存储、命令、上下文、HTTP API、registerWritableRoot
client.js          Client 插件：新建/管理弹窗、文件树项目下拉
cordis.patch.yml   bundle patch
locale/ docs/ icon.svg
installer/install.py  install.ps1 / install.cmd 的 Python 实现
docs/DETAIL.md      详细说明
```

## 许可

MIT（见 LICENSE）。非官方社区插件，与 DeepSeek 官方无关。
