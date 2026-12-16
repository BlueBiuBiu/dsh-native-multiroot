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
        foldersLabel: '添加可读写文件夹',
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
        manageSave: '保存修改',
        saving: '保存中…',
        manageNoWorkspaces: '当前没有可管理的工作区',
        primaryTag: '主文件夹',
        primaryRequired: '主文件夹不能移除',
        saveTimeout: '保存超时：工作区文件夹没有更新',
        noRemoveCommand: '宿主未提供 /multiws-remove-root 命令',
      },
      en: {
        title: 'New workspace',
        manageTitle: 'Manage workspace',
        foldersLabel: 'Add readable & writable folders',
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
        manageSave: 'Save changes',
        saving: 'Saving…',
        manageNoWorkspaces: 'No workspace to manage',
        primaryTag: 'Primary',
        primaryRequired: 'The primary folder cannot be removed',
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
    function MultiFolderFlow({ open, busy, onPicked, onCancel, onError, useSessions, useWorkspaces, uiWorkspace, workspaces, sessions, t }) {
      const [folders, setFolders] = useState([]);
      const [title, setTitle] = useState('');
      const [error, setError] = useState('');
      const [picking, setPicking] = useState(false);
      const [creating, setCreating] = useState(false);
      const [manage, setManage] = useState(false);
      const [manageId, setManageId] = useState('');
      const [editRoots, setEditRoots] = useState([]);

      const sessionList = useSessions((s) => s);
      const sessionId = (() => {
        let s = Object.values((sessionList && sessionList.byId) || {}).find(
          (row) => (row.retainedBy && row.retainedBy.mainView) > 0
        );
        const seen = new Set();
        while (s && (s.origin === 'subagent' || s.origin === 'side') && s.parentId && !seen.has(s.id)) {
          seen.add(s.id);
          s = sessionList.byId[s.parentId];
        }
        return s && s.id;
      })();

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
        }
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

      const beginManage = () => {
        setError('');
        setManage(true);
        const items = (workspaceSnapshot && workspaceSnapshot.items) || [];
        if (items.length > 0) {
          const first = items[0];
          setManageId(first.workspaceId);
          setEditRoots((Array.isArray(first.roots) ? first.roots : [first.path]).map((x) => ({ path: x })));
        } else {
          setManageId('');
          setEditRoots([]);
        }
      };
      const backToCreate = () => { setManage(false); setError(''); };
      const selectManage = (id) => {
        setManageId(id);
        const items = (snapshotRef.current && snapshotRef.current.items) || [];
        const ws = items.find((w) => w.workspaceId === id);
        setEditRoots(ws ? (Array.isArray(ws.roots) ? ws.roots : [ws.path]).map((x) => ({ path: x })) : []);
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
        if (!sessionId) { setError(t('noSession')); return; }
        const ws = ((snapshotRef.current && snapshotRef.current.items) || []).find((w) => w.workspaceId === manageId);
        if (!ws) { setError(t('manageNoWorkspaces')); return; }
        const original = Array.isArray(ws.roots) ? ws.roots : [ws.path];
        const newPaths = editRoots.map((r) => r.path);
        if (!newPaths.some((p) => normPath(p) === normPath(ws.path))) { setError(t('primaryRequired')); return; }
        const added = newPaths.filter((p) => !original.some((o) => normPath(o) === normPath(p)));
        const removed = original.filter((o) => normPath(o) !== normPath(ws.path) && !newPaths.some((p) => normPath(p) === normPath(o)));
        if (added.length === 0 && removed.length === 0) { setManage(false); return; }
        setCreating(true);
        try {
          const live = sessions.binding(sessionId)?.session;
          if (!live) throw new Error(t('noSession'));
          if (added.length > 0) {
            const payload = encodeURIComponent(JSON.stringify({ title: ws.title, roots: newPaths }));
            const res = await live.command('/multiws ' + payload);
            if (!res.ok) throw new Error(`${res.error.code}: ${res.error.message}`);
            if (!res.value?.matched) throw new Error(t('noCommand'));
          }
          for (const root of removed) {
            const payload = encodeURIComponent(JSON.stringify({ workspaceId: ws.workspaceId, root }));
            const res = await live.command('/multiws-remove-root ' + payload);
            if (!res.ok) throw new Error(`${res.error.code}: ${res.error.message}`);
            if (!res.value?.matched) throw new Error(t('noRemoveCommand'));
          }
          const wanted = newPaths.map(normPath).sort().join('|');
          let settled = false;
          const deadline = Date.now() + 5000;
          while (Date.now() < deadline) {
            const cur = ((snapshotRef.current && snapshotRef.current.items) || []).find((w) => w.workspaceId === ws.workspaceId);
            const curRoots = cur ? (Array.isArray(cur.roots) ? cur.roots : [cur.path]) : [];
            if (cur && curRoots.map(normPath).sort().join('|') === wanted) { settled = true; break; }
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          if (!settled) throw new Error(t('saveTimeout'));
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
        if (!sessionId) { setError(t('noSession')); return; }
        const paths = folders.map((f) => f.path);
        const lower = paths.map((p) => p.toLowerCase());
        if (new Set(lower).size !== lower.length) { setError(t('duplicateFolder')); return; }
        setCreating(true);
        try {
          const live = sessions.binding(sessionId)?.session;
          if (!live) throw new Error(t('noSession'));
          const payload = encodeURIComponent(JSON.stringify({ title: title.trim(), roots: paths }));
          const result = await live.command('/multiws ' + payload);
          if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
          if (!result.value?.matched) throw new Error(t('noCommand'));
          // The Host creates/updates the native multi-root workspace and the
          // change reaches this page through the workspace follow stream.
          // Wait for the new workspace to appear in the snapshot.
          const wanted = paths[0].toLowerCase();
          const samePath = (a, b) => String(a || '').replace(/\\/g, '/').toLowerCase() === String(b || '').replace(/\\/g, '/').toLowerCase();
          let matched;
          const deadline = Date.now() + 5000;
          while (Date.now() < deadline) {
            const snap = snapshotRef.current;
            const items = snap && snap.items ? snap.items : [];
            matched = items.find((w) => samePath(w.path, wanted));
            if (matched) break;
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          if (!matched) throw new Error(t('createTimeout'));
          const storedRoots = Array.isArray(matched.roots) ? matched.roots : [matched.path];
          if (storedRoots.length < paths.length) throw new Error(t('rootsMissing'));
          // Hand the primary root to the official flow, which registers
          // (idempotently) and opens the workspace like a normal one.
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
                  h('option', { key: w.workspaceId, value: w.workspaceId }, `${w.title} · ${(Array.isArray(w.roots) ? w.roots : [w.path]).length}`)
                )
              ),
              h('label', { className: 'mw-label', style: { marginTop: 16 } }, t('manageRoots')),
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
      inject: ['slots', 'uiWorkspace', 'workspaces', 'sessions', 'locale'],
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
              workspaces: ctx.workspaces,
              sessions: ctx.sessions,
              t,
            })
          )
        );
      },
    };
  },
});
