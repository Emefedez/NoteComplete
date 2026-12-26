
export const UML_VERSION = 1;


export const DIAGRAMS = {
  useCase: { label: 'Use case diagram', elements: ['actor', 'useCase', 'system', 'note'], connectors: ['association', 'include', 'extend', 'generalization', 'anchor'], vp: 'UseCaseDiagram' },
  class: { label: 'Class diagram', elements: ['class', 'interface', 'enumeration', 'package', 'note'], connectors: ['association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency', 'associationClass', 'anchor'], vp: 'ClassDiagram' },
  package: { label: 'Package diagram', elements: ['package', 'class', 'interface', 'enumeration', 'note'], connectors: ['dependency', 'generalization', 'realization', 'anchor'], vp: 'PackageDiagram' },
  state: { label: 'State machine diagram', elements: ['state', 'compositeState', 'initial', 'final', 'choice', 'fork', 'join', 'history', 'note'], connectors: ['transition', 'anchor'], vp: 'StateDiagram' },
  activity: { label: 'Activity diagram', elements: ['action', 'initial', 'activityFinal', 'flowFinal', 'decision', 'merge', 'fork', 'join', 'objectNode', 'inputPin', 'outputPin', 'partition', 'region', 'note'], connectors: ['controlFlow', 'objectFlow', 'anchor'], vp: 'ActivityDiagram' },
  sequence: { label: 'Sequence diagram', elements: ['lifeline', 'actorLifeline', 'activation', 'fragment', 'note'], connectors: ['syncMessage', 'asyncMessage', 'replyMessage', 'createMessage', 'anchor'], vp: 'InteractionDiagram' },
  graph: { label: 'Node graph', notUml: true, elements: ['node', 'boxNode', 'note'], connectors: ['edge', 'line', 'anchor'], vp: null },
  flowchart: { label: 'Flowchart', notUml: true, elements: ['flowCard', 'flowDecision', 'flowTerminal', 'note'], connectors: ['edge', 'line', 'anchor'], vp: null },
};
DIAGRAMS.full = {
  label: 'Full editor (every element)',
  notRecommended: true,
  elements: [...new Set(Object.values(DIAGRAMS).flatMap((d) => d.elements.filter((t) => t !== 'note')).concat('note'))],
  connectors: [...new Set(Object.values(DIAGRAMS).flatMap((d) => d.connectors.filter((t) => t !== 'anchor')).concat('anchor'))],
  vp: null,
};

export const ENUMS = {
  visibility: ['+', '-', '#', '~'],
  direction: ['in', 'out', 'inout', 'return'],
  actionKind: ['entry', 'do', 'exit'],
  operator: ['alt', 'opt', 'loop', 'par', 'break', 'critical', 'neg', 'ref', 'seq', 'strict'],
  orientation: ['horizontal', 'vertical'],
  historyKind: ['shallow', 'deep'],
  reading: ['none', 'forward', 'backward'],
};

export const LISTS = {
  attribute: { label: 'Attributes', fields: { visibility: 'visibility', name: 'text', type: 'text', multiplicity: 'text', default: 'text', static: 'bool' }, example: '- name: String [1] = ""' },
  operation: { label: 'Operations', fields: { visibility: 'visibility', name: 'text', params: { list: 'param' }, returns: 'text', static: 'bool', abstract: 'bool' }, example: '+ lend(to: Member): void' },
  param: { label: 'Parameters', fields: { direction: 'direction', name: 'text', type: 'text', default: 'text' }, example: 'to: Member' },
  literal: { label: 'Literals', fields: { name: 'text' }, example: 'RED' },
  action: { label: 'Internal actions', fields: { kind: 'actionKind', body: 'text' }, example: 'entry / start timer' },
};

export const ELEMENTS = {
  actor: { label: 'Actor', shape: 'stickman', size: [60, 100], fields: { stereotypes: 'tags' }, vp: { element: 'Actor' }, xmi: { type: 'uml:Actor' } },
  useCase: { label: 'Use case', shape: 'ellipse', size: [150, 64], fields: { stereotypes: 'tags' }, vp: { element: 'UseCase' }, xmi: { type: 'uml:UseCase' } },
  system: { label: 'System boundary', shape: 'boundary', size: [320, 300], container: true, fields: {}, vp: { element: 'System' }, xmi: { type: 'uml:Component' } },
  class: { label: 'Class', shape: 'compartments', size: [180, 100], compartments: ['attributes', 'operations'], fields: { stereotypes: 'tags', abstract: 'bool', attributes: { list: 'attribute' }, operations: { list: 'operation' } }, vp: { element: 'Class' }, xmi: { type: 'uml:Class' } },
  interface: { label: 'Interface', shape: 'compartments', size: [180, 80], keyword: 'interface', compartments: ['attributes', 'operations'], fields: { stereotypes: 'tags', attributes: { list: 'attribute' }, operations: { list: 'operation' } }, vp: { element: 'Class', stereotype: 'Interface' }, xmi: { type: 'uml:Interface' } },
  enumeration: { label: 'Enumeration', shape: 'compartments', size: [160, 90], keyword: 'enumeration', compartments: ['literals'], fields: { literals: { list: 'literal' } }, vp: { element: 'Class', stereotype: 'enumeration' }, xmi: { type: 'uml:Enumeration' } },
  package: { label: 'Package', shape: 'folder', size: [260, 200], container: true, fields: { stereotypes: 'tags' }, vp: { element: 'Package' }, xmi: { type: 'uml:Package' } },
  state: { label: 'State', shape: 'state', size: [140, 60], fields: { actions: { list: 'action' } }, vp: { element: 'State2' }, xmi: { type: 'uml:State' } },
  compositeState: { label: 'Composite state', shape: 'composite', size: [300, 200], container: true, fields: { actions: { list: 'action' } }, vp: { element: 'State2', composite: true }, xmi: { type: 'uml:State', composite: true } },
  initial: { label: 'Initial', shape: 'dot', size: [24, 24], noName: true, fields: {}, vp: { element: 'InitialPseudoState', also: ['InitialNode'], activity: 'InitialNode' }, xmi: { type: 'uml:Pseudostate', kind: 'initial', activity: 'uml:InitialNode' } },
  final: { label: 'Final state', shape: 'bullseye', size: [28, 28], noName: true, fields: {}, vp: { element: 'FinalState' }, xmi: { type: 'uml:FinalState' } },
  choice: { label: 'Choice', shape: 'diamond', size: [32, 32], optionalName: true, fields: {}, vp: { element: 'ChoicePseudoState' }, xmi: { type: 'uml:Pseudostate', kind: 'choice' } },
  fork: { label: 'Fork', shape: 'bar', size: [100, 8], noName: true, fields: {}, vp: { element: 'ForkNode' }, xmi: { type: 'uml:Pseudostate', kind: 'fork', activity: 'uml:ForkNode' } },
  join: { label: 'Join', shape: 'bar', size: [100, 8], noName: true, fields: {}, vp: { element: 'JoinNode' }, xmi: { type: 'uml:Pseudostate', kind: 'join', activity: 'uml:JoinNode' } },
  history: { label: 'History', shape: 'history', size: [30, 30], noName: true, fields: { historyKind: 'historyKind' }, vp: { element: 'ShallowHistoryPseudoState' }, xmi: { type: 'uml:Pseudostate', kind: 'shallowHistory' } },
  action: { label: 'Action', shape: 'rounded', size: [140, 50], fields: {}, vp: { element: 'ActivityAction' }, xmi: { type: 'uml:OpaqueAction' } },
  activityFinal: { label: 'Activity final', shape: 'bullseye', size: [28, 28], noName: true, fields: {}, vp: { element: 'ActivityFinalNode' }, xmi: { type: 'uml:ActivityFinalNode' } },
  flowFinal: { label: 'Flow final', shape: 'flowFinal', size: [26, 26], noName: true, fields: {}, vp: { element: 'FlowFinalNode' }, xmi: { type: 'uml:FlowFinalNode' } },
  decision: { label: 'Decision', shape: 'diamond', size: [36, 36], optionalName: true, fields: {}, vp: { element: 'DecisionNode' }, xmi: { type: 'uml:DecisionNode' } },
  merge: { label: 'Merge', shape: 'diamond', size: [36, 36], optionalName: true, fields: {}, vp: { element: 'MergeNode' }, xmi: { type: 'uml:MergeNode' } },
  inputPin: { label: 'Input pin', shape: 'pin', size: [14, 14], optionalName: true, fields: {}, vp: { element: 'InputPin' }, xmi: { type: 'uml:InputPin' } },
  outputPin: { label: 'Output pin', shape: 'pin', size: [14, 14], optionalName: true, fields: {}, vp: { element: 'OutputPin' }, xmi: { type: 'uml:OutputPin' } },
  region: { label: 'Interruptible region', shape: 'region', size: [260, 160], container: true, optionalName: true, fields: {}, vp: { element: 'InterruptibleActivityRegion' }, xmi: { type: 'uml:InterruptibleActivityRegion' } },
  objectNode: { label: 'Object node', shape: 'box', size: [120, 46], fields: { type: 'text' }, vp: { element: 'ObjectNode' }, xmi: { type: 'uml:CentralBufferNode' } },
  partition: { label: 'Swimlane', shape: 'lane', size: [220, 360], container: true, fields: {}, vp: { element: 'ActivityPartition' }, xmi: { type: 'uml:ActivityPartition' } },
  lifeline: { label: 'Lifeline', shape: 'lifeline', size: [120, 320], fields: { type: 'text' }, vp: { element: 'InteractionLifeLine' }, xmi: { type: 'uml:Lifeline' } },
  actorLifeline: { label: 'Actor lifeline', shape: 'actorLifeline', size: [80, 320], fields: { type: 'text' }, vp: { element: 'InteractionActor' }, xmi: { type: 'uml:Lifeline', actor: true } },
  activation: { label: 'Activation bar', shape: 'activation', size: [14, 90], noName: true, fields: {}, vp: { element: 'Activation' }, xmi: { type: 'uml:BehaviorExecutionSpecification' } },
  fragment: { label: 'Combined fragment', shape: 'fragment', size: [300, 120], fields: { operator: 'operator', guard: 'text' }, vp: { element: 'CombinedFragment' }, xmi: { type: 'uml:CombinedFragment' } },
  node: { label: 'Node', shape: 'node', size: [48, 48], fields: { start: 'bool', accepting: 'bool' }, vp: { element: 'NCNode' }, xmi: { type: 'nc:Node' } },
  boxNode: { label: 'Box node', shape: 'rounded', size: [110, 44], fields: {}, vp: { element: 'NCBoxNode' }, xmi: { type: 'nc:BoxNode' } },
  flowCard: { label: 'Step card', shape: 'card', size: [180, 74], fields: { body: 'longText' }, vp: { element: 'NCFlowCard' }, xmi: { type: 'nc:FlowCard' } },
  flowDecision: { label: 'Decision', shape: 'flowDiamond', size: [130, 72], fields: {}, vp: { element: 'NCFlowDecision' }, xmi: { type: 'nc:FlowDecision' } },
  flowTerminal: { label: 'Start / End', shape: 'pill', size: [140, 44], fields: {}, vp: { element: 'NCFlowTerminal' }, xmi: { type: 'nc:FlowTerminal' } },
  note: { label: 'Note', shape: 'note', size: [160, 70], fields: {}, longName: true, vp: { element: 'NOTE' }, xmi: { type: 'uml:Comment' } },
};

const ELEMENT_TYPE_ALIASES = {
  diamond: 'flowDecision',
  rhombus: 'flowDecision',
  flowdecision: 'flowDecision',
  decisionnode: 'decision',
  stadium: 'flowTerminal',
  pill: 'flowTerminal',
  terminal: 'flowTerminal',
  start: 'flowTerminal',
  end: 'flowTerminal',
  startend: 'flowTerminal',
  flowterminal: 'flowTerminal',
  rounded: 'boxNode',
  round: 'boxNode',
  roundedbox: 'boxNode',
  roundedrect: 'boxNode',
  boxnode: 'boxNode',
  card: 'flowCard',
  step: 'flowCard',
  stepcard: 'flowCard',
  flowcard: 'flowCard',
  process: 'flowCard',
  circle: 'node',
  oval: 'node',
  usecase: 'useCase',
  activityfinal: 'activityFinal',
  flowfinal: 'flowFinal',
  objectnode: 'objectNode',
  compositestate: 'compositeState',
  actorlifeline: 'actorLifeline',
};

