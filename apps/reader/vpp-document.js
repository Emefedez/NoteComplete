import { CONNECTORS, DIAGRAMS, ELEMENTS, normalizeModel, renderUml } from './uml.js';
import { htmlToMarkdown } from './office.js';
import { render as renderAnalysis } from './prefabs/textual-analysis/render.js';
import { extractPrefabSpecFromDataUri, renderedPrefabMarkdown } from './chinese/zh-menu.js';

const diagramTypes = new Map(Object.entries(DIAGRAMS).filter(([, d]) => d.vp).map(([id, d]) => [d.vp, id]));
function typesByName(registry) {
  const result = new Map();
  for (const [type, { vp }] of Object.entries(registry)) {
    for (const name of [vp.element, ...(vp.also || []), vp.activity]) {
      if (name && !result.has(name)) result.set(name, type);
    }
  }
  return result;
}
const nodes = typesByName(ELEMENTS), lines = typesByName(CONNECTORS);
const aliases = { TextBox: 'note', ActivitySwimlane2: 'partition', ActivitySwimlane2Compartment: 'partition', ActivityPartitionHeader: 'boxNode' };
const unquote = text => (text || '').replace(/\\(["\\])/g, '$1');
function field(definition, key) {
  return unquote(definition?.match(new RegExp('^\\s*' + key + '="((?:[^"\\\\]|\\\\[\\s\\S])*)";', 'm'))?.[1]);
}
const safeId = id => id && Array.from(new TextEncoder().encode(id), b => b.toString(16).padStart(2, '0')).join('');

function classProps(definition) {
  const props = { abstract: /^\tabstract=T;/m.test(definition), attributes: [], operations: [] };
  for (const match of definition.matchAll(/\{([^:{}\s]+):"((?:[^"\\]|\\.)*)":(Attribute|Operation) \{([\s\S]*?)^\s*\}\}/gm)) {
    const [, id, name, kind, body] = match;
    const type = field(body, 'type_string');
    if (kind === 'Attribute') props.attributes.push({ vppId: id, name: unquote(name), type });
    else props.operations.push({ vppId: id, name: unquote(name), returns: type, params: [] });
  }
  return props;
}

function endProperties(definition, side) {
  const body = definition.match(new RegExp('^\\t' + side + '=\\{[^:]+:(NULL|"(?:[^"\\\\]|\\\\.)*"):AssociationEnd \\{([\\s\\S]*?)^\\t\\}\\};', 'm'));
  const aggregation = body?.[2].match(/^\t\taggregationKind=(67|65|83);/m)?.[1];
  return { aggregation, role: body?.[1]?.startsWith('"') ? unquote(body[1].slice(1, -1)) : '', multiplicity: field(body?.[2], 'multiplicity') };
}

export function vppDiagramModel(diagram, models) {
  const elements = [], connectors = [];
  const shapeIds = new Set(diagram.shapes.filter(s => !s.fromId && !s.toId).map(s => s.id));
  for (const shape of diagram.shapes) {
    const model = models.get(shape.modelId);
    const definition = model?.definition || '';
    if (shape.fromId || shape.toId) {
      let type = lines.get(shape.type) || (shape.type === 'Constraint' ? 'anchor' : 'line');
      let from = shape.fromId, to = shape.toId;
      const waypoints = shape.points.slice(1, -1).map(p => [p.x, p.y]);
      if (type === 'generalization' || (type === 'associationClass' && !shapeIds.has(from))) {
        [from, to] = [to, from];
        waypoints.reverse();
      }
      const props = { name: shape.name, vppId: shape.modelId };
      if (type === 'association') {
        const { aggregation: start, ...fromEnd } = endProperties(definition, 'from');
        const { aggregation: end, ...toEnd } = endProperties(definition, 'to');
        const aggregation = start || end;
        if (aggregation) type = aggregation === '67' ? 'composition' : 'aggregation';
        if (end && !start) {
          [from, to] = [to, from];
          waypoints.reverse();
          props.fromEnd = toEnd;
          props.toEnd = fromEnd;
        } else {
          props.fromEnd = fromEnd;
          props.toEnd = toEnd;
        }
      }
      connectors.push({ id: shape.id, from, to, type, props, waypoints });
    } else {
      const type = nodes.get(shape.type) || aliases[shape.type] || 'boxNode';
      elements.push({ type, id: shape.id, modelId: safeId(shape.modelId), parent: shape.parentId,
        name: field(shape.definition, 'plainText') || shape.name || model?.documentation || (type === 'boxNode' ? shape.type : ''),
        bounds: [shape.x, shape.y, shape.width || 100, shape.height || 50],
        props: type === 'class' ? classProps(definition) : {} });
    }
  }
  return normalizeModel({ diagram: diagramTypes.get(diagram.type) || 'full', name: diagram.name, elements, connectors });
}

function analysisSpec(diagram, models) {
  const candidates = diagram.shapes.filter(s => s.type === 'CandidateItem').map(shape => {
    const model = models.get(shape.modelId);
    const ref = model?.definition.match(/^\tcreateModel=<([^>]+)>;/m)?.[1].split(':').at(-1);
    return { vppId: shape.modelId, name: shape.name, text: field(model?.definition, 'candidateItemText') || shape.name,
      kind: models.get(ref)?.type.toLowerCase() || 'other', description: model?.documentation || '' };
  });
  return { type: 'textual-analysis', title: diagram.name, text: diagram.documentHtml ? htmlToMarkdown(diagram.documentHtml) : '', candidates };
}

function ancestry(id, models) {
  const names = [], visited = new Set();
  while (id && !visited.has(id)) {
    visited.add(id);
    const model = models.get(id);
    if (!model) break;
    if (model.name) names.unshift(model.name);
    id = model.parentId;
  }
  return names;
}
const label = value => String(value || '').replace(/[\r\n]+/g, ' ').replace(/[\\`*_{}\[\]<>#!|]/g, '\\$&');

function documentDetails(diagram, models) {
  const definition = diagram.definition;
  if (diagram.type === 'UseCaseDescriptionDiagram') {
    const id = definition.match(/^\t_useCase=<([^>]+)>;/m)?.[1].split(':').at(-1);
    const model = models.get(id);
    return model?.documentation || (model && htmlToMarkdown(field(model.definition, 'documentation'))) || '';
  }
  const key = { GridDiagram: 'gridDiagramAddress', ReportDiagram: 'genericXMLElementAddress' }[diagram.type];
  if (!key) return '';
  const model = models.get(field(definition, key).split(':').at(-1));
  if (!model) return '';
  const entries = [...models.values()].filter(m => m.parentId === model.id);
  if (diagram.type === 'ReportDiagram') return entries.map(m => '- ' + label(m.name || m.type)).join('\n');
  if (!entries.length) return '';
  const row = cells => '| ' + cells.join(' | ') + ' |';
  const queriedType = field(model.definition, 'elementModelType');
  const records = [...models.values()].filter(m => m.type === queriedType);
  return [row(entries.map(m => label(m.name))), row(entries.map(() => '---')),
    ...records.map(m => row(entries.map(col => {
      const key = field(col.definition, 'columnValue');
      if (key === 'name') return label(m.name);
      if (key === 'documentation') return label(m.documentation);
      return /^[a-zA-Z_]+$/.test(key) ? label(field(m.definition, key)) : '';
    })))].join('\n');
}

export function vppMarkdown(project) {
  const models = new Map(project.models.map(m => [m.id, m]));
  const pages = [];
  for (const diagram of project.diagrams) {
    const page = [`<!-- page ${pages.length + 1} -->`, `## ${label(diagram.name || diagram.type)}`];
    const path = ancestry(diagram.parentId, models);
    page.push([...path, diagram.type].map(label).join(' / '));
    if (diagram.type === 'TextualAnalysis' && (diagram.documentHtml || diagram.shapes.length)) {
      const spec = analysisSpec(diagram, models);
      page.push(renderedPrefabMarkdown(spec, renderAnalysis(spec).svg, diagram.name));
    } else if (diagram.shapes.length && (diagramTypes.has(diagram.type) || !diagram.preview)) {
      const spec = vppDiagramModel(diagram, models);
      if (diagram.preview && diagram.shapes.some(s => s.type === 'DiagramOverview')) {
        page.push(`![Visual Paradigm overview](${diagram.preview})`);
      }
      page.push(renderedPrefabMarkdown(spec, renderUml(spec).svg, diagram.name));
    } else if (diagram.preview) {
      page.push(`![Diagram preview](${diagram.preview})`);
    } else {
      page.push(documentDetails(diagram, models) || 'No diagram shapes or preview stored.');
    }
    pages.push(page.join('\n\n'));
  }
  const pageNumbers = new Map(project.diagrams.map((d, i) => [d.id, i + 1]));
  const entries = project.explorer.map(entry => entry.kind === 'diagram' ? { ...entry, page: pageNumbers.get(entry.id) } : entry);
  return ['# ' + label(project.name || 'Visual Paradigm project'), '## Model Explorer', explorerBlock(entries), ...pages].join('\n\n') + '\n';
}

function explorerBlock(entries) {
  return ['```vpp-model-explorer', JSON.stringify(entries), '```'].join('\n');
}

export function updateExplorerDocument(source, previous, next) {
  const block = explorerBlock(previous);
  if (!source.includes(block)) throw Error('The Model Explorer changed. Reopen its menu and try again.');
  const before = new Map(previous.map(e => [e.id, e]));
  const after = new Map(next.map(e => [e.id, e]));
  const renamed = new Map(next.filter(e => before.has(e.id) && before.get(e.id).name !== e.name).map(e => [e.id, e.name]));
  const renamedModels = new Map([...renamed].map(([id, name]) => [safeId(id), name]));
  const diagrams = new Map(next.filter(e => e.kind === 'diagram').map(e => [e.page, e]));
  const sections = source.replace(block, () => explorerBlock(next)).split(/(?=^<!-- page \d+ -->$)/m);
  return sections.map(section => {
    const page = Number(section.match(/^<!-- page (\d+) -->/)?.[1]);
    const diagram = diagrams.get(page);
    if (!diagram) return section;
    const original = before.get(diagram.id);
    const lines = section.split('\n');
    if (renamed.has(diagram.id) && lines[2] === '## ' + label(original.name || original.type)) {
      lines[2] = '## ' + label(diagram.name || diagram.type);
    }
    const path = (d, index) => [...ancestry(d.parentId, index), d.type].map(label).join(' / ');
    if (lines[4] === path(original, before)) lines[4] = path(diagram, after);
    if (!renamed.size) return lines.join('\n');
    for (let i = 0; i < lines.length; i++) {
      const uri = lines[i].match(/^!\[.*?\]\((data:image\/svg[^\n]+)\)$/)?.[1];
      if (!uri) continue;
      const spec = extractPrefabSpecFromDataUri(uri);
      if (!spec || !['uml', 'textual-analysis'].includes(spec.type)) continue;
      let modified = false;
      function rename(object, key, names, id) {
        if (names.has(id)) { object[key] = names.get(id); modified = true; }
      }
      rename(spec, spec.type === 'uml' ? 'name' : 'title', renamed, diagram.id);
      for (const e of spec.elements || []) {
        rename(e, 'name', renamedModels, e.modelId);
        for (const row of [...(e.props?.attributes || []), ...(e.props?.operations || [])]) rename(row, 'name', renamed, row.vppId);
      }
      for (const c of spec.connectors || []) if (c.props) rename(c.props, 'name', renamed, c.props.vppId);
      for (const c of spec.candidates || []) rename(c, 'name', renamed, c.vppId);
      if (modified) {
        const { svg } = spec.type === 'uml' ? renderUml(spec) : renderAnalysis(spec);
        lines[i] = renderedPrefabMarkdown(spec, svg, diagram.name);
      }
    }
    return lines.join('\n');
  }).join('');
}
