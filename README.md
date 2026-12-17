# DSH Native Multi-root Workspace — 1.0.0-beta.3

给 DeepSeek Harness（DSH）Desktop 增加**原生多根工作区**：一个工作区可以引用多个文件夹，模型、搜索、文件树都能一起访问，建好后还能增删文件夹。

> ⚠️ Beta，支持 **Windows + DSH Desktop 0.3.0-rc.2 / 0.3.0-rc.3**。
> 它包含一个对 DSH 本地 `app.asar` 的补丁，不是纯插件；安装前请读完本页。

> 📦 直接下载：[`dist/dsh-native-multiroot-1.0.0-beta.3.zip`](dist/dsh-native-multiroot-1.0.0-beta.3.zip)（校验文件在同目录）

## 它做什么

- 点官方「添加工作区」→ 弹窗里一次选多个文件夹（第一个是主根，其余写入 `roots`；**只是引用，不复制、不建 junction**）。
- 建好后左下角「管理已有工作区」可增删文件夹（主根不可移除）。
- 模型上下文能看到 `Workspace roots: [...]`。
- 搜索覆盖所有根；文件树里其他根以别名目录出现（`backend`，重名时 `common (dup-a)`）。
- 额外根可读写（含 Windows ACL 授权）。
- `/multiws-cd` 列出根；`/multiws-cd <根路径或文件夹名>` 切换当前工作目录。

## 环境要求

- Windows 10/11
- DeepSeek Harness **Desktop 0.3.0-rc.2 或 0.3.0-rc.3**（只支持这两版；安装器按 `app.asar` 原版哈希自动选择，其他版本会拒绝）
- DSH 自带 Python 3（安装脚本会自动找 `.dsh\dsh-runtimes\...\python.exe`；找不到时用 `DSH_PYTHON` 指定，或把 `python` 放进 PATH）
- 安装/卸载期间 DSH 必须完全退出

## 安装

1. 完全退出 DeepSeek Harness（托盘里也退出）。
2. 解压本目录到任意位置；安装器会把插件复制到 `<DSH_HOME>\plugins\dsh-native-multiroot` 后再注册，装完解压目录可以删掉。
3. 在本目录打开 PowerShell / cmd，运行：

   ```powershell
   .\install.ps1 install
   ```

   或双击 / 运行 `install.cmd install`。
4. 看到 `Done` 后重新打开 DSH。左侧「添加工作区」按钮就能选多个文件夹了。

安装器会做这些事：

- 校验 `resources\app.asar` 的原版哈希（`538CC0E2…`）；不匹配则拒绝并**不改任何文件**
- 在 `resources\app.asar.multiroot-orig` 保存原版备份
- 在本地临时目录运行 v1→v5 补丁并校验结果哈希（`3020E6C5…`），再替换 `app.asar`
- 把 `plugin/` 复制到 `<DSH_HOME>\plugins\dsh-native-multiroot`（稳定目录），再用 DSH 自带 CLI 装进 `desktop` profile：dependency + bundle（优先用 profile 原来的 pnpm store）

如果安装中断或想恢复，重新运行即可（已打补丁会跳过打补丁，只补装插件）。

### 常用参数

```powershell
.\install.ps1 status        # 看 app.asar 哈希/状态、备份、插件是否启用
.\install.ps1 uninstall     # 还原 app.asar 并从 profile bundles 移除插件
.\install.ps1 install -Asar "D:\...\app.asar" -Profile "C:\Users\me\.dsh\profiles\desktop"
.\install.ps1 install -SkipPlugin   # 只打 asar 补丁
.\install.ps1 install -Force        # 跳过“DSH 正在运行”检查（仅测试/高级用）
```

`status` 在 DSH 运行时也可以看。

## 卸载

1. 完全退出 DSH。
2. `.\\install.ps1 uninstall`

它会用 `app.asar.multiroot-orig` 还原官方 `app.asar`（校验备份哈希），并把 `@local/dsh-multi-workspace` 从 profile 的 `bundles` 移除。`node_modules` 里的插件文件可能残留，但不再启用；重启 DSH 即恢复单根。

## 注意 / 故障排查

- **DSH 升级会覆盖 `app.asar`**。升级前请先 `uninstall`；升级后这个 beta 不支持新版本（`status` 会显示 UNKNOWN）。可 `-Force` 前先确认你接受风险，不要乱覆盖未知版本。
- **如果 DSH 弹出“禁用第三方插件、备份 profile patch 并重启”的恢复提示：先不要点。** 这一步会把 `cordis.patch.yml` 重命名备份、清空第三方 bundles，导致模型/插件设置看起来“丢了”。遇到就先退出 DSH 告诉我们，或自己按下面方式恢复。
- 恢复被安全模式重置的配置（本机已发生过一次）：
  - `cordis.patch.yml` 旁边会有 `cordis.patch.yml.bak-*`（最新的是安全模式自动备份的，里面通常是完整原配置），把其中一个复制回 `cordis.patch.yml`；
  - 在 `profiles\\desktop\\package.json` 的 `dsh.profile.bundles` 里加回 `dsh-connect-workbuddy` 和 `@local/dsh-multi-workspace`（以及你原来启用的其他 bundle）；
  - 重启 DSH。凭据在 `.dsh\\.credentials.yaml` 不会被安全模式删除。
- `/multiws-cd` 依赖 Host 的 `workingDirectory.set`，只在同工作区的 roots 之间切换；切换后原主根变成别名。
- 已知限制：其他根是**别名目录**而不是平级顶层根；嵌套根会重复显示；git/变更面板等依赖单 cwd 的其他功能未逐一适配。
- 崩溃日志位置：`%APPDATA%\\@deepseek-ai\\dsh-desktop\\logs\\crash-*.log`。

## 目录结构

```
dsh-native-multiroot-1.0.0-beta.3/
  install.ps1 / install.cmd        入口
  plugin/                          插件（Host + Client）
  patcher/
    apply.py                        安装/卸载/状态
    manifest.json                   目标版本与哈希
    patch_v1.py .. patch_v5.py     补丁变换（本地执行）
    asar_tools.py                   asar 重打包
  README.md  CHANGELOG.md  LICENSE
```

不随包分发 DSH 本体或任何修改过的 `app.asar`；补丁由安装器在用户自己的 DSH 安装上生成。

## 许可

MIT（见 LICENSE）。这是非官方社区修改，与 DeepSeek 官方无关。