export function resolveElementType(type, diagram = null) {
  if (typeof type !== 'string') return type;
  if (ELEMENTS[type]) return type;
  const key = type.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const mapped = ELEMENT_TYPE_ALIASES[key];
  if (!mapped) return type;
  if (mapped === 'flowDecision' && diagram && diagram !== 'flowchart') return 'decision';
  return mapped;
}

function elementDef(e, diagram = null) {
  return ELEMENTS[resolveElementType(e?.type, diagram)] || null;
}

export const UML_VIEWS = { visual: { label: 'Visual', icon: 'uml' }, code: { label: 'PlantUML', icon: 'code' }, split: { label: 'Both', icon: 'split' } };
export const UML_VIEW_KEY = 'notecomplete.uml.view';
export const CODE_DIAGRAMS = new Set(['class', 'package', 'useCase']);
export function savedUmlView() { try { const v = localStorage.getItem(UML_VIEW_KEY); return UML_VIEWS[v] ? v : 'visual'; } catch { return 'visual'; } }
export function saveUmlView(v) { try { if (UML_VIEWS[v]) localStorage.setItem(UML_VIEW_KEY, v); } catch {   } }
const UML_ASK_KEY = 'notecomplete.uml.ask';
export function askUmlView() { try { return localStorage.getItem(UML_ASK_KEY) !== '0'; } catch { return true; } }
export function setAskUmlView(on) { try { localStorage.setItem(UML_ASK_KEY, on ? '1' : '0'); } catch {   } }

export const HEADS = { none: 'None', open: 'Open arrow', filled: 'Filled arrow', hollowTriangle: 'Triangle', hollowDiamond: 'Hollow diamond', filledDiamond: 'Filled diamond' };
export const headsOf = (c) => {
  const def = CONNECTORS[c.type] || {};
  const p = c.props || {};
  const end = p.headTo in HEADS ? p.headTo : c.type === 'association' && p.toEnd?.navigable ? 'open' : def.end || 'none';
  const start = p.headFrom in HEADS ? p.headFrom : c.type === 'association' && p.fromEnd?.navigable ? 'open' : def.start || 'none';
  return { start, end, line: p.line === 'dashed' || p.line === 'solid' ? p.line : def.line || 'solid' };
};

export const CONNECTORS = {
  association: { label: 'Association', line: 'solid', start: 'none', end: 'none', ends: true, fields: { name: 'text', reading: 'reading' }, vp: { element: 'Association' }, xmi: { type: 'uml:Association' } },
  aggregation: { label: 'Aggregation', line: 'solid', start: 'hollowDiamond', end: 'none', ends: true, fields: { name: 'text', reading: 'reading' }, vp: { element: 'Association', aggregation: 'shared' }, xmi: { type: 'uml:Association', aggregation: 'shared' } },
  composition: { label: 'Composition', line: 'solid', start: 'filledDiamond', end: 'none', ends: true, fields: { name: 'text', reading: 'reading' }, vp: { element: 'Association', aggregation: 'composite' }, xmi: { type: 'uml:Association', aggregation: 'composite' } },
  generalization: { label: 'Generalization', line: 'solid', start: 'none', end: 'hollowTriangle', fields: {}, vp: { element: 'Generalization' }, xmi: { type: 'uml:Generalization' } },
  realization: { label: 'Realization', line: 'dashed', start: 'none', end: 'hollowTriangle', fields: {}, vp: { element: 'Realization' }, xmi: { type: 'uml:InterfaceRealization' } },
  dependency: { label: 'Dependency', line: 'dashed', start: 'none', end: 'open', fields: { name: 'text', reading: 'reading', stereotypes: 'tags' }, vp: { element: 'Dependency' }, xmi: { type: 'uml:Dependency' } },
  include: { label: 'Include', line: 'dashed', start: 'none', end: 'open', keyword: 'include', fields: {}, vp: { element: 'Include' }, xmi: { type: 'uml:Include' } },
  extend: { label: 'Extend', line: 'dashed', start: 'none', end: 'open', keyword: 'extend', drawnBack: true, fields: { condition: 'text' }, vp: { element: 'Extend' }, xmi: { type: 'uml:Extend' } },
  transition: { label: 'Transition', line: 'solid', start: 'none', end: 'open', fields: { trigger: 'text', guard: 'text', effect: 'text' }, vp: { element: 'Transition2' }, xmi: { type: 'uml:Transition' } },
  controlFlow: { label: 'Control flow', line: 'solid', start: 'none', end: 'open', fields: { guard: 'text', name: 'text' }, vp: { element: 'ControlFlow' }, xmi: { type: 'uml:ControlFlow' } },
  objectFlow: { label: 'Object flow', line: 'solid', start: 'none', end: 'open', fields: { guard: 'text', name: 'text' }, vp: { element: 'ObjectFlow' }, xmi: { type: 'uml:ObjectFlow' } },
  syncMessage: { label: 'Message', message: true, line: 'solid', start: 'none', end: 'filled', fields: { name: 'text', args: 'text', y: 'number' }, vp: { element: 'Message', kind: 'synchCall' }, xmi: { type: 'uml:Message', sort: 'synchCall' } },
  asyncMessage: { label: 'Asynchronous message', message: true, line: 'solid', start: 'none', end: 'open', fields: { name: 'text', args: 'text', y: 'number' }, vp: { element: 'Message', kind: 'asynchCall' }, xmi: { type: 'uml:Message', sort: 'asynchCall' } },
  replyMessage: { label: 'Reply', message: true, line: 'dashed', start: 'none', end: 'open', fields: { name: 'text', y: 'number' }, vp: { element: 'Message', kind: 'reply' }, xmi: { type: 'uml:Message', sort: 'reply' } },
  createMessage: { label: 'Create message', message: true, line: 'dashed', start: 'none', end: 'open', keyword: 'create', fields: { name: 'text', y: 'number' }, vp: { element: 'Message', kind: 'createMessage' }, xmi: { type: 'uml:Message', sort: 'createMessage' } },
  edge: { label: 'Arrow', line: 'solid', start: 'none', end: 'filled', fields: { name: 'text', reading: 'reading' }, vp: { element: 'NCEdge' }, xmi: { type: 'nc:Edge' } },
  line: { label: 'Line', line: 'solid', start: 'none', end: 'none', fields: { name: 'text', reading: 'reading' }, vp: { element: 'NCLine' }, xmi: { type: 'nc:Line' } },
  anchor: { label: 'Note link', line: 'dashed', start: 'none', end: 'none', fields: {}, vp: { element: 'Anchor' }, xmi: { type: 'nc:Anchor' } },
  associationClass: { label: 'Association class', line: 'dashed', start: 'none', end: 'none', toConnector: true, fields: {}, vp: { element: 'AssociationClass' }, xmi: { type: 'nc:AssociationClass' } },
};

export const hasEndTexts = (type) => { const d = CONNECTORS[type]; return !!d && !d.message && !d.toConnector && type !== 'anchor'; };


export const TEXT_STYLES = ['bold', 'italic', 'underline'];
export function cleanStyle(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {};
  for (const k of TEXT_STYLES) if (s[k] === true) out[k] = true;
  return Object.keys(out).length ? out : null;
}
export function toggleStyle(obj, key, which, on = !obj?.[key]?.[which]) {
  const next = cleanStyle({ ...(obj[key] || {}), [which]: on });
  if (next) obj[key] = next; else delete obj[key];
  return obj;
}
export function nameItalicReason(e) {
  const def = ELEMENTS[e?.type];
  if (def?.shape !== 'compartments') return '';
  if (e.props?.abstract) return 'Abstract is shown in italics';
  if (def.keyword === 'interface') return 'Interfaces are shown in italics';
  return '';
}
export const rowItalicReason = (list, r) => (list === 'operation' && r?.abstract ? 'Abstract is shown in italics' : '');
function styled(opts = {}, st) {
  const s = cleanStyle(st);
  if (!s) return opts;
  const deco = [...new Set([...(opts.deco ? opts.deco.split(' ') : []), ...(s.underline ? ['underline'] : [])])].join(' ');
  return { ...opts, weight: s.bold ? 'bold' : opts.weight, style: s.italic ? 'italic' : opts.style, deco };
}
const nameStyleOf = (e) => e?.props?.nameStyle;


