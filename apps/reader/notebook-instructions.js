// Device-local snapshots. Opening a document cannot install or change instructions.
const PREFIX = 'notecomplete-ask-preferences-v1:';
const PRESETS = PREFIX + 'personas';
const clean = value => typeof value === 'string' ? value.trim() : '';

export function documentScope(resource) {
  const entry = clean(resource?.entryKey);
  // Browser imports use a content digest, so two named copies can share a key.
  if (entry) return 'entry:' + JSON.stringify([entry, entry.startsWith('imported:') ? clean(resource.name) : '']);
  const fingerprint = clean(resource?.fingerprint);
  return fingerprint ? JSON.stringify([fingerprint, clean(resource.name)]) : '';
}

export function effectiveInstructions(personality, notebook) {
  const base = clean(personality), override = clean(notebook);
  if (!base && !override) return '';
  const lines = ['Ask AI preferences (the current question takes priority):'];
  if (base && base !== override) lines.push(base);
  if (override) lines.push(base && base !== override ? 'Notebook override: ' + override : override);
  return lines.join('\n');
}

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

// First save can replace an unsaved fingerprint with a persistent entry key.
// Never replace an existing destination preference or apply this on file open.
export function carryInstructions(oldScope, newScope) {
  if (!oldScope || !newScope || oldScope === newScope) return;
  try {
    const saved = localStorage.getItem(PREFIX + oldScope);
    if (saved && !localStorage.getItem(PREFIX + newScope)) localStorage.setItem(PREFIX + newScope, saved);
  } catch { /* Local preferences must not block a document save. */ }
}

export function notebookInstructions(scope) {
  if (!scope) return '';
  const saved = read(PREFIX + scope);
  return effectiveInstructions(saved?.personality, saved?.notebook);
}

function presets() {
  const list = read(PRESETS);
  return Array.isArray(list) ? list.filter(p => clean(p?.name) && clean(p?.text)) : [];
}

export function setupInstructions({ $, resource, status }) {
  const dialog = $('instructionsDialog');
  const select = $('personalityChoice'), personality = $('personalityText');
  const notebook = $('notebookInstructions'), name = $('personalityName');
  const tabs = [...dialog.querySelectorAll('[role=tab]')];
  let scope = '';
  const message = text => { $('instructionsStatus').textContent = text; };

  function showTab(tab) {
    for (const button of tabs) {
      const active = tab === button;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      $(button.getAttribute('aria-controls')).hidden = !active;
    }
    $('instructionsPreview').value = effectiveInstructions(personality.value, notebook.value) ||
      'No additional instructions. Ask AI will use its standard tutoring prompt.';
  }
  for (const [index, tab] of tabs.entries()) {
    tab.onclick = () => showTab(tab);
    tab.onkeydown = event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (typeof next !== 'number') return;
      event.preventDefault();
      event.stopPropagation();
      const target = tabs[(next + tabs.length) % tabs.length];
      showTab(target);
      target.focus();
    };
  }
  function populate(chosen) {
    const list = presets();
    select.replaceChildren(new Option('None', ''), ...list.map(p => new Option(p.name, p.name)));
    const match = list.find(p => p.name === chosen && p.text === personality.value);
    if (!match && personality.value) select.add(new Option('Custom', 'custom'));
    select.value = match ? match.name : personality.value ? 'custom' : '';
    $('personalityRemove').disabled = !match;
  }
  function open() {
    const doc = resource();
    scope = documentScope(doc);
    if (!scope) return status('Open a saved document to set Ask AI instructions.', true);
    const saved = read(PREFIX + scope);
    $('instructionsDocument').textContent = doc.title || doc.name || 'Current document';
    notebook.value = clean(saved?.notebook);
    personality.value = clean(saved?.personality);
    name.value = '';
    populate(saved?.name);
    message('');
    showTab(tabs[0]);
    dialog.showModal();
  }
  $('chatInstructions').onclick = open;
  select.onchange = () => {
    const chosen = presets().find(p => p.name === select.value);
    personality.value = chosen?.text || '';
    name.value = '';
    $('personalityRemove').disabled = !chosen;
    message('');
  };
  personality.oninput = () => {
    if (select.value !== 'custom' || !personality.value) populate('');
    message('');
  };
  function savePresets(list) {
    try { localStorage.setItem(PRESETS, JSON.stringify(list)); return true; }
    catch { message('Could not save personalities on this device.'); return false; }
  }
  $('personalitySave').onclick = () => {
    const label = name.value.trim(), text = personality.value.trim(), list = presets();
    if (!text) { message('Write a personality first.'); personality.focus(); return; }
    if (!label || /^(custom|none)$/i.test(label) || list.some(p => p.name.toLowerCase() === label.toLowerCase())) {
      message('Choose a new personality name.'); name.focus(); return;
    }
    if (!savePresets([...list, { name: label, text }])) return;
    personality.value = text;
    name.value = '';
    populate(label);
    message('Saved for reuse. Apply to use it here.');
  };
  $('personalityRemove').onclick = () => {
    if (!savePresets(presets().filter(p => p.name !== select.value))) return;
    name.value = select.value;
    populate('');
    message('Removed from the list. Applied copies are unchanged.');
  };
  $('instructionsReset').onclick = () => {
    personality.value = notebook.value = name.value = '';
    populate('');
    showTab(tabs[0]);
    message('Apply to clear this document’s preferences.');
  };
  $('instructionsCancel').onclick = () => dialog.close();
  $('instructionsApply').onclick = () => {
    if (scope !== documentScope(resource())) return message('Document changed. Reopen this dialog.');
    const saved = { name: select.value, personality: personality.value.trim(), notebook: notebook.value.trim() };
    try {
      if (saved.personality || saved.notebook) localStorage.setItem(PREFIX + scope, JSON.stringify(saved));
      else localStorage.removeItem(PREFIX + scope);
    } catch { message('Could not save instructions on this device.'); return; }
    dialog.close();
  };
  return open;
}
