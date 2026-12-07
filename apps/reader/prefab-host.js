import * as kit from './prefabs/kit/index.js';
import { ensureModuleLoaded, moduleBase } from './prefab-registry.js';

export async function openModuleEditor(module, spec, { editing = false, mode = 'author', insert = null, project = null } = {}) {
  await ensureModuleLoaded(module).catch(() => {});
  const base = moduleBase(module);
  const editor = await import(new URL(module.manifest.editor, base).href);
  if (typeof editor.open !== 'function') throw Error(`Prefab module ${module.manifest.id}: its editor has no open()`);
  return new Promise((resolve) => {
    const root = kit.make('div', { className: 'pk-host' });
    let done = false, instance = null, win = null, dialog = null;
    const finish = (value) => {
      if (done) return;
      done = true;
      try { instance?.destroy?.(); } catch (e) { console.warn(e); }
      if (win) win.destroy();
      else { dialog.close(); dialog.remove(); }
      resolve(value ? { module: module.manifest.id, ...value } : null);
    };
    if (module.manifest.kind === 'window') {
      win = kit.movableWindow({ key: `module-${module.manifest.id}`, title: module.manifest.label || module.manifest.id, width: module.manifest.window?.width || 720, height: module.manifest.window?.height || 520, className: 'pk-module-window', onClose: () => finish(null) });
      win.body.append(root);
    } else {
      dialog = kit.make('dialog', { className: 'pk-dialog nc-modal' });
      dialog.append(root);
      document.body.append(dialog);
      kit.loadKitStyles();
      dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
      dialog.addEventListener('keydown', (e) => e.stopPropagation());
      dialog.showModal();
    }
    const host = {
      kit,
      editing,
      mode,
      applyLabel: editing ? 'Apply' : 'Insert',
      done: (next) => finish(next),
      cancel: () => finish(null),
      render: (s) => module.code.render?.(s) ?? null,
      ...(insert ? { insert: (s) => insert(structuredClone(s)) } : {}),
      ...(project ? { project } : {}),
    };
    try {
      instance = editor.open(root, { spec: structuredClone(spec), editing, host });
    } catch (e) {
      console.warn(e);
      finish(null);
      throw e;
    }
  });
}