const VIS = /^([+\-#~])\s*/;
const trimAll = (s) => String(s ?? '').trim();

function parseParams(text) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of String(text || '')) {
    if (ch === ',' && !depth) { out.push(cur); cur = ''; continue; }
    if ('(<['.includes(ch)) depth++;
    if (')>]'.includes(ch)) depth--;
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((p) => parseLine('param', p)).filter((p) => p.name || p.type);
}

export function parseLine(list, line) {
  let s = trimAll(line);
  if (list === 'literal') return { name: s };
  if (list === 'action') {
    const m = /^(entry|do|exit)\s*\/\s*(.*)$/i.exec(s);
    return m ? { kind: m[1].toLowerCase(), body: m[2].trim() } : { kind: 'do', body: s };
  }
  if (list === 'param') {
    const m = /^(?:(in|out|inout|return)\s+)?([^:=]*?)\s*(?::\s*([^=]*?))?\s*(?:=\s*(.*))?$/.exec(s);
    return { direction: m?.[1] || '', name: trimAll(m?.[2]), type: trimAll(m?.[3]), default: trimAll(m?.[4]) };
  }
  const rec = {};
  const flags = /^(static|abstract)\s+/i;
  for (let f; (f = flags.exec(s)); s = s.slice(f[0].length)) rec[f[1].toLowerCase()] = true;
  const v = VIS.exec(s);
  rec.visibility = v ? v[1] : '';
  if (v) s = s.slice(v[0].length);
  for (let f; (f = flags.exec(s)); s = s.slice(f[0].length)) rec[f[1].toLowerCase()] = true;
  if (list === 'operation') {
    const m = /^([^(]*)\((.*)\)\s*(?::\s*(.*))?$/.exec(s);
    if (m) return { visibility: rec.visibility, name: m[1].trim(), params: parseParams(m[2]), returns: trimAll(m[3]), static: !!rec.static, abstract: !!rec.abstract };
    return { visibility: rec.visibility, name: s.replace(/\s*:.*$/, ''), params: [], returns: trimAll(/:\s*(.*)$/.exec(s)?.[1]), static: !!rec.static, abstract: !!rec.abstract };
  }
  const m = /^([^:=[]*?)\s*(?::\s*([^=[]*?))?\s*(?:\[([^\]]*)\])?\s*(?:=\s*(.*))?$/.exec(s);
  return { visibility: rec.visibility, name: trimAll(m?.[1]), type: trimAll(m?.[2]), multiplicity: trimAll(m?.[3]), default: trimAll(m?.[4]), static: !!rec.static };
}

export function formatLine(list, r = {}, { keywords = true } = {}) {
  if (list === 'literal') return trimAll(r.name);
  if (list === 'action') return `${r.kind || 'do'} / ${trimAll(r.body)}`;
  if (list === 'param') return [r.direction && r.direction !== 'in' ? `${r.direction} ` : '', trimAll(r.name), r.type ? `: ${trimAll(r.type)}` : '', r.default ? ` = ${trimAll(r.default)}` : ''].join('');
  const vis = `${keywords && r.static ? 'static ' : ''}${keywords && r.abstract ? 'abstract ' : ''}${r.visibility ? `${r.visibility} ` : ''}`;
  if (list === 'operation') {
    const params = (r.params || []).map((p) => formatLine('param', p)).join(', ');
    return `${vis}${trimAll(r.name)}(${params})${r.returns ? `: ${trimAll(r.returns)}` : ''}`;
  }
  return `${vis}${trimAll(r.name)}${r.type ? `: ${trimAll(r.type)}` : ''}${r.multiplicity ? ` [${trimAll(r.multiplicity)}]` : ''}${r.default ? ` = ${trimAll(r.default)}` : ''}`;
}


let counter = 0;
export function newId(prefix = 'e', model = null) {
  const taken = new Set([...(model?.elements || []), ...(model?.connectors || [])].map((x) => x.id));
  let id;
  do id = `${prefix}${(++counter).toString(36)}${Math.random().toString(36).slice(2, 5)}`; while (taken.has(id));
  return id;
}

function defaultValue(kind) {
  if (kind === 'bool') return false;
  if (kind === 'tags') return [];
  if (kind === 'number') return null;
  if (kind && typeof kind === 'object' && kind.list) return [];
  if (typeof kind === 'string' && ENUMS[kind]) return ENUMS[kind][0];
  return '';
}
export function defaultProps(def) {
  return Object.fromEntries(Object.entries(def?.fields || {}).filter(([k]) => k !== 'name' || def.line).map(([k, kind]) => [k, defaultValue(kind)]));
}

export function makeElement(type, at = [40, 40], extra = {}, model = null) {
  const def = ELEMENTS[type];
  if (!def) throw Error(`Unknown UML element: ${type}`);
  const [w, h] = def.size;
  const el = { id: extra.id || newId('e', model), type, name: extra.name ?? (def.noName || def.optionalName ? '' : def.label), props: { ...defaultProps(def), ...(extra.props || {}) }, bounds: extra.bounds || [at[0], at[1], w, h], parent: extra.parent ?? null };
  if (typeof extra.modelId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(extra.modelId)) el.modelId = extra.modelId;
  return el;
}

export function makeConnector(type, from, to, extra = {}, model = null) {
  const def = CONNECTORS[type];
  if (!def) throw Error(`Unknown UML connector: ${type}`);
  const props = { ...defaultProps(def), ...(def.ends ? { fromEnd: { role: '', multiplicity: '', navigable: false }, toEnd: { role: '', multiplicity: '', navigable: type === 'association' ? false : false } } : {}), ...(extra.props || {}) };
  return { id: extra.id || newId('c', model), type, from, to, props, waypoints: extra.waypoints || [] };
}

export function normalizeModel(input) {
  const m = input && typeof input === 'object' ? input : {};
  const diagram = DIAGRAMS[m.diagram] ? m.diagram : 'class';
  const elements = (Array.isArray(m.elements) ? m.elements : []).filter((e) => e && typeof e === 'object').map((e, i) => {
    const def = ELEMENTS[e.type];
    const size = def?.size || [140, 60];
    const b = Array.isArray(e.bounds) && e.bounds.length === 4 && e.bounds.every(Number.isFinite) ? e.bounds.map(Number) : null;
    const outEl = { id: String(e.id || `e${i + 1}`), type: String(e.type || 'note'), name: String(e.name ?? ''), props: { ...defaultProps(def), ...(e.props && typeof e.props === 'object' ? e.props : {}) }, bounds: b || [NaN, NaN, size[0], size[1]], parent: e.parent ? String(e.parent) : null };
    if (typeof e.modelId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(e.modelId)) outEl.modelId = e.modelId;
    return outEl;
  });
  const ids = new Set(elements.map((e) => e.id));
  const all = (Array.isArray(m.connectors) ? m.connectors : []).filter((c) => c && typeof c === 'object');
  const plain = new Set(all.filter((c) => !CONNECTORS[c.type]?.toConnector && ids.has(String(c.from)) && ids.has(String(c.to))).map((c) => String(c.id)));
  const connectors = all.filter((c) => (CONNECTORS[c.type]?.toConnector ? ids.has(String(c.from)) && plain.has(String(c.to)) : ids.has(String(c.from)) && ids.has(String(c.to)))).map((c, i) => {
    const def = CONNECTORS[c.type];
    const base = def?.ends ? { fromEnd: { role: '', multiplicity: '', navigable: false }, toEnd: { role: '', multiplicity: '', navigable: false } } : {};
    return { id: String(c.id || `c${i + 1}`), type: String(c.type || 'association'), from: String(c.from), to: String(c.to), props: { ...defaultProps(def), ...base, ...(c.props && typeof c.props === 'object' ? c.props : {}) }, waypoints: Array.isArray(c.waypoints) ? c.waypoints.filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) : [] };
  });
  const out = { type: 'uml', version: UML_VERSION, diagram, name: String(m.name ?? ''), title: String(m.title ?? ''), badge: m.badge === undefined ? !DIAGRAMS[diagram].notUml : m.badge !== false, elements, connectors, source: m.source && typeof m.source === 'object' ? m.source : null };
  if (!out.source) delete out.source;
  if (typeof m.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(m.id)) out.id = m.id;
  if (m.origin && typeof m.origin === 'object' && !Array.isArray(m.origin)) out.origin = m.origin;
  if (typeof m.notes === 'string' && m.notes.trim()) out.notes = m.notes;
  if (Array.isArray(m.preamble) && m.preamble.length) out.preamble = m.preamble.map(String);
  if (m.style === 'plantuml' && typeof m.plantumlSvg === 'string' && m.plantumlSvg.includes('<svg')) { out.style = 'plantuml'; out.plantumlSvg = m.plantumlSvg; }
  autoLayout(out);
  return out;
}

export function autoLayout(model) {
  const loose = model.elements.filter((e) => !Number.isFinite(e.bounds[0]) || !Number.isFinite(e.bounds[1]));
  if (!loose.length) return model;
  const placed = model.elements.filter((e) => !loose.includes(e));
  let y0 = placed.length ? Math.max(...placed.map((e) => e.bounds[1] + e.bounds[3])) + 40 : 40;
  if (model.diagram === 'sequence') {
    let x = placed.length ? Math.max(...placed.map((e) => e.bounds[0] + e.bounds[2])) + 40 : 40;
    for (const e of loose.filter((q) => ELEMENTS[q.type]?.shape?.toLowerCase().includes('lifeline'))) { e.bounds[0] = x; e.bounds[1] = 40; x += e.bounds[2] + 50; }
  }
  const rest = loose.filter((e) => !Number.isFinite(e.bounds[0]));
  let x = 40, rowH = 0, col = 0;
  for (const e of rest) {
    if (col === 4) { col = 0; x = 40; y0 += rowH + 50; rowH = 0; }
    e.bounds[0] = x; e.bounds[1] = y0;
    x += e.bounds[2] + 60; rowH = Math.max(rowH, e.bounds[3]); col++;
  }
  if (model.diagram === 'sequence') {
    let y = 110;
    for (const c of model.connectors) if (CONNECTORS[c.type]?.message) { if (!Number.isFinite(c.props.y)) c.props.y = y; y = c.props.y + 40; }
  }
  return model;
}

export function starterModel(diagram = 'class') {
  const m = { type: 'uml', version: UML_VERSION, diagram, name: '', badge: !DIAGRAMS[diagram]?.notUml, elements: [], connectors: [] };
  const el = (type, x, y, extra = {}) => { const e = makeElement(type, [x, y], extra, m); m.elements.push(e); return e; };
  const link = (type, a, b, extra = {}) => { const c = makeConnector(type, a.id, b.id, extra, m); m.connectors.push(c); return c; };
  if (diagram === 'full') {
    const u = el('actor', 20, 40, { name: 'Member' });
    const a = el('useCase', 130, 60, { name: 'Borrow book' });
    const c = el('class', 340, 40, { name: 'Loan' });
    link('association', u, a);
    link('dependency', a, c);
  } else if (diagram === 'useCase') {
    const sys = el('system', 140, 20, { name: 'Library', bounds: [140, 20, 260, 220] });
    const u = el('actor', 30, 70, { name: 'Member' });
    const a = el('useCase', 195, 70, { name: 'Borrow book', parent: sys.id });
    const b = el('useCase', 195, 160, { name: 'Check account', parent: sys.id });
    link('association', u, a);
    link('include', a, b);
  } else if (diagram === 'class') {
    const a = el('class', 20, 20, { name: 'Book', props: { attributes: [parseLine('attribute', '- isbn: String'), parseLine('attribute', '- title: String')], operations: [parseLine('operation', '+ lend(to: Member): void')] } });
    const b = el('class', 300, 20, { name: 'Member', props: { attributes: [parseLine('attribute', '- name: String')], operations: [] } });
    const c = el('class', 20, 200, { name: 'EBook', props: { attributes: [parseLine('attribute', '- url: String')], operations: [] } });
    a.bounds[2] = 200;
    link('association', a, b, { props: { name: 'borrows', fromEnd: { role: '', multiplicity: '0..*', navigable: false }, toEnd: { role: '', multiplicity: '0..1', navigable: true } } });
    link('generalization', c, a);
  } else if (diagram === 'package') {
    const dom = el('package', 20, 20, { name: 'Domain', bounds: [20, 20, 440, 240] });
    const users = el('package', 45, 70, { name: 'Users', bounds: [45, 70, 170, 150], parent: dom.id });
    const orders = el('package', 255, 70, { name: 'Orders', bounds: [255, 70, 180, 150], parent: dom.id });
    const u = el('class', 70, 130, { name: 'Member', bounds: [70, 130, 120, 60], parent: users.id });
    const o = el('class', 285, 130, { name: 'Loan', bounds: [285, 130, 120, 60], parent: orders.id });
    link('dependency', orders, users, { props: { name: 'uses' } });
    link('dependency', o, u);
  } else if (diagram === 'state') {
    const i = el('initial', 30, 48);
    const a = el('state', 100, 30, { name: 'Ready' });
    const b = el('state', 320, 30, { name: 'Running', props: { actions: [parseLine('action', 'entry / start timer')] } });
    const f = el('final', 506, 46);
    link('transition', i, a);
    link('transition', a, b, { props: { trigger: 'dispatch', guard: '', effect: '' } });
    link('transition', b, f, { props: { trigger: 'exit', guard: '', effect: '' } });
  } else if (diagram === 'activity') {
    const i = el('initial', 98, 20);
    const a = el('action', 40, 80, { name: 'Receive order' });
    const d = el('decision', 92, 170);
    const b = el('action', 220, 160, { name: 'Reject order' });
    const c = el('action', 40, 250, { name: 'Ship order' });
    const f = el('activityFinal', 96, 340);
    link('controlFlow', i, a);
    link('controlFlow', a, d);
    link('controlFlow', d, b, { props: { guard: 'not in stock' } });
    link('controlFlow', d, c, { props: { guard: 'in stock' } });
    link('controlFlow', c, f);
  } else if (diagram === 'graph') {
    const [r, a, b, c, d] = ['10', '5', '15', '3', '7'].map((name) => el('node', 0, 0, { name }));
    link('line', r, a); link('line', r, b); link('line', a, c); link('line', a, d);
    treeLayout(m);
  } else if (diagram === 'flowchart') {
    const s1 = el('flowCard', 20, 20, { name: '1. Input & Check', props: { body: 'Load data\nVerify types', color: '#2563eb' } });
    const s2 = el('flowCard', 230, 20, { name: '2. Transform', props: { body: 'Clean values\nDerive variables', color: '#059669' } });
    const s3 = el('flowCard', 440, 20, { name: '3. Choose Method', props: { body: 'Branch by case\nRun analysis', color: '#d97706' } });
    const b1 = el('flowCard', 110, 140, { name: 'Option A', props: { body: '• Step one\n• Step two', color: '#64748b' } });
    const b2 = el('flowCard', 360, 140, { name: 'Option B', props: { body: '• Alternate path\n• Verify result', color: '#dc2626' } });
    link('edge', s1, s2);
    link('edge', s2, s3);
    link('edge', s3, b1);
    link('edge', s3, b2);
  } else if (diagram === 'sequence') {
    const u = el('actorLifeline', 20, 20, { name: 'Member', bounds: [20, 20, 80, 260] });
    const a = el('lifeline', 160, 20, { name: ':Library', bounds: [160, 20, 120, 260] });
    const b = el('lifeline', 340, 20, { name: ':Catalog', bounds: [340, 20, 120, 260] });
    link('syncMessage', u, a, { props: { name: 'borrow', args: 'isbn', y: 120 } });
    link('syncMessage', a, b, { props: { name: 'find', args: 'isbn', y: 160 } });
    link('replyMessage', b, a, { props: { name: 'book', y: 200 } });
    link('replyMessage', a, u, { props: { name: 'ok', y: 240 } });
    el('activation', 53, 112, { bounds: [53, 112, 14, 138] });
    el('activation', 213, 112, { bounds: [213, 112, 14, 134] });
    el('activation', 393, 152, { bounds: [393, 152, 14, 54] });
  }
  return m;
}

export function treeLayout(model, { gapX = 30, gapY = 60, origin = [40, 40] } = {}) {
  const joins = model.connectors.filter((c) => c.type !== 'anchor' && c.from !== c.to);
  const children = new Map(), hasParent = new Set();
  for (const c of joins) {
    if (hasParent.has(c.to)) continue;
    if (!children.has(c.from)) children.set(c.from, []);
    children.get(c.from).push(c.to);
    hasParent.add(c.to);
  }
  const inTree = new Set(joins.flatMap((c) => [c.from, c.to]));
  const byId = new Map(model.elements.map((e) => [e.id, e]));
  const roots = model.elements.filter((e) => inTree.has(e.id) && !hasParent.has(e.id));
  if (!roots.length && inTree.size) roots.push(byId.get(joins[0].from));
  const seen = new Set();
  let nextX = origin[0];
  const levelH = Math.max(...model.elements.filter((e) => inTree.has(e.id)).map((e) => fitBounds(e)[3]), 40) + gapY;
  const place = (e, depth) => {
    seen.add(e.id);
    const [, , w, h] = fitBounds(e);
    const kids = (children.get(e.id) || []).map((id) => byId.get(id)).filter((k) => k && !seen.has(k.id));
    let mid;
    if (!kids.length) { mid = nextX + w / 2; nextX += w + gapX; }
    else { const xs = kids.map((k) => place(k, depth + 1)); mid = (xs[0] + xs[xs.length - 1]) / 2; nextX = Math.max(nextX, mid + w / 2 + gapX); }
    e.bounds = [Math.round(mid - w / 2), Math.round(origin[1] + depth * levelH + (levelH - gapY - h) / 2), e.bounds[2], e.bounds[3]];
    return mid;
  };
  for (const r of roots) if (!seen.has(r.id)) place(r, 0);
  for (const id of inTree) if (!seen.has(id) && byId.get(id)) place(byId.get(id), 0);
  for (const c of joins) c.waypoints = [];
  return model;
}

export const umlName = (model) => {
  const d = DIAGRAMS[model?.diagram];
  if (!d) return 'UML diagram';
  if (d.notUml) return d.label;
  return `UML ${d.label.replace(/ diagram$/, '').toLowerCase()} diagram`;
};


const FONT = 13, LINE = 17, PAD = 8, CHAR = 0.55;
const textWidth = (s, size = FONT, st = null) => String(s ?? '').length * size * CHAR * (st?.bold ? 1.08 : 1);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (v) => Math.round(v * 10) / 10;
const INK = '#1f2328', FILL = '#ffffff', SOFT = '#fff8dc', MUTED = '#57606a';

function text(x, y, s, { anchor = 'middle', weight = '', style = '', size = FONT, fill = INK, deco = '' } = {}) {
  if (s === '' || s == null) return '';
  return `<text x="${n(x)}" y="${n(y)}" font-size="${size}" text-anchor="${anchor}"${weight ? ` font-weight="${weight}"` : ''}${style ? ` font-style="${style}"` : ''}${deco ? ` text-decoration="${deco}"` : ''} fill="${fill}">${esc(s)}</text>`;
}
const stereo = (list) => (Array.isArray(list) ? list : String(list || '').split(',')).map((s) => String(s).trim()).filter(Boolean).map((s) => `«${s}»`).join(' ');
function wrap(s, width, size = FONT) {
  const max = Math.max(4, Math.floor(width / (size * CHAR)));
  const out = [];
  for (const para of String(s ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}
const lines = (arr, x, y, opts) => arr.map((s, i) => text(x, y + i * LINE, s, opts)).join('');
const actionLines = (acts, x, y) => acts.map((a, i) => text(x, y + i * LINE, formatLine('action', a), styled({ anchor: 'start' }, a.style))).join('');

function compartmentLines(e, key) {
  const list = { attributes: 'attribute', operations: 'operation', literals: 'literal' }[key];
  return (e.props?.[key] || []).map((r) => ({ text: formatLine(list, r, { keywords: false }), underline: !!r.static, italic: !!r.abstract, style: cleanStyle(r.style) }));
}

function shownCompartments(e, def, h0) {
  const headCount = (def.keyword ? 1 : 0) + (e.props?.stereotypes?.length ? 1 : 0) + 1;
  const all = (def.compartments || []).map((key) => ({ key, lines: compartmentLines(e, key) }));
  const fullH = headCount * LINE + PAD + all.reduce((s, c) => s + Math.max(1, c.lines.length) * LINE + PAD, 0) + 4;
  if (h0 >= fullH) return all;
  return all.filter((c) => c.lines.length > 0);
}

function compartmentLayout(e) {
  const def = ELEMENTS[e?.type];
  if (def?.shape !== 'compartments') return null;
  const b = fitBounds(e), k = textScale(e);
  const [x, y] = b, w = b[2] / k, h = b[3] / k;
  const heads = (def.keyword ? 1 : 0) + (e.props?.stereotypes?.length ? 1 : 0) + 1;
  let cy = y + PAD + FONT - 2 + heads * LINE + PAD / 2 - LINE + 4;
  const nameBottom = cy, parts = [];
  for (const { key, lines: ls } of shownCompartments(e, def, h)) {
    const rows = ls.length, bottom = cy + Math.max(1, rows) * LINE + PAD;
    parts.push({ key, list: { attributes: 'attribute', operations: 'operation', literals: 'literal' }[key], top: cy, bottom, rows });
    cy = bottom;
  }
  return { x, y, w, h, k, nameBottom, parts };
}
export function compartmentRow(e, key, index) {
  const L = compartmentLayout(e), part = L?.parts.find((p) => p.key === key);
  if (!part) return null;
  const { x, y, w, k } = L, i = Math.max(0, Math.min(part.rows, index));
  return [x + 2 * k, y + (part.top + LINE * i + 2 - y) * k, (w - 4) * k, (LINE + 2) * k];
}
export function compartmentAt(e, pt) {
  const L = compartmentLayout(e);
  if (!L) return null;
  const { x, y, w, h, k } = L;
  const lx = x + (pt[0] - x) / k, ly = y + (pt[1] - y) / k;
  if (lx < x || lx > x + w || ly < y || ly > y + h) return null;
  if (ly < L.nameBottom || !L.parts.length) return { part: 'name' };
  const part = L.parts.find((p, i) => ly < p.bottom || i === L.parts.length - 1);
  return { part: part.key, list: part.list, index: Math.max(0, Math.min(part.rows, Math.floor((ly - part.top - 2) / LINE))) };
}

export const textScale = (item) => { const s = Number(item?.props?.textScale); return s > 0.2 && s < 5 ? s : 1; };
export function fitBounds(e) {
  const s = textScale(e);
  if (s === 1) return fitRaw(e);
  const [x, y, w, h] = e.bounds;
  const inner = fitRaw({ ...e, bounds: [x, y, w / s, h / s] });
  return [x, y, inner[2] * s, inner[3] * s];
}
const HEX = /^#[0-9a-f]{6}$/i;
export const itemColor = (item) => (HEX.test(item?.props?.color || '') ? item.props.color : null);
function tint(hex, share = 0.16) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${c.map((v) => Math.round(255 - (255 - v) * share).toString(16).padStart(2, '0')).join('')}`;
}
function recolor(svg, color, { fill = true } = {}) {
  if (!color) return svg;
  let out = svg.replaceAll(`stroke="${INK}"`, `stroke="${color}"`);
  if (fill) out = out.replaceAll(`fill="${FILL}"`, `fill="${tint(color)}"`).replaceAll(`fill="${SOFT}"`, `fill="${tint(color, 0.24)}"`);
  return out;
}
function fitRaw(e) {
  const def = elementDef(e);
  const [x, y, w0, h0] = e.bounds;
  let w = w0, h = h0;
  if (def?.shape === 'compartments') {
    const head = [def.keyword ? `«${def.keyword}»` : '', stereo(e.props?.stereotypes), e.name].filter(Boolean);
    const shown = shownCompartments(e, def, h0);
    const comps = shown.map((c) => c.lines);
    const widest = Math.max(
      ...head.map((s, i) => textWidth(s, FONT, i === head.length - 1 ? { bold: true } : null) + 2 * PAD),
      ...comps.flat().map((l) => textWidth(l.text, FONT, l.style) + 2 * PAD),
      60,
    );
    w = Math.max(w, widest);
    h = Math.max(h, head.length * LINE + PAD + comps.reduce((s, c) => s + Math.max(1, c.length) * LINE + PAD, 0) + 4);
  } else if (def?.shape === 'state') {
    const acts = (e.props?.actions || []).length;
    w = Math.max(w, textWidth(e.name, FONT, { bold: true }) + 2 * PAD + 10, ...(e.props?.actions || []).map((a) => textWidth(formatLine('action', a), FONT, a.style) + 2 * PAD));
    h = Math.max(h, LINE + 2 * PAD + (acts ? acts * LINE + PAD : 0));
  } else if (def?.shape === 'node') {
    const need = textWidth(e.name, FONT, nameStyleOf(e)) + 14;
    if (need > w) { w = need; h = Math.max(h, Math.min(need, h * 1.4)); }
  } else if (def?.shape === 'card') {
    const titleLs = wrap(e.name, w - 2 * PAD);
    const bodyText = String(e.props?.body || '').trim();
    const bodyLs = bodyText ? wrap(bodyText, w - 2 * PAD, FONT - 1.5) : [];
    const needH = PAD + titleLs.length * LINE + (bodyLs.length ? 4 + bodyLs.length * (LINE - 2) : 0) + PAD;
    h = Math.max(h, needH);
  } else if (def?.shape === 'flowDiamond') {
    const ls = wrap(e.name, Math.max(40, w * 0.62));
    h = Math.max(h, ls.length * LINE + 26);
  } else if (def?.shape === 'pill') {
    const ls = wrap(e.name, w - 2 * PAD - 8);
    h = Math.max(h, ls.length * LINE + 2 * PAD);
  } else if (def?.shape === 'note') {
    const ls = wrap(e.name, w - 2 * PAD - 6, FONT - 1);
    h = Math.max(h, ls.length * (LINE - 2) + 2 * PAD);
  } else if (def?.shape === 'ellipse' || def?.shape === 'rounded' || def?.shape === 'box') {
    const tight = def.shape === 'rounded' || def.shape === 'box';
    const ls = wrap(e.name, w - (tight ? PAD : 2 * PAD) - (def.shape === 'ellipse' ? 20 : 0));
    h = Math.max(h, ls.length * LINE + (tight ? PAD : 2 * PAD) + (def.shape === 'ellipse' ? 16 : 0) + (e.props?.type ? LINE : 0));
  }
  return [x, y, w, h];
}

function folderTabWidth(e, width, scale = 1) {
  const title = textWidth(e.name, FONT, { bold: true }) + 2 * PAD;
  return Math.min(width, Math.max(50, title) * scale);
}

function shapeCornerRadius(shape, w, h) {
  if (shape === 'pill') return Math.min(w / 2, h / 2);
  if (shape === 'rounded') return Math.min(16, w / 2, h / 2);
  if (shape === 'card') return Math.min(10, w / 2, h / 2);
  if (shape === 'state') return Math.min(12, w / 2, h / 2);
  if (shape === 'composite') return Math.min(14, w / 2, h / 2);
  return 0;
}

function pointInsideShape(e, b, pt, margin = 1.5) {
  const [x, y, w, h] = b;
  const cx = x + w / 2, cy = y + h / 2;
  const hw = w / 2 + margin, hh = h / 2 + margin;
  const dx = pt[0] - cx, dy = pt[1] - cy;
  const shape = elementDef(e)?.shape;
  if (shape === 'node' || shape === 'ellipse' || shape === 'dot' || shape === 'bullseye' || shape === 'flowFinal' || shape === 'history') {
    return (dx * dx) / (hw * hw || 1) + (dy * dy) / (hh * hh || 1) <= 1;
  }
  if (shape === 'diamond' || shape === 'flowDiamond') {
    return Math.abs(dx) / (hw || 1) + Math.abs(dy) / (hh || 1) <= 1;
  }
  return Math.abs(dx) <= hw && Math.abs(dy) <= hh;
}

function rayCircleHit(ox, oy, dx, dy, cx, cy, r) {
  const fx = ox - cx, fy = oy - cy;
  const a = dx * dx + dy * dy;
  if (!a) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t1 = (-b + s) / (2 * a);
  const t2 = (-b - s) / (2 * a);
  const pos = [t1, t2].filter((t) => t >= 0);
  if (!pos.length) return null;
  return Math.max(...pos);
}

function clip(e, b, toward, origin = null) {
  const [x, y, w, h] = b, cx = x + w / 2, cy = y + h / 2;
  const ox = origin ? origin[0] : cx, oy = origin ? origin[1] : cy;
  let dx = toward[0] - ox, dy = toward[1] - oy;
  if (!dx && !dy) return [ox, oy];
  const shape = elementDef(e)?.shape;
  if (shape === 'node' || shape === 'ellipse' || shape === 'dot' || shape === 'bullseye' || shape === 'flowFinal' || shape === 'history') {
    const rx = Math.max(1e-6, w / 2), ry = Math.max(1e-6, h / 2);
    const fx = (ox - cx) / rx, fy = (oy - cy) / ry;
    const ux = dx / rx, uy = dy / ry;
    const a = ux * ux + uy * uy;
    const bb = 2 * (fx * ux + fy * uy);
    const cc = fx * fx + fy * fy - 1;
    const disc = bb * bb - 4 * a * cc;
    if (disc >= 0 && a > 0) {
      const t = (-bb + Math.sqrt(disc)) / (2 * a);
      if (t >= 0) return [ox + dx * t, oy + dy * t];
    }
    const t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
    return [cx + dx * t, cy + dy * t];
  }
  if (shape === 'diamond' || shape === 'flowDiamond') {
    const hw = Math.max(1e-6, w / 2), hh = Math.max(1e-6, h / 2);
    if (!origin) {
      const t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
      return [cx + dx * t, cy + dy * t];
    }
    const verts = [[cx, y], [x + w, cy], [cx, y + h], [x, cy]];
    let bestT = -1;
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = verts[i], [x2, y2] = verts[(i + 1) % 4];
      const sx = x2 - x1, sy = y2 - y1;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-9) continue;
      const t = ((x1 - ox) * sy - (y1 - oy) * sx) / denom;
      const u = ((x1 - ox) * dy - (y1 - oy) * dx) / denom;
      if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6 && t > bestT) bestT = t;
    }
    if (bestT >= 0) return [ox + dx * bestT, oy + dy * bestT];
    const t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
    return [cx + dx * t, cy + dy * t];
  }
  // Project parallel branches onto the long edge of a fork or join.
  if (shape === 'bar') {
    if (w > h && Math.abs(toward[0] - cx) <= w / 2 && Math.abs(toward[1] - cy) > h / 2) return [toward[0], cy + Math.sign(toward[1] - cy) * h / 2];
    if (h > w && Math.abs(toward[1] - cy) <= h / 2 && Math.abs(toward[0] - cx) > w / 2) return [cx + Math.sign(toward[0] - cx) * w / 2, toward[1]];
  }
  const tx = dx > 0 ? (x + w - ox) / dx : dx < 0 ? (x - ox) / dx : Infinity;
  const ty = dy > 0 ? (y + h - oy) / dy : dy < 0 ? (y - oy) / dy : Infinity;
  const tBox = Math.min(tx, ty);
  const px = ox + dx * tBox, py = oy + dy * tBox;
  if (shape === 'folder') {
    const k = textScale(e);
    const th = 18 * k;
    const tw = folderTabWidth(e, w, k);
    if (dy < 0 && Math.abs(py - y) < 0.5 && px > x + tw) {
      const tb = (y + th - oy) / dy;
      const bx = ox + dx * tb;
      if (bx >= x + tw && bx <= x + w) return [bx, y + th];
    }
    return [px, py];
  }
  const r = shapeCornerRadius(shape, w, h);
  if (r > 0) {
    const innerX = w / 2 - r, innerY = h / 2 - r;
    if (Math.abs(px - cx) > innerX + 0.01 && Math.abs(py - cy) > innerY + 0.01) {
      const ccx = cx + Math.sign(px - cx) * innerX;
      const ccy = cy + Math.sign(py - cy) * innerY;
      const tArc = rayCircleHit(ox, oy, dx, dy, ccx, ccy, r);
      if (tArc != null && tArc <= tBox + 1e-6) return [ox + dx * tArc, oy + dy * tArc];
    }
  }
  return [px, py];
}

const SHAPES = {
  compartments(e, [x, y, w, h], def) {
    const head = [def.keyword ? { s: `«${def.keyword}»` } : null, e.props?.stereotypes?.length ? { s: stereo(e.props.stereotypes) } : null, { s: e.name, bold: true, italic: !!nameItalicReason(e), st: nameStyleOf(e) }].filter(Boolean);
    const shown = shownCompartments(e, def, h);
    let out = `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>`;
    if (!shown.length) {
      const top = y + h / 2 - ((head.length - 1) * LINE) / 2 + 4.5;
      head.forEach((l, i) => { out += text(x + w / 2, top + i * LINE, l.s, styled({ weight: l.bold ? 'bold' : '', style: l.italic ? 'italic' : '' }, l.st)); });
      return out;
    }
    let cy = y + PAD + FONT - 2;
    for (const l of head) { out += text(x + w / 2, cy, l.s, styled({ weight: l.bold ? 'bold' : '', style: l.italic ? 'italic' : '' }, l.st)); cy += LINE; }
    cy += PAD / 2 - LINE + 4;
    for (const { lines: ls } of shown) {
      out += `<line x1="${n(x)}" y1="${n(cy)}" x2="${n(x + w)}" y2="${n(cy)}" stroke="${INK}" stroke-width="1"/>`;
      ls.forEach((l, i) => { out += text(x + PAD, cy + LINE * (i + 1) - 2, l.text, styled({ anchor: 'start', deco: l.underline ? 'underline' : '', style: l.italic ? 'italic' : '' }, l.style)); });
      cy += Math.max(1, ls.length) * LINE + PAD;
    }
    return out;
  },
  stickman(e, [x, y, w, h]) {
    const cx = x + w / 2, fig = Math.max(30, h - LINE - 4), r = fig * 0.13, top = y + 2;
    const neck = top + 2 * r, hip = top + fig * 0.62, arm = top + fig * 0.38, foot = top + fig;
    return `<g fill="none" stroke="${INK}" stroke-width="1.5"><circle cx="${n(cx)}" cy="${n(top + r)}" r="${n(r)}" fill="${FILL}"/><path d="M${n(cx)} ${n(neck)}V${n(hip)}M${n(cx - fig * 0.25)} ${n(arm)}H${n(cx + fig * 0.25)}M${n(cx - fig * 0.22)} ${n(foot)}L${n(cx)} ${n(hip)}L${n(cx + fig * 0.22)} ${n(foot)}"/></g>` + text(cx, y + h, e.name, styled({}, nameStyleOf(e)));
  },
  ellipse(e, [x, y, w, h]) {
    const ls = wrap(e.name, w - 2 * PAD - 20);
    const st = stereo(e.props?.stereotypes);
    const all = st ? [st, ...ls] : ls;
    const top = y + h / 2 - ((all.length - 1) * LINE) / 2 + 4.5;
    return `<ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" rx="${n(w / 2)}" ry="${n(h / 2)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + (st ? text(x + w / 2, top, st) : '') + lines(ls, x + w / 2, top + (st ? LINE : 0), styled({}, nameStyleOf(e)));
  },
  boundary(e, [x, y, w, h]) {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${FILL}" fill-opacity="0.6" stroke="${INK}" stroke-width="1.3"/>` + text(x + w / 2, y + LINE, e.name, styled({ weight: 'bold' }, nameStyleOf(e)));
  },
  folder(e, [x, y, w, h]) {
    const tw = folderTabWidth(e, w), th = 18;
    return `<path d="M${n(x)} ${n(y + th)}V${n(y)}H${n(x + tw)}V${n(y + th)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/><rect x="${n(x)}" y="${n(y + th)}" width="${n(w)}" height="${n(h - th)}" fill="${FILL}" fill-opacity="0.6" stroke="${INK}" stroke-width="1.3"/>` + text(x + PAD, y + th - 5, e.name, styled({ anchor: 'start', weight: 'bold' }, nameStyleOf(e)));
  },
  note(e, [x, y, w, h]) {
    const k = 12, ls = wrap(e.name, w - 2 * PAD - 6, FONT - 1), step = LINE - 2;
    return `<path d="M${n(x)} ${n(y)}H${n(x + w - k)}L${n(x + w)} ${n(y + k)}V${n(y + h)}H${n(x)}Z" fill="${SOFT}" stroke="${INK}" stroke-width="1.1"/><path d="M${n(x + w - k)} ${n(y)}V${n(y + k)}H${n(x + w)}" fill="none" stroke="${INK}" stroke-width="1.1"/>` + ls.map((s, i) => text(x + PAD, y + PAD + (FONT - 1) - 1 + i * step, s, styled({ anchor: 'start', size: FONT - 1 }, nameStyleOf(e)))).join('');
  },
  state(e, [x, y, w, h]) {
    const acts = e.props?.actions || [];
    const nameOpts = styled({ weight: 'bold' }, nameStyleOf(e));
    let out = `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="12" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>`;
    if (!acts.length) return out + text(x + w / 2, y + h / 2 + 4.5, e.name, nameOpts);
    out += text(x + w / 2, y + PAD + FONT - 1, e.name, nameOpts);
    const ly = y + PAD + LINE + 2;
    out += `<line x1="${n(x)}" y1="${n(ly)}" x2="${n(x + w)}" y2="${n(ly)}" stroke="${INK}"/>`;
    return out + actionLines(acts, x + PAD, ly + LINE - 2);
  },
  composite(e, [x, y, w, h]) {
    const ly = y + LINE + 6;
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="14" fill="${FILL}" fill-opacity="0.6" stroke="${INK}" stroke-width="1.3"/>` + text(x + w / 2, y + LINE, e.name, styled({ weight: 'bold' }, nameStyleOf(e))) + `<line x1="${n(x)}" y1="${n(ly)}" x2="${n(x + w)}" y2="${n(ly)}" stroke="${INK}"/>` + actionLines(e.props?.actions || [], x + PAD, ly + LINE - 2);
  },
  dot(e, [x, y, w, h]) {
    return `<circle cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" r="${n(Math.min(w, h) / 2)}" fill="${INK}"/>`;
  },
  bullseye(e, [x, y, w, h]) {
    const r = Math.min(w, h) / 2;
    return `<circle cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" r="${n(r)}" fill="${FILL}" stroke="${INK}" stroke-width="1.5"/><circle cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" r="${n(r * 0.62)}" fill="${INK}"/>`;
  },
  flowFinal(e, [x, y, w, h]) {
    const r = Math.min(w, h) / 2, cx = x + w / 2, cy = y + h / 2, k = r * 0.7;
    return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${FILL}" stroke="${INK}" stroke-width="1.5"/><path d="M${n(cx - k)} ${n(cy - k)}L${n(cx + k)} ${n(cy + k)}M${n(cx + k)} ${n(cy - k)}L${n(cx - k)} ${n(cy + k)}" stroke="${INK}" stroke-width="1.5"/>`;
  },
  history(e, [x, y, w, h]) {
    const r = Math.min(w, h) / 2;
    return `<circle cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" r="${n(r)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + text(x + w / 2, y + h / 2 + 4.5, e.props?.historyKind === 'deep' ? 'H*' : 'H', { weight: 'bold' });
  },
  diamond(e, [x, y, w, h]) {
    const cx = x + w / 2, cy = y + h / 2;
    return `<path d="M${n(cx)} ${n(y)}L${n(x + w)} ${n(cy)}L${n(cx)} ${n(y + h)}L${n(x)} ${n(cy)}Z" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + (e.name ? text(cx, y - 6, e.name, styled({ size: FONT - 1 }, nameStyleOf(e))) : '');
  },
  pin(e, [x, y, w, h]) {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + (e.name ? text(x + w + 4, y - 3, e.name, styled({ anchor: 'start', size: FONT - 2 }, nameStyleOf(e))) : '');
  },
  region(e, [x, y, w, h]) {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="10" fill="none" stroke="${INK}" stroke-width="1.3" stroke-dasharray="7 5"/>` + (e.name ? text(x + PAD, y + LINE, e.name, styled({ anchor: 'start', size: FONT - 1 }, nameStyleOf(e))) : '');
  },
  activation(e, [x, y, w, h]) {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>`;
  },
  bar(e, [x, y, w, h]) {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="2" fill="${INK}"/>`;
  },
  rounded(e, [x, y, w, h]) {
    const ls = wrap(e.name, w - PAD);
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(Math.min(16, h / 2))}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + lines(ls, x + w / 2, y + h / 2 - ((ls.length - 1) * LINE) / 2 + 4.5, styled({}, nameStyleOf(e)));
  },
  card(e, [x, y, w, h]) {
    const titleLs = wrap(e.name, w - 2 * PAD);
    const bodyText = String(e.props?.body || '').trim();
    const bodyLs = bodyText ? wrap(bodyText, w - 2 * PAD, FONT - 1.5) : [];
    const bodyStep = LINE - 2;
    const totalH = titleLs.length * LINE + (bodyLs.length ? 4 + bodyLs.length * bodyStep : 0);
    const startY = y + (h - totalH) / 2 + FONT - 1;
    const titleColor = itemColor(e) || INK;
    let out = `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="10" fill="${FILL}" stroke="${INK}" stroke-width="1.6"/>`;
    out += lines(titleLs, x + w / 2, startY, styled({ weight: 'bold', fill: titleColor }, nameStyleOf(e)));
    if (bodyLs.length) {
      const by = startY + (titleLs.length - 1) * LINE + 4 + bodyStep;
      out += bodyLs.map((s, i) => text(x + w / 2, by + i * bodyStep, s, { size: FONT - 1.5, fill: MUTED })).join('');
    }
    return out;
  },
  flowDiamond(e, [x, y, w, h]) {
    const cx = x + w / 2, cy = y + h / 2;
    const ls = wrap(e.name, Math.max(40, w * 0.62));
    const titleColor = itemColor(e) || INK;
    return `<path d="M${n(cx)} ${n(y)}L${n(x + w)} ${n(cy)}L${n(cx)} ${n(y + h)}L${n(x)} ${n(cy)}Z" fill="${FILL}" stroke="${INK}" stroke-width="1.5"/>` + lines(ls, cx, cy - ((ls.length - 1) * LINE) / 2 + 4, styled({ weight: 'bold', fill: titleColor }, nameStyleOf(e)));
  },
  pill(e, [x, y, w, h]) {
    const ls = wrap(e.name, w - 2 * PAD - 8);
    const titleColor = itemColor(e) || INK;
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(h / 2)}" fill="${FILL}" stroke="${INK}" stroke-width="1.6"/>` + lines(ls, x + w / 2, y + h / 2 - ((ls.length - 1) * LINE) / 2 + 4.5, styled({ weight: 'bold', fill: titleColor }, nameStyleOf(e)));
  },
  box(e, [x, y, w, h]) {
    const ls = wrap(e.name, w - PAD);
    const all = e.props?.type ? [...ls, `[${e.props.type}]`] : ls;
    const top = y + h / 2 - ((all.length - 1) * LINE) / 2 + 4.5;
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + lines(ls, x + w / 2, top, styled({}, nameStyleOf(e))) + (e.props?.type ? text(x + w / 2, top + ls.length * LINE, `[${e.props.type}]`) : '');
  },
  lane(e, [x, y, w, h]) {
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${INK}" stroke-width="1.3"/><line x1="${n(x)}" y1="${n(y + 28)}" x2="${n(x + w)}" y2="${n(y + 28)}" stroke="${INK}"/>` + text(x + w / 2, y + 19, e.name, styled({ weight: 'bold' }, nameStyleOf(e)));
  },
  lifeline(e, [x, y, w, h]) {
    const head = 40, cx = x + w / 2, label = e.props?.type ? `${e.name}: ${e.props.type}` : e.name;
    return `<line x1="${n(cx)}" y1="${n(y + head)}" x2="${n(cx)}" y2="${n(y + h)}" stroke="${INK}" stroke-dasharray="6 4"/><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${head}" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>` + text(cx, y + head / 2 + 4.5, label, styled({ deco: 'underline' }, nameStyleOf(e)));
  },
  actorLifeline(e, [x, y, w, h]) {
    const cx = x + w / 2, head = 70;
    return `<line x1="${n(cx)}" y1="${n(y + head)}" x2="${n(cx)}" y2="${n(y + h)}" stroke="${INK}" stroke-dasharray="6 4"/>` + SHAPES.stickman({ ...e, name: e.props?.type ? `${e.name}: ${e.props.type}` : e.name }, [x, y, w, head - 4]);
  },
  node(e, [x, y, w, h]) {
    const cx = x + w / 2, cy = y + h / 2, rx = w / 2, ry = h / 2;
    let out = `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${FILL}" stroke="${INK}" stroke-width="1.4"/>`;
    if (e.props?.accepting) out += `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(Math.max(2, rx - 4))}" ry="${n(Math.max(2, ry - 4))}" fill="none" stroke="${INK}" stroke-width="1.2"/>`;
    if (e.props?.start) out += `<path d="M${n(x - 28)} ${n(cy)}H${n(x - 1)}" stroke="${INK}" stroke-width="1.3"/>` + mark('filled', [x - 1, cy], 1, 0);
    const ls = wrap(e.name, w - 8);
    return out + lines(ls, cx, cy - ((ls.length - 1) * LINE) / 2 + 4.5, styled({}, nameStyleOf(e)));
  },
  fragment(e, [x, y, w, h]) {
    const op = e.props?.operator || 'alt', tw = Math.max(44, textWidth(op) + 18), th = 20;
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${INK}" stroke-width="1.3"/><path d="M${n(x)} ${n(y + th)}H${n(x + tw - 8)}L${n(x + tw)} ${n(y + th - 8)}V${n(y)}" fill="${FILL}" stroke="${INK}" stroke-width="1.1"/>` + text(x + 6, y + 14, op, { anchor: 'start', weight: 'bold' }) + (e.props?.guard ? text(x + tw + 8, y + 14, `[${e.props.guard}]`, { anchor: 'start' }) : '') + (e.name ? text(x + 8, y + th + LINE, e.name, styled({ anchor: 'start', fill: MUTED }, nameStyleOf(e))) : '');
  },
};

function mark(kind, tip, ux, uy) {
  const px = -uy, py = ux, L = 12, W = 6;
  const [tx, ty] = tip;
  const p = (a, b) => `${n(tx - ux * a + px * b)} ${n(ty - uy * a + py * b)}`;
  if (kind === 'open') return `<path d="M${p(L, W)}L${n(tx)} ${n(ty)}L${p(L, -W)}" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
  if (kind === 'filled') return `<path d="M${p(L, W * 0.8)}L${n(tx)} ${n(ty)}L${p(L, -W * 0.8)}Z" fill="${INK}" stroke="${INK}"/>`;
  if (kind === 'hollowTriangle') return `<path d="M${p(14, 8)}L${n(tx)} ${n(ty)}L${p(14, -8)}Z" fill="${FILL}" stroke="${INK}" stroke-width="1.3"/>`;
  if (kind === 'hollowDiamond' || kind === 'filledDiamond') return `<path d="M${n(tx)} ${n(ty)}L${p(9, 6)}L${p(18, 0)}L${p(9, -6)}Z" fill="${kind === 'filledDiamond' ? INK : FILL}" stroke="${INK}" stroke-width="1.3"/>`;
  return '';
}
const BACK = { hollowTriangle: 14, hollowDiamond: 18, filledDiamond: 18, filled: 10 };

export function connectorLabel(c) {
  const def = CONNECTORS[c.type] || {};
  const p = c.props || {};
  const parts = [];
  if (def.keyword) parts.push(`«${def.keyword}»`);
  if (p.stereotypes?.length) parts.push(stereo(p.stereotypes));
  if (c.type === 'transition') {
    const s = `${p.trigger || ''}${p.guard ? ` [${p.guard}]` : ''}${p.effect ? ` / ${p.effect}` : ''}`.trim();
    if (s) parts.push(s);
  } else if (c.type === 'controlFlow' || c.type === 'objectFlow') {
    if (p.name) parts.push(p.name);
    if (p.guard) parts.push(`[${p.guard}]`);
  } else if (def.message) {
    if (p.name) parts.push(`${p.name}${'args' in (def.fields || {}) ? `(${p.args || ''})` : ''}`);
  } else {
    if (p.name) parts.push(p.name);
    if (c.type === 'extend' && p.condition) parts.push(`[${p.condition}]`);
  }
  return parts.join(' ');
}

export function connectorReading(c) {
  const p = c?.props || {};
  if (!('reading' in (CONNECTORS[c?.type]?.fields || {})) || !p.name) return null;
  return p.reading === 'forward' || p.reading === 'backward' ? p.reading : null;
}
const ARROW_ROOM = 13;

export function labelBox(pts, label, offset = null, { style = null, extra = 0 } = {}) {
  let best = 1, bl = -1;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l > bl) { bl = l; best = i; } }
  const mx = (pts[best][0] + pts[best - 1][0]) / 2, my = (pts[best][1] + pts[best - 1][1]) / 2;
  const horizontal = Math.abs(pts[best][1] - pts[best - 1][1]) < Math.abs(pts[best][0] - pts[best - 1][0]);
  const w = textWidth(label, FONT - 1, style) + extra;
  let x = horizontal ? mx - w / 2 : mx + 9, y = horizontal ? my - 7 : my + 4;
  if (Array.isArray(offset) && offset.length === 2 && offset.every(Number.isFinite)) { x += offset[0]; y += offset[1]; }
  const dx = pts[best][0] - pts[best - 1][0], dy = pts[best][1] - pts[best - 1][1], l = Math.hypot(dx, dy) || 1;
  return { x, y, w, dir: [dx / l, dy / l] };
}
function readingTriangle(cx, cy, ux, uy, fill) {
  const px = -uy, py = ux, L = 5, B = 4.2;
  const pt = (a, b) => `${n(cx + ux * a + px * b)} ${n(cy + uy * a + py * b)}`;
  return `<path class="uml-reading" d="M${pt(L, 0)}L${pt(-L * 0.8, B)}L${pt(-L * 0.8, -B)}Z" fill="${fill}"/>`;
}
const validOffset = (o) => Array.isArray(o) && o.length === 2 && o.every(Number.isFinite);
export function endTextBox(pts, end, text, { style = null, offset = null, under = false } = {}) {
  const at = end === 'from' ? pts[0] : pts[pts.length - 1];
  const next = end === 'from' ? pts[1] : pts[pts.length - 2];
  const l = Math.hypot(next[0] - at[0], next[1] - at[1]) || 1;
  const u = (next[0] - at[0]) / l, v = (next[1] - at[1]) / l;
  let nx = -v, ny = u;
  if (ny < -0.1 || (Math.abs(ny) <= 0.1 && nx < 0)) { nx = -nx; ny = -ny; }
  let x = at[0] + u * 14 + nx * 12, y = at[1] + v * 14 + ny * 12 + 4 + (under ? LINE - 2 : 0);
  const w = textWidth(text, FONT - 1, style);
  const anchor = Math.abs(u) > Math.abs(v) ? (u > 0 ? 'start' : 'end') : 'start';
  if (validOffset(offset)) { x += offset[0]; y += offset[1]; }
  return { x, y, anchor, w, left: anchor === 'start' ? x : x - w };
}

export function pathMiddle(pts) {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = lens.reduce((s, l) => s + l, 0) / 2;
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i] || i === lens.length - 1) { const t = lens[i] ? Math.min(1, left / lens[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; }
    left -= lens[i];
  }
  return pts[0];
}

export function connectorPath(model, c, fitted = null) {
  const byId = fitted || new Map(model.elements.map((e) => [e.id, fitBounds(e)]));
  if (CONNECTORS[c.type]?.toConnector) {
    const target = model.connectors.find((q) => q.id === c.to && !CONNECTORS[q.type]?.toConnector);
    const A = model.elements.find((e) => e.id === c.from), a = byId.get(c.from);
    const line = target && connectorPath(model, target, byId);
    if (!A || !a || !line) return null;
    const mid = pathMiddle(line), way = c.waypoints || [];
    return [clip(A, a, way[0] || mid), ...way, mid];
  }
  const A = model.elements.find((e) => e.id === c.from), B = model.elements.find((e) => e.id === c.to);
  const a = byId.get(c.from), b = byId.get(c.to);
  if (!A || !B || !a || !b) return null;
  if (CONNECTORS[c.type]?.message) {
    const y = Number.isFinite(c.props?.y) ? c.props.y : a[1] + 80;
    let ax = a[0] + a[2] / 2, bx = b[0] + b[2] / 2;
    const bar = (x, yy) => model.elements.find((e) => ELEMENTS[e.type]?.shape === 'activation' && e.bounds[0] <= x && x <= e.bounds[0] + e.bounds[2] && e.bounds[1] <= yy && yy <= e.bounds[1] + e.bounds[3]);
    if (A.id === B.id) { const r = bar(ax, y); if (r) ax = r.bounds[0] + r.bounds[2]; return [[ax, y], [ax + 40, y], [ax + 40, y + 20], [ax, y + 20]]; }
    const dir = Math.sign(bx - ax) || 1;
    const ra = bar(ax, y), rb = bar(bx, y);
    if (ra) ax = dir > 0 ? ra.bounds[0] + ra.bounds[2] : ra.bounds[0];
    if (rb) bx = dir > 0 ? rb.bounds[0] : rb.bounds[0] + rb.bounds[2];
    return [[ax, y], [bx, y]];
  }
  const mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
  const rawWay = Array.isArray(c.waypoints) ? c.waypoints : [];
  if (A.id === B.id && !rawWay.length) {
    const [x, y, w] = a;
    return [[x + w * 0.7, y], [x + w * 0.7, y - 30], [x + w + 30, y - 30], [x + w + 30, y + 20], [x + w, y + 20]];
  }
  // Drop leading waypoints inside/on A and trailing waypoints inside/on B so
  // clipping always approaches each shape boundary from the outside along the true segment.
  let lo = 0, hi = rawWay.length;
  while (lo < hi && pointInsideShape(A, a, rawWay[lo], 1.5)) lo++;
  while (hi > lo && pointInsideShape(B, b, rawWay[hi - 1], 1.5)) hi--;
  const way = rawWay.slice(lo, hi);

  const first = way[0] || mid(b), last = way[way.length - 1] || mid(a);
  if (!way.length && !rawWay.length && model.connectors.some((q) => q !== c && !q.waypoints?.length && ((q.from === c.to && q.to === c.from) || (q.from === c.from && q.to === c.to)))) {
    const [ax, ay] = mid(a), [bx, by] = mid(b), l = Math.hypot(bx - ax, by - ay) || 1;
    const ox = (-(by - ay) / l) * 7, oy = ((bx - ax) / l) * 7;
    const p = clip(A, a, [bx + ox, by + oy], [ax + ox, ay + oy]);
    const q = clip(B, b, [ax + ox, ay + oy], [bx + ox, by + oy]);
    return [p, q];
  }
  const start = clip(A, a, first), end = clip(B, b, last);
  if (!way.length && elementDef(A)?.shape === 'bar') return [start, clip(B, b, start)];
  if (!way.length && elementDef(B)?.shape === 'bar') return [clip(A, a, end), end];
  const pts = [start];
  for (const w of way) {
    if (Math.hypot(w[0] - pts[pts.length - 1][0], w[1] - pts[pts.length - 1][1]) >= 1.5) pts.push(w);
  }
  while (pts.length > 1 && Math.hypot(end[0] - pts[pts.length - 1][0], end[1] - pts[pts.length - 1][1]) < 1.5) {
    pts.pop();
  }
  pts.push(end);
  return pts;
}

export function routeAround(model, c) {
  if (CONNECTORS[c.type]?.toConnector || CONNECTORS[c.type]?.message) return null;
  const A = model.elements.find((e) => e.id === c.from), B = model.elements.find((e) => e.id === c.to);
  if (!A || !B || A === B) return null;
  const fitted = new Map(model.elements.map((e) => [e.id, fitBounds(e)]));
  const M = 16, a = fitted.get(A.id), b = fitted.get(B.id);
  const boxes = model.elements.filter((e) => !ELEMENTS[e.type]?.container).map((e) => { const [x, y, w, h] = fitted.get(e.id); return [x - M, y - M, x + w + M, y + h + M]; });
  const ports = (r) => { const [x, y, w, h] = r, cx = x + w / 2, cy = y + h / 2; return [[x - M, cy, 1], [x + w + M, cy, 0], [cx, y - M, 3], [cx, y + h + M, 2]]; };
  const from = ports(a), to = ports(b).map(([x, y, out]) => [x, y, out ^ 1]);
  const lines = [];
  for (const q of model.connectors) {
    if (q.id === c.id) continue;
    const pts = connectorPath(model, q, fitted);
    if (pts) for (let i = 1; i < pts.length; i++) lines.push([pts[i - 1], pts[i]]);
  }
  const uniq = (vals) => [...new Set(vals.map((v) => Math.round(v)))].sort((p, q) => p - q);
  const withMids = (vals) => { const out = [...vals]; for (let i = 1; i < vals.length; i++) if (vals[i] - vals[i - 1] > 2 * M) out.push((vals[i] + vals[i - 1]) / 2); return uniq(out); };
  let xs = uniq([...boxes.flatMap((r) => [r[0], r[2]]), ...from.map((p) => p[0]), ...to.map((p) => p[0])]);
  let ys = uniq([...boxes.flatMap((r) => [r[1], r[3]]), ...from.map((p) => p[1]), ...to.map((p) => p[1])]);
  if (xs.length * ys.length < 20000) { xs = withMids(xs); ys = withMids(ys); }
  const W = xs.length, H = ys.length;
  if (W * H > 90000) return null;
  const inside = (x, y) => boxes.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
  const blocked = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) blocked[j * W + i] = inside(xs[i], ys[j]) ? 1 : 0;
  const crossings = (p, q) => {
    let n = 0;
    const level = p[1] === q[1];
    for (const [s, t] of lines) {
      if (level) {
        const lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]), y = p[1];
        if ((s[1] - y) * (t[1] - y) >= 0 || s[1] === t[1]) continue;
        const x = s[0] + ((y - s[1]) * (t[0] - s[0])) / (t[1] - s[1]);
        if (x > lo && x < hi) n++;
      } else {
        const lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]), x = p[0];
        if ((s[0] - x) * (t[0] - x) >= 0 || s[0] === t[0]) continue;
        const y = s[1] + ((x - s[0]) * (t[1] - s[1])) / (t[0] - s[0]);
        if (y > lo && y < hi) n++;
      }
    }
    return n;
  };
  const idx = (x, y) => { const i = xs.indexOf(Math.round(x)), j = ys.indexOf(Math.round(y)); return i < 0 || j < 0 ? -1 : j * W + i; };
  const goal = new Map(to.map(([x, y, d]) => [idx(x, y), d]));
  const BEND = 40, CROSS = 160;
  const cost = new Float64Array(W * H * 4).fill(Infinity), back = new Int32Array(W * H * 4).fill(-1);
  const heap = [];
  const push = (f, s) => { heap.push([f, s]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const tx = b[0] + b[2] / 2, ty = b[1] + b[3] / 2;
  const h = (n) => Math.abs(xs[n % W] - tx) + Math.abs(ys[Math.floor(n / W)] - ty);
  for (const [x, y, d] of from) { const n = idx(x, y); if (n < 0 || blocked[n]) continue; cost[n * 4 + d] = 0; push(h(n), n * 4 + d); }
  const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let end = -1;
  while (heap.length) {
    const [f, s] = pop();
    const n = s >> 2, d = s & 3, g = cost[s];
    if (f - h(n) > g + 1e-6) continue;
    if (goal.get(n) === d) { end = s; break; }
    const i = n % W, j = Math.floor(n / W);
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d ^ 1)) continue;
      const ni = i + STEP[nd][0], nj = j + STEP[nd][1];
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const m = nj * W + ni;
      if (blocked[m] || inside((xs[i] + xs[ni]) / 2, (ys[j] + ys[nj]) / 2)) continue;
      const p = [xs[i], ys[j]], q = [xs[ni], ys[nj]];
      const ng = g + Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + (nd === d ? 0 : BEND) + CROSS * crossings(p, q);
      const t = m * 4 + nd;
      if (ng < cost[t]) { cost[t] = ng; back[t] = s; push(ng + h(m), t); }
    }
  }
  if (end < 0) return null;
  const path = [];
  for (let s = end; s >= 0; s = back[s]) path.unshift([xs[(s >> 2) % W], ys[Math.floor((s >> 2) / W)]]);
  const corners = (pts) => pts.filter((p, k) => k === 0 || k === pts.length - 1 || !((pts[k - 1][0] === p[0] && p[0] === pts[k + 1][0]) || (pts[k - 1][1] === p[1] && p[1] === pts[k + 1][1])));
  let way = corners(path);
  for (let k = 0; k + 2 < way.length; k++) {
    const [p, q, r] = way.slice(k, k + 3), ax = p[0] === q[0] ? 1 : 0;
    if (Math.abs(q[ax] - p[ax]) >= 4 || k + 2 === way.length - 1) continue;
    q[ax] = p[ax]; r[ax] = p[ax];
    way = corners(way.filter((_, i) => i !== k + 1));
  }
  const ca = [Math.round(a[0] + a[2] / 2), Math.round(a[1] + a[3] / 2)];
  if (way.length === 2 && ((way[0][1] === way[1][1] && way[0][1] === ca[1] && ca[1] === Math.round(ty)) || (way[0][0] === way[1][0] && way[0][0] === ca[0] && ca[0] === Math.round(tx)))) return [];
  return way.map(([x, y]) => [Math.round(x), Math.round(y)]);
}

export function renderUml(input, { ids = false, selected = [], margin = 16, badge = null } = {}) {
  const needsNormalize = !input?.elements || !input?.connectors || !input.version
    || input.elements.some((e) => !Array.isArray(e?.bounds) || e.bounds.length !== 4 || !e.bounds.every(Number.isFinite));
  const model = needsNormalize ? normalizeModel(input) : input;
  const fitted = new Map(model.elements.map((e) => [e.id, fitBounds(e)]));
  const sel = new Set(selected);
  const depth = (e) => { let d = 0, p = e.parent; const seen = new Set(); while (p && !seen.has(p)) { seen.add(p); d++; p = model.elements.find((q) => q.id === p)?.parent; } return d; };
  const order = [...model.elements].sort((a, b) => (elementDef(b, model.diagram)?.container ? 1 : 0) - (elementDef(a, model.diagram)?.container ? 1 : 0) || depth(a) - depth(b));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  let body = '', labels = '';
  for (const e of order) {
    const def = elementDef(e, model.diagram) || { shape: 'box' };
    const b = fitted.get(e.id);
    const draw = SHAPES[def.shape] || SHAPES.box;
    const attr = ids ? ` data-uml-id="${esc(e.id)}" data-uml-kind="element"` : '';
    const k = textScale(e);
    let shape = k === 1 ? draw(e, b, def) : `<g transform="translate(${n(b[0])} ${n(b[1])}) scale(${n(k * 1000) / 1000}) translate(${n(-b[0])} ${n(-b[1])})">${draw(e, [b[0], b[1], b[2] / k, b[3] / k], def)}</g>`;
    shape = recolor(shape, itemColor(e));
    body += `<g${attr}>${shape}${sel.has(e.id) ? `<rect x="${n(b[0] - 4)}" y="${n(b[1] - 4)}" width="${n(b[2] + 8)}" height="${n(b[3] + 8)}" fill="none" stroke="#0a84ff" stroke-width="2" stroke-dasharray="5 3" rx="4"/>` : ''}</g>`;
    grow(b[0], b[1]); grow(b[0] + b[2], b[1] + b[3]);
    if (def.shape === 'stickman' || def.shape === 'actorLifeline') { const w = textWidth(e.name); grow(b[0] + b[2] / 2 - w / 2, b[1]); grow(b[0] + b[2] / 2 + w / 2, b[1] + b[3] + 6); }
    if (def.shape === 'diamond' && e.name) grow(b[0], b[1] - LINE - 4);
  }
  for (const c of model.connectors) {
    const def = CONNECTORS[c.type] || CONNECTORS.association;
    const pts = connectorPath(model, c, fitted);
    if (!pts || pts.length < 2) continue;
    const draw = pts.map((p) => [...p]);
    const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    const heads = headsOf(c), endMark = heads.end, fromMark = heads.start;
    let endPrevIdx = draw.length - 2;
    while (endPrevIdx > 0 && Math.hypot(draw[draw.length - 1][0] - draw[endPrevIdx][0], draw[draw.length - 1][1] - draw[endPrevIdx][1]) < 1e-3) endPrevIdx--;
    let startNextIdx = 1;
    while (startNextIdx < draw.length - 1 && Math.hypot(draw[startNextIdx][0] - draw[0][0], draw[startNextIdx][1] - draw[0][1]) < 1e-3) startNextIdx++;
    const [eu, ev] = unit(draw[endPrevIdx], draw[draw.length - 1]);
    const [su, sv] = unit(draw[startNextIdx], draw[0]);
    const tip = [...draw[draw.length - 1]], tail = [...draw[0]];
    const endSegLen = Math.hypot(tip[0] - draw[endPrevIdx][0], tip[1] - draw[endPrevIdx][1]);
    const startSegLen = Math.hypot(draw[startNextIdx][0] - tail[0], draw[startNextIdx][1] - tail[1]);
    if (BACK[endMark] && endSegLen > 1e-3) {
      const pull = Math.min(BACK[endMark], endSegLen * 0.85);
      draw[draw.length - 1][0] -= eu * pull;
      draw[draw.length - 1][1] -= ev * pull;
    }
    if (BACK[fromMark] && startSegLen > 1e-3) {
      const pull = Math.min(BACK[fromMark], startSegLen * 0.85);
      draw[0][0] -= su * pull;
      draw[0][1] -= sv * pull;
    }
    const attr = ids ? ` data-uml-id="${esc(c.id)}" data-uml-kind="connector"` : '';
    const d = draw.map((p, i) => `${i ? 'L' : 'M'}${n(p[0])} ${n(p[1])}`).join('');
    const tone = itemColor(c), k = textScale(c);
    let g = `<path d="${d}" fill="none" stroke="${sel.has(c.id) ? '#0a84ff' : tone || INK}" stroke-width="${sel.has(c.id) ? 2.4 : 1.3}"${heads.line === 'dashed' ? ' stroke-dasharray="7 5"' : ''}/>`;
    if (ids) g += `<path d="${d}" fill="none" stroke="transparent" stroke-width="14"/>`;
    g += recolor(mark(endMark, tip, eu, ev) + mark(fromMark, tail, su, sv), tone, { fill: false });
    const endBoxes = [];
    if (def.ends) {
      const fSize = Math.round((FONT - 1) * k * 10) / 10;
      const fromLen = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const toLen = Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]);
      const overlap = (a, b) => a[0] + a[2] > b[0] && b[0] + b[2] > a[0] && a[1] + a[3] > b[1] && b[1] + b[3] > a[1];
      for (const [end, at, u, v, segLen] of [[c.props?.fromEnd, pts[0], -su, -sv, fromLen], [c.props?.toEnd, pts[pts.length - 1], -eu, -ev, toLen]]) {
        const s = [end?.role, end?.multiplicity].filter(Boolean).join('  ');
        if (!s) continue;
        const st = cleanStyle(end?.style);
        const horiz = Math.abs(u) > Math.abs(v);
        let nx = -v, ny = u;
        if (horiz) {
          if (ny < 0) { nx = -nx; ny = -ny; }
        } else {
          if (nx > 0) { nx = -nx; ny = -ny; }
        }
        const along = Math.min(14 * k, Math.max(4, segLen * 0.22));
        const perp = 11 * k;
        const w = textWidth(s, fSize, st);
        const place = (sx, sy) => {
          const ex = at[0] + u * along + sx * perp, ey = at[1] + v * along + sy * perp + 4 * k;
          const anchor = horiz ? (u > 0 ? 'start' : 'end') : (sx < 0 ? 'end' : 'start');
          const rx = anchor === 'start' ? ex : ex - w;
          return { ex, ey, anchor, rx, box: [rx - 1, ey - fSize, w + 2, fSize + 3] };
        };
        let p = place(nx, ny);
        if (endBoxes.some((b) => overlap(p.box, b))) p = place(-nx, -ny);
        endBoxes.push(p.box);
        g += text(p.ex, p.ey, s, styled({ size: fSize, anchor: p.anchor }, st));
        grow(p.rx, p.ey - fSize - 1); grow(p.rx + w, p.ey + 2);
      }
    }
    const label = connectorLabel(c);
    if (label) {
      const reading = connectorReading(c), labelStyle = cleanStyle(c.props?.labelStyle);
      const at = labelBox(pts, label, c.props?.labelOffset, { style: labelStyle, extra: reading ? ARROW_ROOM : 0 });
      if (!validOffset(c.props?.labelOffset)) {
        const obstacles = [...endBoxes];
        for (const eid of [c.from, c.to]) {
          const el = model.elements.find((q) => q.id === eid);
          if (el && !ELEMENTS[el.type]?.container && fitted.has(eid)) obstacles.push(fitted.get(eid));
        }
        const boxOf = (x, y) => {
          const cx = x + at.w / 2, cy = y - FONT / 2;
          return [cx - (at.w / 2 + 3) * k, cy - (FONT / 2) * k - 1, (at.w + 6) * k, (FONT + 3) * k];
        };
        const hits = (r) => obstacles.some((b) => r[0] + r[2] > b[0] && b[0] + b[2] > r[0] && r[1] + r[3] > b[1] && b[1] + b[3] > r[1]);
        if (hits(boxOf(at.x, at.y))) {
          const [dx, dy] = at.dir;
          let nx = dy, ny = -dx;
          if (ny > 0) { nx = -nx; ny = -ny; }
          const candidates = [
            [at.x + nx * 14 * k, at.y + ny * 14 * k],
            [at.x + nx * 24 * k, at.y + ny * 24 * k],
            [at.x - nx * 18 * k, at.y - ny * 18 * k],
            [at.x - (at.w + 14) * k, at.y],
            [at.x + (at.w + 14) * k, at.y],
          ];
          const clear = candidates.find(([cx, cy]) => !hits(boxOf(cx, cy)));
          if (clear) { at.x = clear[0]; at.y = clear[1]; }
        }
      }
      const grown = k === 1 ? '' : ` transform="translate(${n(at.x + at.w / 2)} ${n(at.y - FONT / 2)}) scale(${n(k * 1000) / 1000}) translate(${n(-(at.x + at.w / 2))} ${n(-(at.y - FONT / 2))})"`;
      let words = text(at.x + at.w / 2, at.y, label, styled({ anchor: 'middle', size: FONT - 1, fill: tone || INK }, labelStyle));
      if (reading) {
        const [ux, uy] = reading === 'forward' ? at.dir : [-at.dir[0], -at.dir[1]];
        const after = ux > -0.35;
        const tw = at.w - ARROW_ROOM;
        words = text(after ? at.x + tw / 2 : at.x + ARROW_ROOM + tw / 2, at.y, label, styled({ anchor: 'middle', size: FONT - 1, fill: tone || INK }, labelStyle))
          + readingTriangle(after ? at.x + at.w - 5 : at.x + 5, at.y - 4, ux, uy, tone || INK);
      }
      labels += `<g${ids ? ` data-uml-id="${esc(c.id)}" data-uml-kind="label"` : ''}${grown}><rect x="${n(at.x - 3)}" y="${n(at.y - FONT + 1)}" width="${n(at.w + 6)}" height="${FONT + 3}" rx="2" fill="${FILL}"${sel.has(c.id) ? ' stroke="#0a84ff" stroke-width="1"' : ''}/>${words}</g>`;
      grow(at.x + at.w / 2 - (at.w / 2 + 3) * k, at.y - FONT / 2 - (FONT / 2) * k - 1); grow(at.x + at.w / 2 + (at.w / 2 + 3) * k, at.y - FONT / 2 + (FONT / 2 + 3) * k);
    }
    if (hasEndTexts(c.type)) {
      for (const end of ['from', 'to']) {
        const s = String(c.props?.[`${end}Text`] ?? '').trim();
        if (!s) continue;
        const st = cleanStyle(c.props?.[`${end}TextStyle`]);
        const side = c.props?.[`${end}End`];
        const at = endTextBox(pts, end, s, { style: st, offset: c.props?.[`${end}TextOffset`], under: !!(def.ends && (side?.role || side?.multiplicity)) });
        labels += `<g${ids ? ` data-uml-id="${esc(c.id)}" data-uml-kind="endText" data-uml-end="${end}"` : ''}><rect x="${n(at.left - 2)}" y="${n(at.y - FONT + 1)}" width="${n(at.w + 4)}" height="${FONT + 3}" rx="2" fill="${FILL}" fill-opacity="0.85"/>${text(at.x, at.y, s, styled({ anchor: at.anchor, size: FONT - 1, fill: tone || INK }, st))}</g>`;
        grow(at.left - 2, at.y - FONT); grow(at.left + at.w + 2, at.y + 3);
      }
    }
    for (const p of pts) grow(p[0], p[1]);
    body += `<g${attr}>${g}</g>`;
  }
  if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; x1 = 200; y1 = 100; }
  x0 -= margin; y0 -= margin; x1 += margin; y1 += margin;
  const title = model.title || '';
  const showBadge = badge ?? model.badge !== false;
  if (title) y0 -= LINE + 6;
  else if (showBadge) y0 -= 16;
  const W = x1 - x0, H = y1 - y0;
  let head = title ? text(x0 + W / 2, y0 + LINE, title, { weight: 'bold', size: FONT + 2 }) : '';
  if (showBadge) head += `<g class="uml-badge"><rect x="${n(x1 - 38)}" y="${n(y0 + 4)}" width="34" height="15" rx="4" fill="#eef2ff" stroke="#8b95c9" stroke-width="0.8"/>${text(x1 - 21, y0 + 15, 'UML', { size: 9.5, weight: 'bold', fill: '#4b5596' })}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x0)} ${n(y0)} ${n(W)} ${n(H)}" width="${n(W)}" height="${n(H)}"><rect x="${n(x0)}" y="${n(y0)}" width="${n(W)}" height="${n(H)}" fill="${FILL}"/><g font-family="Helvetica, Arial, sans-serif">${head}${body}${labels}</g></svg>`;
  return { svg, width: W, height: H, box: [x0, y0, W, H] };
}


export const SHAPE_ICONS = {
  stickman: 'M12 3.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM12 8v7M7 10.5h10M8 20.5l4-5.5 4 5.5',
  ellipse: 'M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6Z',
  boundary: 'M3 4h18v16H3zM8 8h8',
  compartments: 'M4 3h16v18H4zM4 8h16M4 14h16M7 11h6M7 17h8',
  folder: 'M3 6V3h7v3M3 6h18v14H3z',
  note: 'M4 3h12l4 4v14H4zM16 3v4h4M7 11h9M7 15h6',
  state: 'M7 5h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4ZM3 11h18',
  composite: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM3 8h18M8 12h4v4H8zM14 13h3',
  dot: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  bullseye: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  flowFinal: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM7 7l10 10M17 7 7 17',
  history: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM9.5 8.5v7M14.5 8.5v7M9.5 12h5',
  diamond: 'M12 3l9 9-9 9-9-9Z',
  bar: 'M3 10.5h18v3H3z',
  rounded: 'M7 6h10a5 5 0 0 1 0 12H7A5 5 0 0 1 7 6Z',
  card: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 9h10M7 13h7M7 16h9',
  flowDiamond: 'M12 3l9 9-9 9-9-9ZM8.5 12h7',
  pill: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6Z',
  box: 'M4 7h16v10H4z',
  lane: 'M4 3h16v18H4zM4 7h16M12 3v18',
  lifeline: 'M6 3h12v6H6zM12 9v12',
  actorLifeline: 'M12 2.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6ZM12 6v4M9 8h6M9.5 12.5 12 10l2.5 2.5M12 14v1.5M12 18v1.5M12 22v.5',
  fragment: 'M3 4h18v16H3zM3 9h6l2-2V4',
  pin: 'M4 8h11v8H4zM15 10h3v4h-3zM18 12h3',
  region: 'M4 6h16v12H4z M8 10l3 3-2 1 4 3',
  activation: 'M12 2v4M12 18v4M9.5 6h5v12h-5z',
  node: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm-3 7h6',
};
export const CONNECTOR_ICONS = {
  none: 'M4 20 20 4',
  open: 'M4 20 20 4M13 4h7v7',
  filled: 'M4 20 15 9M13 5.5 20 4l-1.5 7Z',
  hollowTriangle: 'M4 20 15 9M13.2 7.2 20 4l-3.2 6.8Z',
  hollowDiamond: 'M4 20 14.5 9.5M14.5 9.5 15.6 5.6 19.5 4.5 18.4 8.4Z',
  filledDiamond: 'M4 20 14.5 9.5M14.5 9.5 15.6 5.6 19.5 4.5 18.4 8.4Z',
};
const FILLED_ICONS = new Set(['filled', 'filledDiamond']);

const iconMark = (type) => { const def = CONNECTORS[type] || {}; return def.start && def.start !== 'none' ? def.start : def.end || 'none'; };
const TYPE_ICONS = {
  initial: 'M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11Z',
};
export function iconPath(kind, type) {
  if (kind === 'element') return TYPE_ICONS[type] || SHAPE_ICONS[ELEMENTS[type]?.shape] || SHAPE_ICONS.box;
  return CONNECTOR_ICONS[iconMark(type)] || CONNECTOR_ICONS.none;
}
export function umlIcon(kind, type, doc = globalThis.document) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const path = doc.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', iconPath(kind, type));
  if (kind === 'connector' && CONNECTORS[type]?.drawnBack) path.setAttribute('transform', 'rotate(180 12 12)');
  if (kind === 'connector' && CONNECTORS[type]?.line === 'dashed') path.setAttribute('stroke-dasharray', '3 2.5');
  if ((kind === 'element' && ['dot', 'bar'].includes(ELEMENTS[type]?.shape)) || (kind === 'connector' && FILLED_ICONS.has(iconMark(type)))) path.setAttribute('fill', 'currentColor');
  svg.append(path);
  const keyword = kind === 'connector' && CONNECTORS[type]?.keyword;
  if (keyword) {
    const t = doc.createElementNS(svg.namespaceURI, 'text');
    for (const [k, v] of Object.entries({ x: 2, y: 10.5, 'font-size': 10, 'font-weight': 700, 'font-family': 'system-ui, sans-serif', fill: 'currentColor', stroke: 'none' })) t.setAttribute(k, v);
    t.textContent = keyword[0].toUpperCase();
    svg.append(t);
  }
  return svg;
}
