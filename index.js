import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const inject = ['commands', 'workspaceRegistry', 'workingDirectory'];

/**
 * Host half of @local/dsh-multi-workspace (pure plugin edition).
 *
 * A "project group" is a set of related project folders (for example a
 * frontend and a backend). The first project is the official workspace path
 * and therefore the default working directory. Switching projects is done
 * with the official workingDirectory.set(); nothing here touches app.asar.
 *
 * Group data lives in $DSH_HOME/storages/multiroot-projects.json. The client
 * reads/writes it through the plugin's own HTTP route
 * /plugins/dsh-multi-workspace/api.
 */

const API_PATH = '/plugins/dsh-multi-workspace/api';
const CONTEXT_NAME = 'multiws:workspace-projects';

export function apply(ctx) {
  const commands = ctx.commands;
  const registry = ctx.workspaceRegistry;

  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  const storageDir = path.join(dshHome, 'storages');
  const storageFile = path.join(storageDir, 'multiroot-projects.json');
  const legacyWorkspaceFile = path.join(storageDir, 'workspace.json');

  const norm = (p) => String(p ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const baseName = (p) => {
    const s = String(p ?? '').replace(/[\\/]+$/, '');
    const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
    return s.slice(i + 1) || s;
  };

  function readJson(file) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return undefined;
    }
  }

  // ---- persistent project-group store -------------------------------------
  let store = { version: 1, groups: {} };
  const loaded = readJson(storageFile);
  if (loaded && loaded.groups && typeof loaded.groups === 'object') {
    for (const [id, group] of Object.entries(loaded.groups)) {
      const list = Array.isArray(group?.projects) ? group.projects : [];
      const projects = [];
      for (const item of list) {
        const p = typeof item === 'string' ? item : item?.path;
        if (typeof p !== 'string' || !p.trim()) continue;
        const name = typeof item === 'object' && item && typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : baseName(p);
        projects.push({ path: p, name });
      }
      if (projects.length > 0) store.groups[id] = { projects };
    }
  }

  function persist() {
    fs.mkdirSync(storageDir, { recursive: true });
    const tmp = `${storageFile}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, storageFile);
  }

  /** Canonical absolute path for a user supplied folder. Throws with a readable message. */
  function canonicalInput(raw) {
    if (typeof raw !== 'string' || !raw.trim()) throw new Error('empty project folder');
    if (!path.isAbsolute(raw)) throw new Error(`project path must be absolute: ${raw}`);
    let canonical;
    try {
      canonical = fs.realpathSync.native(raw);
    } catch {
      throw new Error(`folder does not exist: ${raw}`);
    }
    if (!fs.statSync(canonical).isDirectory()) throw new Error(`not a directory: ${raw}`);
    return canonical;
  }

  function normalizeProjects(input) {
    if (!Array.isArray(input)) throw new Error('projects must be an array');
    const out = [];
    const seen = new Set();
    for (const item of input) {
      const rawPath = typeof item === 'string' ? item : item?.path;
      const canonical = canonicalInput(rawPath);
      const key = norm(canonical);
      if (seen.has(key)) continue;
      seen.add(key);
      const givenName = typeof item === 'object' && item && typeof item.name === 'string' ? item.name.trim() : '';
      out.push({ path: canonical, name: givenName || baseName(canonical) });
    }
    if (out.length === 0) throw new Error('no valid project folders were provided');
    return out;
  }

  function migrateLegacyRoots() {
    let changed = false;
    try {
      const legacy = readJson(legacyWorkspaceFile);
      const legacyTable = legacy?.tables?.workspaces || {};
      for (const ws of registry.list()) {
        const existing = store.groups[ws.id];
        if (existing && Array.isArray(existing.projects) && existing.projects.length > 0) continue;
        const old = legacyTable[ws.id];
        const oldRoots = Array.isArray(old?.roots) ? old.roots : [];
        if (oldRoots.length === 0) continue;
        const candidates = [ws.path, ...oldRoots];
        const seen = new Set();
        const projects = [];
        for (const p of candidates) {
          if (typeof p !== 'string' || !p.trim()) continue;
          if (seen.has(norm(p))) continue;
          seen.add(norm(p));
          projects.push({ path: p, name: baseName(p) });
        }
        if (projects.length > 1) {
          store.groups[ws.id] = { projects };
          changed = true;
        }
      }
    } catch {
      // Migration is best effort; old patch data may already be gone.
    }
    if (changed) {
      try { persist(); } catch { /* keep in-memory groups even if the disk write failed */ }
    }
  }
  migrateLegacyRoots();

  function getProjects(ws) {
    const group = store.groups[ws.id];
    if (group && Array.isArray(group.projects) && group.projects.length > 0) {
      return group.projects.map((p) => ({ path: p.path, name: p.name || baseName(p.path) }));
    }
    return [{ path: ws.path, name: baseName(ws.path) }];
  }

  /** Store a group; keeps the official workspace path as the first project. */
  function setProjects(ws, projects) {
    const primaryKey = norm(ws.path);
    const primary = projects.find((p) => norm(p.path) === primaryKey);
    if (primary === undefined) throw new Error('the primary workspace folder must remain a project');
    const rest = projects.filter((p) => norm(p.path) !== primaryKey);
    const ordered = [{ path: ws.path, name: primary.name || baseName(ws.path) }, ...rest];
    if (ordered.length <= 1) delete store.groups[ws.id];
    else store.groups[ws.id] = { projects: ordered };
    persist();
    return ordered;
  }

  function workspaceForSession(session) {
    if (!session) return undefined;
    let cwd;
    try { cwd = ctx.workingDirectory.get(session); } catch { cwd = undefined; }
    const list = registry.list();
    if (cwd !== undefined) {
      const key = norm(cwd);
      for (const ws of list) {
        if (getProjects(ws).some((p) => norm(p.path) === key)) return ws;
      }
    }
    return list.find((w) => Array.isArray(w.sessionIds) && w.sessionIds.includes(session.id));
  }

  // ---- per-session writable-root registrations (official API) -------------
  const writableRecords = new Map(); // Session -> { key, disposers }

  function ensureWritableRoots(session, projects) {
    const sandbox = ctx.get('sandboxPolicy');
    if (!sandbox || typeof sandbox.registerWritableRoot !== 'function') return;
    const key = projects.map((p) => norm(p.path)).sort().join('|');
    const previous = writableRecords.get(session);
    if (previous !== undefined && previous.key === key) return;
    if (previous !== undefined) {
      for (const dispose of previous.disposers) {
        try { dispose(); } catch { /* already gone */ }
      }
    }
    const disposers = [];
    for (const project of projects) {
      try {
        const dispose = sandbox.registerWritableRoot(session, project.path);
        if (typeof dispose === 'function') disposers.push(dispose);
      } catch {
        // A project may have disappeared; the rest can still be registered.
      }
    }
    writableRecords.set(session, { key, disposers });
  }

  ctx.effect(() => () => {
    for (const record of writableRecords.values()) {
      for (const dispose of record.disposers) {
        try { dispose(); } catch { /* already gone */ }
      }
    }
    writableRecords.clear();
  }, 'multiws: release writable root registrations');

  // ---- model context ------------------------------------------------------
  ctx.inject(['systemPrompt'], (scope) => {
    scope.systemPrompt.context({
      name: CONTEXT_NAME,
      order: scope.systemPrompt.getContextOrder('SANDBOX_POLICY') + 1,
      required: true,
      interpolate: false,
      text: (context) => {
        const session = context.agent?.session ?? context.session;
        if (session === undefined) return '';
        const ws = workspaceForSession(session);
        if (ws === undefined) return '';
        const projects = getProjects(ws);
        if (projects.length <= 1) return '';
        ensureWritableRoots(session, projects);
        let cwd;
        try { cwd = ctx.workingDirectory.get(session); } catch { cwd = undefined; }
        const lines = projects.map((p) => {
          const current = cwd !== undefined && norm(p.path) === norm(cwd);
          return `- ${p.name}: ${p.path}${current ? '  (current working directory)' : ''}`;
        });
        return `Workspace projects (these project folders belong to the same DSH workspace, for example the frontend and backend of one system):\n${lines.join('\n')}\nThe current working directory shown above is the active project; relative paths resolve from it. Access the other projects with their absolute paths. Use /multiws-cd <path or project name> to switch the active project.`;
      },
    });
  });

  // ---- HTTP API for the Client (same-origin, authenticated route) ---------
  function sendJson(res, status, value) {
    const body = Buffer.from(JSON.stringify(value), 'utf8');
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': body.length,
      'cache-control': 'no-store',
    });
    res.end(body);
  }

  async function readJsonBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 1024 * 1024) throw new Error('request body too large');
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8').trim();
    return text.length === 0 ? {} : JSON.parse(text);
  }

  function publicGroups() {
    const groups = {};
    for (const [id, group] of Object.entries(store.groups)) groups[id] = { projects: group.projects };
    return groups;
  }

  async function handleApi(req, res) {
    try {
      if (req.method === 'GET' || req.method === 'HEAD') return sendJson(res, 200, { ok: true, groups: publicGroups() });
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' });
      const body = await readJsonBody(req);
      const action = body?.action;
      if (action === 'create') {
        const projects = normalizeProjects(body.projects ?? body.roots);
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        let ws;
        if (typeof registry.resolveByPath === 'function') ws = await registry.resolveByPath(projects[0].path);
        if (ws === undefined) ws = registry.list().find((w) => norm(w.path) === norm(projects[0].path));
        if (ws === undefined) ws = await registry.create(projects[0].path, title || undefined);
        const saved = setProjects(ws, projects);
        return sendJson(res, 200, {
          ok: true,
          workspaceId: ws.id,
          path: ws.path,
          title: ws.title,
          projects: saved,
        });
      }
      if (action === 'save') {
        const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId : '';
        const ws = registry.list().find((w) => w.id === workspaceId);
        if (ws === undefined) return sendJson(res, 404, { ok: false, error: 'workspace not found' });
        const projects = normalizeProjects(body.projects);
        const saved = setProjects(ws, projects);
        return sendJson(res, 200, { ok: true, workspaceId: ws.id, path: ws.path, title: ws.title, projects: saved });
      }
      return sendJson(res, 400, { ok: false, error: `unknown action: ${String(action)}` });
    } catch (error) {
      return sendJson(res, 400, { ok: false, error: String((error && error.message) || error) });
    }
  }

  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: API_PATH,
      handler: handleApi,
    }), 'multiws: projects api');
  });

  // ---- slash commands -----------------------------------------------------
  function parsePayload(rawInput) {
    const raw = String(rawInput || '').trim();
    return JSON.parse(decodeURIComponent(raw));
  }

  function pickProject(projects, selector) {
    const raw = String(selector || '').trim().replace(/^["']|["']$/g, '');
    if (!raw) return undefined;
    const byPath = projects.find((p) => norm(p.path) === norm(raw));
    if (byPath !== undefined) return byPath;
    const lower = raw.toLowerCase();
    const byName = projects.filter((p) => p.name.toLowerCase() === lower || baseName(p.path).toLowerCase() === lower);
    return byName.length === 1 ? byName[0] : undefined;
  }

  const disposeMain = commands.register({
    name: 'multiws',
    description: 'Create or update a workspace project group from several related folders (internal helper for the Workspace Projects plugin).',
    async handler(invocation) {
      try {
        const payload = parsePayload(invocation.rawInput);
        const projects = normalizeProjects(payload.projects ?? payload.roots);
        const title = typeof payload.title === 'string' ? payload.title.trim() : '';
        let ws;
        if (typeof registry.resolveByPath === 'function') ws = await registry.resolveByPath(projects[0].path);
        if (ws === undefined) ws = registry.list().find((w) => norm(w.path) === norm(projects[0].path));
        if (ws === undefined) ws = await registry.create(projects[0].path, title || undefined);
        const saved = setProjects(ws, projects);
        return { kind: 'success', text: JSON.stringify({ workspaceId: ws.id, projects: saved.map((p) => p.path) }) };
      } catch (error) {
        return { kind: 'error', text: `multiws failed: ${(error && error.message) || String(error)}` };
      }
    },
  });

  const disposeRemove = commands.register({
    name: 'multiws-remove-root',
    description: 'Remove one project folder from a workspace project group (internal helper).',
    async handler(invocation) {
      try {
        const payload = parsePayload(invocation.rawInput);
        const workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : '';
        const projectPath = typeof payload.root === 'string' ? payload.root : (typeof payload.path === 'string' ? payload.path : '');
        if (!workspaceId) return { kind: 'error', text: 'missing workspaceId' };
        if (!projectPath) return { kind: 'error', text: 'missing project path' };
        const ws = registry.list().find((w) => w.id === workspaceId);
        if (ws === undefined) return { kind: 'error', text: `workspace not found: ${workspaceId}` };
        if (norm(ws.path) === norm(projectPath)) return { kind: 'error', text: 'the primary workspace folder cannot be removed' };
        const before = getProjects(ws);
        const after = before.filter((p) => norm(p.path) !== norm(projectPath));
        if (after.length === before.length) return { kind: 'error', text: `not a member of this project group: ${projectPath}` };
        // If the current cwd is the project being removed, switch back to the primary project first.
        const session = invocation.agent?.session;
        let movedBackTo;
        if (session !== undefined) {
          let current;
          try { current = ctx.workingDirectory.get(session); } catch { current = undefined; }
          if (current !== undefined && norm(current) === norm(projectPath)) {
            movedBackTo = await ctx.workingDirectory.set(invocation.agent, ws.path);
          }
        }
        setProjects(ws, after);
        return { kind: 'success', text: movedBackTo === undefined ? 'project removed' : `project removed; working directory switched to ${movedBackTo}` };
      } catch (error) {
        return { kind: 'error', text: `multiws-remove-root failed: ${(error && error.message) || String(error)}` };
      }
    },
  });

  const disposeCd = commands.register({
    name: 'multiws-cd',
    description: 'Switch the active project (current working directory) within this workspace project group.',
    async handler(invocation) {
      try {
        const session = invocation.agent?.session;
        if (session === undefined) return { kind: 'error', text: 'no active session' };
        const ws = workspaceForSession(session);
        if (ws === undefined) return { kind: 'error', text: 'this session is not in a workspace' };
        const projects = getProjects(ws);
        if (projects.length <= 1) return { kind: 'error', text: 'this workspace has no other projects in its group' };
        let current;
        try { current = ctx.workingDirectory.get(session); } catch { current = undefined; }
        const raw = String(invocation.rawInput || '').trim();
        if (!raw) {
          const lines = projects.map((p) => `${p.name}: ${p.path}${current !== undefined && norm(p.path) === norm(current) ? '  (current)' : ''}`);
          return { kind: 'success', text: `Workspace projects:\n${lines.join('\n')}\nUsage: /multiws-cd <project path or name>` };
        }
        const target = pickProject(projects, raw);
        if (target === undefined) {
          return { kind: 'error', text: `"${raw}" is not a unique project of this workspace. Projects: ${projects.map((p) => `${p.name}=${p.path}`).join(' | ')}` };
        }
        if (current !== undefined && norm(target.path) === norm(current)) return { kind: 'success', text: `Already in ${target.path}` };
        const landed = await ctx.workingDirectory.set(invocation.agent, target.path);
        ensureWritableRoots(session, projects);
        return { kind: 'success', text: `Working directory switched to ${landed}` };
      } catch (error) {
        return { kind: 'error', text: `multiws-cd failed: ${(error && error.message) || String(error)}` };
      }
    },
  });

  ctx.effect(() => () => {
    disposeMain();
    disposeRemove();
    disposeCd();
  }, 'multiws: unregister commands');
}
