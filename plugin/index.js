import fs from 'node:fs';
import path from 'node:path';

export const inject = ['commands', 'workspaceRegistry', 'workingDirectory'];

/**
 * Host half of @local/dsh-multi-workspace (native multi-root edition).
 *
 * Registers slash commands the browser half calls to create a workspace with
 * several roots, and to add/remove roots on an existing workspace. The roots
 * are stored natively on the DSH workspace record (patched dsh-workspace:
 * record.roots + registry.addRoot/removeRoot); no directory junctions are
 * created.
 */
export function apply(ctx) {
  const commands = ctx.commands;
  const registry = ctx.workspaceRegistry;

  function parsePayload(rawInput) {
    const raw = String(rawInput || '').trim();
    return JSON.parse(decodeURIComponent(raw));
  }

  function validateRoot(root) {
    if (typeof root !== 'string' || !root.trim()) throw new Error('empty root path');
    if (!path.isAbsolute(root)) throw new Error(`root must be an absolute path: ${root}`);
    if (!fs.existsSync(root)) throw new Error(`folder does not exist: ${root}`);
    if (!fs.statSync(root).isDirectory()) throw new Error(`not a directory: ${root}`);
    return fs.realpathSync.native(root);
  }

  const disposeMain = commands.register({
    name: 'multiws',
    description: 'Create a workspace with several roots (internal helper for the Multi-folder Workspace plugin).',
    async handler(invocation) {
      try {
        const payload = parsePayload(invocation.rawInput);
        const rawRoots = Array.isArray(payload.roots) ? payload.roots : [];
        const title = typeof payload.title === 'string' ? payload.title.trim() : '';
        if (rawRoots.length === 0) return { kind: 'error', text: 'no folders were provided' };

        const roots = [];
        const seen = new Set();
        for (const rawRoot of rawRoots) {
          const canonical = validateRoot(rawRoot);
          const key = canonical.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            roots.push(canonical);
          }
        }
        if (roots.length === 0) return { kind: 'error', text: 'no valid folders were provided' };
        if (typeof registry.addRoot !== 'function') {
          return { kind: 'error', text: 'this DSH build has no native multi-root support (workspaceRegistry.addRoot is missing)' };
        }

        const primary = roots[0];
        let workspace = await registry.resolveByPath(primary);
        if (workspace === undefined) {
          workspace = await registry.create(primary, title || undefined);
        }
        for (const root of roots.slice(1)) {
          await registry.addRoot(workspace.id, root);
        }
        return {
          kind: 'success',
          text: JSON.stringify({ workspaceId: workspace.id, roots: [...(workspace.roots ?? [])] }),
        };
      } catch (error) {
        return { kind: 'error', text: `multiws failed: ${error?.message || String(error)}` };
      }
    },
  });

  const disposeRemove = commands.register({
    name: 'multiws-remove-root',
    description: 'Remove one additional folder from a multi-root workspace (internal helper).',
    async handler(invocation) {
      try {
        const payload = parsePayload(invocation.rawInput);
        const workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : '';
        const root = typeof payload.root === 'string' ? payload.root : '';
        if (!workspaceId) return { kind: 'error', text: 'missing workspaceId' };
        if (!root) return { kind: 'error', text: 'missing root' };
        if (typeof registry.removeRoot !== 'function') {
          return { kind: 'error', text: 'this DSH build has no workspaceRegistry.removeRoot' };
        }
        // If the session's current working directory is inside the root being
        // removed, move back to the workspace's primary root first so the
        // session never keeps a cwd that no longer belongs to the workspace.
        const session = invocation.agent?.session;
        let movedBackTo;
        if (session !== undefined) {
          const norm = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
          const current = norm(ctx.workingDirectory.get(session));
          const removed = norm(root);
          if (current === removed || current.startsWith(removed + '/')) {
            const owner = registry.list().find((w) => w.id === workspaceId);
            if (owner === undefined) return { kind: 'error', text: `workspace not found: ${workspaceId}` };
            movedBackTo = await ctx.workingDirectory.set(invocation.agent, owner.path);
          }
        }
        await registry.removeRoot(workspaceId, root);
        return {
          kind: 'success',
          text: movedBackTo === undefined ? 'root removed' : `root removed; working directory switched to ${movedBackTo}`,
        };
      } catch (error) {
        return { kind: 'error', text: `multiws-remove-root failed: ${error?.message || String(error)}` };
      }
    },
  });

  /** All roots of the native multi-root workspace owning this session. */
  function workspaceRootsForSession(session) {
    if (!session) return [];
    try {
      const list = typeof registry.list === 'function' ? registry.list() : [];
      const owner = list.find((w) => Array.isArray(w.roots)
        && w.roots.length > 1
        && Array.isArray(w.sessionIds)
        && w.sessionIds.includes(session.id));
      return owner ? [...owner.roots] : [];
    } catch {
      return [];
    }
  }

  /** Workspace entity that has this path as one of its roots. */
  function workspaceOwningPath(dir) {
    if (!dir) return undefined;
    const key = String(dir).replace(/[/\\]+$/, '').toLowerCase();
    try {
      return registry.list().find((w) => Array.isArray(w.roots)
        && w.roots.some((r) => String(r).replace(/[/\\]+$/, '').toLowerCase() === key));
    } catch {
      return undefined;
    }
  }

  /** Resolve a root selector (absolute path or root folder name) inside the owner. */
  function pickRoot(owner, selector) {
    const raw = String(selector || '').trim().replace(/^["']|["']$/g, '');
    if (!raw) return undefined;
    const norm = (p) => String(p).replace(/[/\\]+$/, '').toLowerCase();
    const roots = [...owner.roots];
    const byPath = roots.find((r) => norm(r) === norm(raw));
    if (byPath) return byPath;
    const base = (p) => String(p).replace(/[/\\]+$/, '').split(/[/\\]/).pop().toLowerCase();
    const matches = roots.filter((r) => base(r) === raw.toLowerCase());
    return matches.length === 1 ? matches[0] : undefined;
  }

  const disposeCd = commands.register({
    name: 'multiws-cd',
    description: 'Switch the current working directory to another root of this multi-root workspace.',
    async handler(invocation) {
      try {
        const session = invocation.agent?.session;
        if (session === undefined) return { kind: 'error', text: 'no active session' };
        const current = ctx.workingDirectory.get(session);
        const owner = workspaceOwningPath(current)
          ?? registry.list().find((w) => Array.isArray(w.sessionIds) && w.sessionIds.includes(session.id));
        if (owner === undefined || !Array.isArray(owner.roots) || owner.roots.length <= 1) {
          return { kind: 'error', text: 'this session is not in a multi-root workspace' };
        }
        const raw = String(invocation.rawInput || '').trim();
        if (!raw) {
          const lines = owner.roots.map((r) => `${r}${r === current ? '  (current)' : ''}`);
          return { kind: 'success', text: `Workspace roots:\n${lines.join('\n')}\nUsage: /multiws-cd <root path or root folder name>` };
        }
        const target = pickRoot(owner, raw);
        if (target === undefined) {
          return { kind: 'error', text: `"${raw}" is not a unique root of this workspace. Roots: ${owner.roots.join(' | ')}` };
        }
        if (target === current) return { kind: 'success', text: `Already in ${target}` };
        const landed = await ctx.workingDirectory.set(invocation.agent, target);
        return { kind: 'success', text: `Working directory switched to ${landed}` };
      } catch (error) {
        return { kind: 'error', text: `multiws-cd failed: ${error?.message || String(error)}` };
      }
    },
  });

  // Tell the model that the workspace has several root folders. Without this
  // the runtime only names the session's single working directory.
  ctx.inject(['systemPrompt'], (scope) => {
    scope.systemPrompt.context({
      name: 'multiws:workspace-roots',
      order: scope.systemPrompt.getContextOrder('SANDBOX_POLICY') + 1,
      required: true,
      interpolate: false,
      text: (context) => {
        const session = context.agent?.session ?? context.session;
        const roots = workspaceRootsForSession(session);
        if (roots.length <= 1) return '';
        return `Workspace roots (all folders of this workspace): ${JSON.stringify(roots)}. All of these folders belong to the current workspace and are read/write accessible. The current working directory is shown above; relative paths resolve from it, so use absolute paths to work in the other roots. The user can switch the current working directory to another root with the slash command: /multiws-cd <root path or root folder name>.`;
      },
    });
  });

  ctx.effect(() => () => {
    disposeMain();
    disposeRemove();
    disposeCd();
  }, 'multiws: unregister commands');
}
