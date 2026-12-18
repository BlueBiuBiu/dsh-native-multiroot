window.__ModuleLoader__.load({
  id: '@local/dsh-multi-workspace',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback, useRef } = React;

    const NS = 'multiWorkspace';

    const dict = {
      zh: {
        title: '新建工作区',
        manageTitle: '管理工作区',
        foldersLabel: '添加同一工作区的项目文件夹（第一个为主项目）',
        addFolder: '点击添加文件夹',
        picking: '选择中…',
        folderName: '文件夹名称',
        remove: '移除',
        workspaceName: '工作区名称',
        workspaceNameHint: '例如：我的全栈项目',
        needName: '请填写工作区名称',
        needFolders: '请至少添加一个文件夹',
        cancel: '取消',
        create: '创建工作区',
        creating: '创建中…',
        close: '关闭',
        noSession: '当前会话尚未就绪，请稍后重试',
        noCommand: '宿主未提供 /multiws 命令，请确认插件已正确安装',
        linkFailed: '文件夹链接创建失败',
        verifyFailed: '无法验证工作区目录',
        duplicateFolder: '不要重复添加同一个文件夹',
        createTimeout: '创建超时：工作区没有出现在列表中，请查看会话日志里的 /multiws 错误',
        rootsMissing: '工作区只登记了部分文件夹（可能 DSH 本体还没应用原生多根补丁）',
        manageEntry: '管理已有工作区',
        manageBack: '返回新建',
        manageSelect: '选择工作区',
        manageRoots: '工作区文件夹',
        manageHint: '这些项目属于同一个工作区。文件树和搜索只显示当前激活的项目；模型能看到同组的全部项目。',
        manageSave: '保存修改',
        saving: '保存中…',
        manageNoWorkspaces: '当前没有可管理的工作区',
        primaryTag: '主项目',
        primaryRequired: '主项目不能移除',
        switchProject: '切换项目',
        switchProjectTitle: '切换当前工作区的项目（文件树与搜索跟随切换）',
        saveTimeout: '保存超时：工作区文件夹没有更新',
        noRemoveCommand: '宿主未提供 /multiws-remove-root 命令',
      },
      en: {
        title: 'New workspace',
        manageTitle: 'Manage workspace',
        foldersLabel: 'Add project folders of the same workspace (first is the primary project)',
        addFolder: 'Click to add a folder',
        picking: 'Picking…',
        folderName: 'Folder name',
        remove: 'Remove',
        workspaceName: 'Workspace name',
        workspaceNameHint: 'e.g. My full-stack project',
        needName: 'Please enter a workspace name',
        needFolders: 'Please add at least one folder',
        cancel: 'Cancel',
        create: 'Create workspace',
        creating: 'Creating…',
        close: 'Close',
        noSession: 'The current session is not ready yet, please retry',
        noCommand: 'Host has no /multiws command; check that the plugin is installed',
        linkFailed: 'Failed to link folders',
        verifyFailed: 'Could not verify the workspace directory',
        duplicateFolder: 'Do not add the same folder twice',
        createTimeout: 'Timed out waiting for the workspace to appear; check the /multiws error in the session log',
        rootsMissing: 'The workspace only registered some folders (the native multi-root patch may not be active)',
        manageEntry: 'Manage existing workspace',
        manageBack: 'Back to create',
        manageSelect: 'Workspace',
        manageRoots: 'Workspace folders',
        manageHint: 'These projects belong to one workspace. File tree and search show only the active project; the model sees all projects in the group.',
        manageSave: 'Save changes',
        saving: 'Saving…',
        manageNoWorkspaces: 'No workspace to manage',
        primaryTag: 'Primary',
        primaryRequired: 'The primary project cannot be removed',
        switchProject: 'Switch project',
        switchProjectTitle: 'Switch the active project of this workspace (file tree and search follow it)',
        saveTimeout: 'Timed out saving workspace folders',
        noRemoveCommand: 'Host has no /multiws-remove-root command',
      },
    };
    dict.ja = dict.en; dict.es = dict.en; dict.fr = dict.en; dict.de = dict.en; dict.ru = dict.en; dict.pt = dict.en;

    // Measured from the shipped Modal.module.css and Button.module.css so the
    // dialog matches the official DSH dialogs (radius, elevation, type scale,
    // paddings, button heights and hover states).
    const CSS = `
.mw-overlay{position:fixed;inset:0;z-index:1000;padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px;display:flex;justify-content:center;align-items:center;pointer-events:auto;font-family:inherit}
.mw-mask{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;backdrop-filter:var(--dsw-mask-blur);background:var(--dsw-alias-bg-mask-1);animation:mw-fade var(--ds-transition-duration) var(--ds-ease-in-out);pointer-events:none}
.mw-dialog{box-sizing:border-box;position:relative;z-index:1;display:flex;flex-direction:column;width:min(480px,100%);max-height:100%;overflow:hidden;padding-bottom:24px;border:0;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent);animation:mw-fade var(--ds-transition-duration) var(--ds-ease-in-out);outline:none;font-size:14px;line-height:22px}
@keyframes mw-fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.mw-mask,.mw-dialog{animation:none}}
.mw-header{display:flex;justify-content:space-between;align-items:center;gap:8px;flex:none;padding:22px 24px 12px}
.mw-title{margin:0;color:var(--dsw-alias-label-primary);font-size:16px;font-weight:500;line-height:24px}
.mw-close{box-sizing:border-box;display:inline-flex;justify-content:center;align-items:center;flex:none;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.mw-close:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mw-body{display:flex;flex-direction:column;min-width:0;flex:1;padding:0 24px;margin-top:8px;overflow-y:auto}
.mw-label{display:block;margin:0 0 8px;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;line-height:18px}
.mw-hint{margin:0 0 10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.mw-add{box-sizing:border-box;display:flex;justify-content:center;align-items:center;gap:6px;width:100%;height:36px;padding:0 14px;border:.5px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:13px;line-height:20px;cursor:pointer}
.mw-add:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.mw-add:disabled{opacity:.4;cursor:not-allowed}
.mw-list{display:flex;flex-direction:column;gap:4px;margin-top:8px;max-height:180px;overflow-y:auto}
.mw-row{display:flex;align-items:center;gap:8px;min-height:34px;padding:2px 4px 2px 6px;border-radius:var(--dsw-radius-sm)}
.mw-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mw-folder{width:16px;height:16px;flex:none;color:var(--dsw-alias-label-secondary)}
.mw-name{box-sizing:border-box;width:120px;flex:0 0 120px;height:28px;padding:0 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:20px;outline:none}
.mw-name:focus{border-color:var(--dsw-alias-state-business-primary)}
.mw-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.mw-remove{box-sizing:border-box;display:inline-flex;justify-content:center;align-items:center;flex:none;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.mw-remove:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.mw-field{margin-top:16px}
.mw-input{box-sizing:border-box;width:100%;height:36px;padding:0 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:22px;outline:none}
.mw-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.mw-input:focus{border-color:var(--dsw-alias-state-business-primary)}
.mw-error{margin-top:12px;padding:8px 10px;border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}
.mw-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;flex:none;padding:20px 24px 0}
.mw-footer-start{display:flex;align-items:center;min-width:0}
.mw-footer-actions{display:flex;align-items:center;gap:8px;flex:none}
.mw-btn{box-sizing:border-box;display:inline-flex;justify-content:center;align-items:center;gap:4px;height:36px;padding:0 14px;border-radius:var(--dsw-radius-md);font-family:inherit;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);background:transparent;border:none;cursor:pointer}
.mw-btn:disabled{opacity:.4;cursor:not-allowed}
.mw-btn.outline{box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3));border:.5px solid transparent}
.mw-btn.outline:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.mw-btn.primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.mw-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.mw-btn.ghost:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.mw-btn.text{height:32px;padding:0 6px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;white-space:nowrap}
.mw-btn.text:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:transparent;text-decoration:underline;text-underline-offset:3px}
.mw-tag{flex:none;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px;padding:0 6px}
`;

    const SWITCH_CSS = `
.mw-switch{position:relative;display:inline-flex;align-items:center}
.mw-switch-btn{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:28px;max-width:186px;padding:0 5px 0 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12px;line-height:18px;cursor:pointer}
.mw-switch-btn:hover:not(:disabled),.mw-switch-btn[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.mw-switch-btn:focus-visible{outline:none;box-shadow:inset 0 0 0 1px var(--dsw-alias-state-business-primary)}
.mw-switch-btn:disabled{opacity:.5;cursor:not-allowed}
.mw-switch-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.mw-switch-chevron{flex:none;width:12px;height:12px;color:var(--dsw-alias-label-tertiary)}
.mw-switch-menu{position:absolute;top:calc(100% + 5px);right:0;z-index:40;min-width:210px;max-width:340px;padding:4px;display:flex;flex-direction:column;gap:1px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent)}
.mw-switch-item{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:30px;padding:5px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer}
.mw-switch-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.mw-switch-item:disabled{opacity:.5;cursor:not-allowed}
.mw-switch-item-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.mw-switch-check{flex:none;color:var(--dsw-alias-state-business-primary);font-size:12px;line-height:18px}
`;

    function pluginApiUrl() {
      const logical = 'plugins/dsh-multi-workspace/api';
      if (typeof document === 'undefined') return '/plugins/dsh-multi-workspace/api';
      try {
        const url = new URL(logical, document.baseURI);
        return `${url.pathname}${url.search}`;
      } catch {
        return '/' + logical;
      }
    }

    const normPath = (x) => String(x || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

    async function pluginApi(method, payload) {
      const init = { method, credentials: 'same-origin', headers: {} };
      if (payload !== undefined) {
        init.headers['content-type'] = 'application/json';
        init.body = JSON.stringify(payload);
      }
      let response;
      try {
        response = await fetch(pluginApiUrl(), init);
      } catch (e) {
        throw new Error('workspace API request failed: ' + String((e && e.message) || e));
      }
      let data;
      try { data = await response.json(); } catch { data = undefined; }
      if (!response.ok || !data || data.ok === false) {
        throw new Error((data && data.error) || `workspace API failed (HTTP ${response.status})`);
      }
      return data;
    }

    function sessionDirectoryOf(snapshot, sessionId) {
      const bySession = snapshot && snapshot.projectionsBySession ? snapshot.projectionsBySession[sessionId] : undefined;
      const projected = bySession && bySession.values ? bySession.values.workingDirectory : undefined;
      if (typeof projected === 'string') return projected;
      const row = snapshot && snapshot.byId ? snapshot.byId[sessionId] : undefined;
      const rowProjected = row && row.projectionValues ? row.projectionValues.workingDirectory : undefined;
      if (typeof rowProjected === 'string') return rowProjected;
      return row && row.cwd;
    }

    function ProjectSwitcher({ sessionId, useSessions, sessions, absolutePath, t }) {
      const [groups, setGroups] = useState(null);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [open, setOpen] = useState(false);
      const rootRef = useRef(null);
      const buttonRef = useRef(null);
      const snapshot = useSessions((s) => s);
      const cwd = sessionDirectoryOf(snapshot, sessionId) || absolutePath;
      useEffect(() => {
        let live = true;
        const run = async () => {
          try {
            const data = await pluginApi('GET');
            if (live) setGroups((data && data.groups) || {});
          } catch {
            if (live) setGroups({});
          }
        };
        run();
        const onChange = () => { run(); };
        window.addEventListener('multiws:groups-changed', onChange);
        return () => { live = false; window.removeEventListener('multiws:groups-changed', onChange); };
      }, []);
      useEffect(() => {
        if (!open) return undefined;
        const onDown = (event) => {
          if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        const onKey = (event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            if (buttonRef.current) buttonRef.current.focus();
          }
        };
        document.addEventListener('mousedown', onDown, true);
        document.addEventListener('keydown', onKey);
        return () => {
          document.removeEventListener('mousedown', onDown, true);
          document.removeEventListener('keydown', onKey);
        };
      }, [open]);
      let list = [];
      if (groups) {
        for (const group of Object.values(groups)) {
          if (group && Array.isArray(group.projects) && group.projects.some((p) => normPath(p.path) === normPath(cwd))) {
            list = group.projects;
            break;
          }
        }
      }
      if (list.length < 2) return null;
      const current = list.find((p) => normPath(p.path) === normPath(cwd));
      if (!current) return null;
      const choose = async (project) => {
        setOpen(false);
        if (busy) return;
        if (normPath(project.path) === normPath(cwd)) return;
        setBusy(true);
        setError('');
        try {
          const live = sessions.binding(sessionId)?.session;
          if (!live) throw new Error(t('noSession'));
          const result = await live.command('/multiws-cd ' + project.path);
          if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
          if (!result.value?.matched) throw new Error(t('noCommand'));
        } catch (e) {
          setError(String((e && e.message) || e));
        } finally {
          setBusy(false);
        }
      };
      const currentName = current.name || (current.path.split(/[\\/]/).filter(Boolean).pop() || current.path);
      return h(React.Fragment, null,
        h('style', null, SWITCH_CSS),
        h('div', { className: 'mw-switch', ref: rootRef },
          h('button', {
            className: 'mw-switch-btn', type: 'button', ref: buttonRef, disabled: busy,
            'aria-haspopup': 'listbox', 'aria-expanded': open,
            'aria-label': t('switchProject'), title: error || (t('switchProjectTitle') + ' — ' + current.path),
            onClick: () => setOpen((value) => !value),
          },
            h('span', { className: 'mw-switch-label' }, currentName),
            h('svg', { className: 'mw-switch-chevron', viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': true },
              h('path', { d: 'M2.5 4.5 6 8l3.5-3.5', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
          ),
          open && h('div', { className: 'mw-switch-menu', role: 'listbox', 'aria-label': t('switchProject') },
            list.map((project) => {
              const name = project.name || (project.path.split(/[\\/]/).filter(Boolean).pop() || project.path);
              const selected = normPath(project.path) === normPath(current.path);
              return h('button', {
                key: project.path, type: 'button', role: 'option', 'aria-selected': selected,
                className: 'mw-switch-item', title: project.path, disabled: busy,
                onClick: () => choose(project),
              },
                h('span', { className: 'mw-switch-item-name' }, name),
                selected ? h('span', { className: 'mw-switch-check' }, '✓') : null
              );
            })
          )
        )
      );
    }

    function IconX() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }));
    }
    function IconPlus() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M8 3.5v9M3.5 8h9', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }));
    }
    function IconFolder() {
      return h('svg', { className: 'mw-folder', viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2 4.6c0-.7.6-1.2 1.2-1.2h3l1.3 1.5h5.3c.7 0 1.2.6 1.2 1.2v5.1c0 .7-.6 1.2-1.2 1.2H3.2c-.7 0-1.2-.6-1.2-1.2V4.6z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }));
    }

    // The plug-in occupies the SAME slot the official "Add workspace" button opens.
    // Props come from DirectoryFlowOwnerProps:
    //   { open, busy, onPicked(path), onCancel(), onError(message) }
    // plus standard hooks, including useSessions (to find the current session id).
    function MultiFolderFlow({ open, busy, onPicked, onCancel, onError, useWorkspaces, uiWorkspace, t }) {
      const [folders, setFolders] = useState([]);
      const [title, setTitle] = useState('');
      const [error, setError] = useState('');
      const [picking, setPicking] = useState(false);
      const [creating, setCreating] = useState(false);
      const [manage, setManage] = useState(false);
      const [manageId, setManageId] = useState('');
      const [editRoots, setEditRoots] = useState([]);
      const [groups, setGroups] = useState({});

      const workspaceSnapshot = useWorkspaces((s) => s);
      const snapshotRef = useRef(workspaceSnapshot);
      snapshotRef.current = workspaceSnapshot;
      const normPath = (x) => String(x || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

      // Desktop preload exposes the fast Electron folder dialog. Only when it
      // is absent (web profile) fall back to the Remote directory picker; the
      // Remote path spawns a Host-side Win32 dialog worker and is much slower.
      const pickFolder = async () => {
        const desktopPicker = globalThis.__DSH_DIRECTORY_PICKER__;
        return desktopPicker === undefined
          ? await uiWorkspace.pickDirectory()
          : await desktopPicker.pick();
      };

      useEffect(() => {
        if (!open) {
          setFolders([]);
          setTitle('');
          setError('');
          setPicking(false);
          setCreating(false);
          setManage(false);
          setManageId('');
          setEditRoots([]);
          return undefined;
        }
        let cancelled = false;
        pluginApi('GET').then((data) => {
          if (!cancelled) setGroups((data && data.groups) || {});
        }).catch((e) => {
          if (!cancelled) setError(String((e && e.message) || e));
        });
        return () => { cancelled = true; };
      }, [open]);

      const addFolder = async () => {
        setError('');
        setPicking(true);
        try {
          const picked = await pickFolder();
          if (picked) {
            const name = picked.split(/[\\/]/).filter(Boolean).pop() || `folder${folders.length + 1}`;
            setFolders((list) => [...list, { name, path: picked }]);
          }
        } catch (e) {
          setError(String((e && e.message) || e));
        } finally {
          setPicking(false);
        }
      };

      const removeFolder = (i) => setFolders((list) => list.filter((_, idx) => idx !== i));
      const renameFolder = (i, name) =>
        setFolders((list) => list.map((item, idx) => (idx === i ? { ...item, name } : item)));

      const projectsOf = (id, groupMap) => {
        const items = (snapshotRef.current && snapshotRef.current.items) || [];
        const ws = items.find((w) => w.workspaceId === id);
        if (!ws) return [];
        const stored = groupMap && groupMap[id] && Array.isArray(groupMap[id].projects) ? groupMap[id].projects : [];
        const list = stored.length > 0 ? stored : [{ path: ws.path, name: '' }];
        return list.map((p) => (typeof p === 'string' ? { path: p } : { path: p.path, name: p.name || '' }));
      };
      const loadGroups = async () => {
        const data = await pluginApi('GET');
        const next = (data && data.groups) || {};
        setGroups(next);
        return next;
      };
      const beginManage = async () => {
        setError('');
        setManage(true);
        let map = groups;
        try { map = await loadGroups(); } catch (e) { setError(String((e && e.message) || e)); }
        const items = (workspaceSnapshot && workspaceSnapshot.items) || [];
        if (items.length > 0) {
          const first = items[0];
          setManageId(first.workspaceId);
          setEditRoots(projectsOf(first.workspaceId, map));
        } else {
          setManageId('');
          setEditRoots([]);
        }
      };
      const backToCreate = () => { setManage(false); setError(''); };
      const selectManage = (id) => {
        setManageId(id);
        setEditRoots(projectsOf(id, groups));
      };
      const addEditRoot = async () => {
        setError('');
        setPicking(true);
        try {
          const picked = await pickFolder();
          if (picked) {
            setEditRoots((list) => list.some((r) => normPath(r.path) === normPath(picked)) ? list : [...list, { path: picked }]);
          }
        } catch (e) {
          setError(String((e && e.message) || e));
        } finally {
          setPicking(false);
        }
      };
      const removeEditRoot = (i) => setEditRoots((list) => list.filter((_, idx) => idx !== i));
      const saveManage = async () => {
        setError('');
        const ws = ((snapshotRef.current && snapshotRef.current.items) || []).find((w) => w.workspaceId === manageId);
        if (!ws) { setError(t('manageNoWorkspaces')); return; }
        const originalGroup = groups[ws.workspaceId] && Array.isArray(groups[ws.workspaceId].projects) ? groups[ws.workspaceId].projects : [{ path: ws.path }];
        const original = originalGroup.map((p) => (typeof p === 'string' ? p : p.path));
        const newPaths = editRoots.map((r) => r.path);
        if (!newPaths.some((p) => normPath(p) === normPath(ws.path))) { setError(t('primaryRequired')); return; }
        if (original.map(normPath).sort().join('|') === newPaths.map(normPath).sort().join('|')) { setManage(false); return; }
        setCreating(true);
        try {
          const data = await pluginApi('POST', {
            action: 'save',
            workspaceId: ws.workspaceId,
            projects: editRoots.map((r) => ({ path: r.path, name: r.name || '' })),
          });
          setGroups((prev) => Object.assign({}, prev, { [ws.workspaceId]: { projects: data.projects || [] } }));
          window.dispatchEvent(new Event('multiws:groups-changed'));
          setManage(false);
          onCancel();
        } catch (e) {
          setError(String((e && e.message) || e));
        } finally {
          setCreating(false);
        }
      };

      const submit = async () => {
        setError('');
        if (!title.trim()) { setError(t('needName')); return; }
        if (folders.length === 0) { setError(t('needFolders')); return; }
        const paths = folders.map((f) => f.path);
        const lower = paths.map((p) => p.toLowerCase());
        if (new Set(lower).size !== lower.length) { setError(t('duplicateFolder')); return; }
        setCreating(true);
        try {
          const data = await pluginApi('POST', {
            action: 'create',
            title: title.trim(),
            projects: folders.map((f) => ({ path: f.path, name: f.name || '' })),
          });
          window.dispatchEvent(new Event('multiws:groups-changed'));
          // The Host created/resolved the official workspace; wait for it to
          // appear in the workspace snapshot before handing it to the official flow.
          const wanted = normPath(data.path || paths[0]);
          let matched;
          const deadline = Date.now() + 5000;
          while (Date.now() < deadline) {
            const snap = snapshotRef.current;
            const items = snap && snap.items ? snap.items : [];
            matched = items.find((w) => w.workspaceId === data.workspaceId || normPath(w.path) === wanted);
            if (matched) break;
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          if (!matched) throw new Error(t('createTimeout'));
          onPicked(matched.path);
        } catch (e) {
          setError(String((e && e.message) || e));
          if (onError) onError(String((e && e.message) || e));
        } finally {
          setCreating(false);
        }
      };
      const dialogRef = useRef(null);
      useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => {
          if (event.key === 'Escape') { event.stopPropagation(); onCancel(); }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, [open, onCancel]);

      useEffect(() => {
        if (!open) return undefined;
        const id = setTimeout(() => { if (dialogRef.current) dialogRef.current.focus(); }, 0);
        return () => clearTimeout(id);
      }, [open]);

      if (!open) return null;

      return h('div', { className: 'mw-overlay', onMouseDown: (e) => { if (e.target === e.currentTarget) onCancel(); } },
        h('style', null, CSS),
        h('div', { className: 'mw-mask' }),
        h('div', { className: 'mw-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': t(manage ? 'manageTitle' : 'title'), tabIndex: -1, ref: dialogRef },
          h('div', { className: 'mw-header' },
            h('h2', { className: 'mw-title' }, t(manage ? 'manageTitle' : 'title')),
            h('button', { className: 'mw-close', type: 'button', onClick: onCancel, 'aria-label': t('close') }, h(IconX))
          ),
          h('div', { className: 'mw-body' },
            manage ? h(React.Fragment, null,
              h('label', { className: 'mw-label' }, t('manageSelect')),
              h('select', {
                className: 'mw-input', value: manageId,
                onChange: (e) => selectManage(e.target.value),
              },
                ((workspaceSnapshot && workspaceSnapshot.items) || []).map((w) =>
                  h('option', { key: w.workspaceId, value: w.workspaceId },
                    `${w.title} · ${(groups[w.workspaceId] && Array.isArray(groups[w.workspaceId].projects) && groups[w.workspaceId].projects.length) || 1}`)
                )
              ),
              h('label', { className: 'mw-label', style: { marginTop: 16 } }, t('manageRoots')),
              h('p', { className: 'mw-hint' }, t('manageHint')),
              h('button', { className: 'mw-add', type: 'button', onClick: addEditRoot, disabled: picking || creating || busy },
                h(IconPlus), h('span', null, picking ? t('picking') : t('addFolder'))
              ),
              editRoots.length > 0 && h('div', { className: 'mw-list' },
                editRoots.map((root, i) => {
                  const ws = ((workspaceSnapshot && workspaceSnapshot.items) || []).find((w) => w.workspaceId === manageId);
                  const isPrimary = ws && normPath(root.path) === normPath(ws.path);
                  return h('div', { key: i, className: 'mw-row' },
                    h(IconFolder),
                    h('span', { className: 'mw-path', title: root.path }, root.path),
                    isPrimary
                      ? h('span', { className: 'mw-tag' }, t('primaryTag'))
                      : h('button', { className: 'mw-remove', type: 'button', onClick: () => removeEditRoot(i), 'aria-label': t('remove') }, h(IconX))
                  );
                })
              ),
              error ? h('div', { className: 'mw-error' }, error) : null
            ) : h(React.Fragment, null,
              h('label', { className: 'mw-label' }, t('foldersLabel')),
              h('button', { className: 'mw-add', type: 'button', onClick: addFolder, disabled: picking || creating || busy },
                h(IconPlus), h('span', null, picking ? t('picking') : t('addFolder'))
              ),
              folders.length > 0 && h('div', { className: 'mw-list' },
                folders.map((folder, i) =>
                  h('div', { key: i, className: 'mw-row' },
                    h(IconFolder),
                    h('input', {
                      className: 'mw-name', value: folder.name, placeholder: t('folderName'),
                      onChange: (e) => renameFolder(i, e.target.value),
                    }),
                    h('span', { className: 'mw-path', title: folder.path }, folder.path),
                    h('button', { className: 'mw-remove', type: 'button', onClick: () => removeFolder(i), 'aria-label': t('remove') }, h(IconX))
                  )
                )
              ),
              h('div', { className: 'mw-field' },
                h('label', { className: 'mw-label' }, t('workspaceName')),
                h('input', {
                  className: 'mw-input', value: title, placeholder: t('workspaceNameHint'),
                  onChange: (e) => setTitle(e.target.value),
                  onKeyDown: (e) => { if (e.key === 'Enter') submit(); },
                })
              ),
              error ? h('div', { className: 'mw-error' }, error) : null
            )
          ),
          h('div', { className: 'mw-footer' },
            h('div', { className: 'mw-footer-start' },
              h('button', { className: 'mw-btn text', type: 'button', onClick: manage ? backToCreate : beginManage, disabled: creating || picking }, manage ? t('manageBack') : t('manageEntry'))
            ),
            h('div', { className: 'mw-footer-actions' },
              h('button', { className: 'mw-btn outline', type: 'button', onClick: onCancel }, t('cancel')),
              manage
                ? h('button', {
                    className: 'mw-btn primary', type: 'button', onClick: saveManage,
                    disabled: creating || picking || busy || !manageId,
                  }, creating ? t('saving') : t('manageSave'))
                : h('button', {
                    className: 'mw-btn primary', type: 'button', onClick: submit,
                    disabled: creating || picking || busy,
                  }, creating ? t('creating') : t('create'))
            )
          )
        )
      );
    }

    return {
      inject: ['slots', 'uiWorkspace', 'sessions', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dict), 'multi-workspace: dictionaries');
        const t = ctx.locale.bind(NS);

        // Occupy the same slot the official "Add workspace" button opens.
        // register() in a slots.inject wins over the shipped occupant because
        // this user bundle composes after the built-in web-app bundle.
        ctx.slots.inject('sidebar.workspaces.directoryFlow', () =>
          ctx.slots.register(
            { name: 'sidebar.workspaces.directoryFlow', priority: -1 },
            (props) => h(MultiFolderFlow, {
              ...props,
              uiWorkspace: ctx.uiWorkspace,
              t,
            })
          )
        );
        ctx.slots.inject('sidebar.right.tab.files.actions', () =>
          ctx.slots.register({
            name: 'sidebar.right.tab.files.actions',
            id: 'multiws-project-switch',
            order: -10,
            locale: NS,
          }, (props) => h(ProjectSwitcher, { ...props, sessions: ctx.sessions, t }))
        );
      },
    };
  },
});
