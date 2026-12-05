// SQLite-backed Visual Paradigm projects store their model and presentation
// records separately. Multiple presentations can refer to the same model.
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';

function decode(value) {
  return typeof value === 'string' ? value : Buffer.from(value ?? []).toString('utf8');
}

function unquote(value) {
  return value?.replace(/\\(["\\])/g, '$1') ?? '';
}

// Top-level VP properties have a single tab of indentation. Nested records
// often reuse the same property names, e.g. x/y in caption and label data.
function stringField(definition, key) {
  const match = definition.match(new RegExp('^\\t' + key + '="((?:[^"\\\\]|\\\\[\\s\\S])*)";', 'm'));
  return unquote(match?.[1]);
}

function reference(definition, key) {
  const match = definition.match(new RegExp('^\\t' + key + '=<([^>]+)>;', 'm'));
  return match?.[1].split(':').at(-1) ?? null;
}

function readShape(row, models) {
  const definition = decode(row.definition);
  const position = { x: 0, y: 0, width: 0, height: 0 };
  for (const [, key, value] of definition.matchAll(/^\t(x|y|width|height)=(-?\d+(?:\.\d+)?);/gm)) {
    position[key] = Number(value);
  }
  const points = [];
  for (const pair of stringField(definition, '_points').split(';')) {
    if (!/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(pair)) continue;
    const [x, y] = pair.split(',').map(Number);
    points.push({ x, y });
  }
  const caption = unquote(definition.match(/^[^:\n]+:"((?:[^"\\]|\\[\s\S])*)":/)?.[1]);
  return {
    id: row.id, type: row.type, modelId: row.modelId, parentId: row.parentId,
    name: caption || models.get(row.modelId)?.name || '', ...position,
    fromId: reference(definition, '_fromShape') ?? reference(definition, '_fromConnector'),
    toId: reference(definition, '_toShape') ?? reference(definition, '_toConnector'),
    points, definition,
  };
}

function resolveGeometry(shapes) {
  const byId = new Map(shapes.map(shape => [shape.id, shape]));
  const resolved = new Set();
  for (const shape of shapes) {
    // Resolve parent-relative positions even if children appear first.
    const chain = [];
    const visiting = new Set();
    let current = shape;
    while (current && !resolved.has(current.id)) {
      if (visiting.has(current.id)) throw new Error('Circular Visual Paradigm shape hierarchy');
      visiting.add(current.id);
      chain.push(current);
      current = byId.get(current.parentId);
    }
    for (const child of chain.reverse()) {
      const parent = byId.get(child.parentId);
      child.x += parent?.x ?? 0;
      child.y += parent?.y ?? 0;
      resolved.add(child.id);
    }
  }
  for (const shape of shapes) {
    const from = byId.get(shape.fromId);
    const to = byId.get(shape.toId);
    for (const [i, point] of shape.points.entries()) {
      const origin = i === shape.points.length - 1 ? to : from;
      point.x += origin?.x ?? 0;
      point.y += origin?.y ?? 0;
    }
  }
}

function previewFor(query, definition) {
  const id = stringField(definition, 'diagramPreviewData_id');
  const content = id && query?.get('diagramPreviewData/' + id)?.content;
  if (!content) return null;
  try {
    let png = Buffer.from(content);
    if (png[0] === 0x1f && png[1] === 0x8b) png = gunzipSync(png, { maxOutputLength: 8 * 1024 * 1024 });
    if (png.length < 24 || !png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return null;
    // VP writes a four-pixel placeholder for diagrams without a preview.
    if (png.readUInt32BE(16) <= 4 && png.readUInt32BE(20) <= 4) return null;
    return 'data:image/png;base64,' + png.toString('base64');
  } catch {
    return null;
  }
}

// VP stores ordinary children as qualified references and smaller members as
// inline records in the very same ordered Child list. Operations can in turn
// contain an inline Child list of parameters.
function readChildren(definition, owner, orders, entries) {
  const owners = new Map([[1, owner]]);
  const lists = new Map();
  for (const line of definition.split('\n')) {
    const [, indent, body] = /^(\t*)(.*)/.exec(line);
    const depth = indent.length;
    if (body.startsWith('Child=(') && owners.has(depth)) {
      const ids = [];
      orders.set(owners.get(depth), ids);
      lists.set(depth + 1, { parentId: owners.get(depth), ids });
      for (const [, ref] of body.matchAll(/<([^>]+)>/g)) ids.push(ref.split(':').at(-1));
      if (body.endsWith(');')) lists.delete(depth + 1);
    } else if (body.startsWith(');')) {
      lists.delete(depth + 1);
    } else if (lists.has(depth)) {
      const { ids, parentId } = lists.get(depth);
      const ref = /^<([^>]+)>/.exec(body);
      if (ref) ids.push(ref[1].split(':').at(-1));
      const member = /^\{([^:\s]+):(?:"((?:[^"\\]|\\.)*)"|NULL):([^ {]+) \{/.exec(body);
      if (member) {
        const [, id, name, type] = member;
        ids.push(id);
        if (!entries.has(id)) entries.set(id, { id, parentId, name: unquote(name), type, kind: 'member' });
        owners.set(depth + 1, id);
      }
    }
    if (body.startsWith('}}')) owners.delete(depth + 1);
  }
}

function buildExplorer(models, diagrams, roots) {
  const entries = new Map();
  for (const [kind, records] of [['model', models], ['diagram', diagrams]]) {
    for (const { id, parentId, name, type } of records) {
      entries.set(id, { id, parentId, name: name ?? '', type, kind });
    }
  }
  const orders = new Map();
  readChildren(roots, null, orders, entries);
  for (const model of models) {
    readChildren(model.definition, model.id, orders, entries);
    const subDiagrams = model.definition.match(/^\t_subDiagrams=\(([\s\S]*?)\);/m)?.[1];
    if (subDiagrams) {
      const ids = [...subDiagrams.matchAll(/"([^"]+)"/g)].map(match => match[1]);
      orders.set(model.id, [...(orders.get(model.id) || []), ...ids]);
    }
    const entry = entries.get(model.id);
    const targetId = stringField(model.definition, 'diagramId');
    if (entries.get(targetId)?.kind === 'diagram') entry.targetId = targetId;
    const relations = new Set();
    for (const [, list] of model.definition.matchAll(/^\t(?:From|To)(?:Simple|End)Relationships=\(([\s\S]*?)\);/gm)) {
      for (const [, ref] of list.matchAll(/<([^>]+)>/g)) {
        const id = ref.split(':').at(-1).split('$')[0];
        if (entries.has(id)) relations.add(id);
      }
    }
    if (relations.size) entry.associations = [...relations];
  }
  for (const diagram of diagrams) {
    for (const modelId of new Set(diagram.shapes.map(shape => shape.modelId))) {
      const entry = entries.get(modelId);
      if (entry) (entry.views ??= []).push(diagram.id);
    }
  }
  const children = new Map();
  for (const entry of entries.values()) {
    if (!children.has(entry.parentId)) children.set(entry.parentId, []);
    children.get(entry.parentId).push(entry);
  }
  for (const [parentId, siblings] of children) {
    const rank = new Map((orders.get(parentId) ?? []).map((id, i) => [id, i]));
    siblings.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
  }
  const result = [];
  const seen = new Set();
  const stack = [...(children.get(null) ?? [])].reverse();
  while (stack.length) {
    const entry = stack.pop();
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    result.push(entry);
    const descendants = children.get(entry.id) ?? [];
    for (let i = descendants.length - 1; i >= 0; i--) stack.push(descendants[i]);
  }
  for (const entry of entries.values()) {
    if (!seen.has(entry.id)) result.push(entry);
  }
  return result;
}

export function readVppProject(path) {
  const db = new DatabaseSync(path, { readOnly: true, allowExtension: false });
  try {
    db.exec('PRAGMA trusted_schema=OFF; BEGIN');
    const tables = new Set(db.prepare("SELECT upper(name) AS name FROM sqlite_schema WHERE type = 'table'").all().map(row => row.name));
    if (!['PROJECT_INFO', 'DIAGRAM', 'MODEL_ELEMENT', 'DIAGRAM_ELEMENT'].every(name => tables.has(name))) {
      throw new Error('This database does not contain a Visual Paradigm project');
    }
    const project = db.prepare('SELECT ID AS id, NAME AS name, DIAGRAMS_DEFINITION AS ordering, ROOT_MODEL_ELEMENTS_DEFINITION AS roots FROM PROJECT_INFO LIMIT 1').get();
    if (!project) throw new Error('Missing Visual Paradigm project information');
    const models = db.prepare('SELECT ID AS id, NAME AS name, MODEL_TYPE AS type, PARENT_ID AS parentId, DEFINITION AS definition FROM MODEL_ELEMENT').all();
    for (const model of models) {
      model.definition = decode(model.definition);
      model.documentation = stringField(model.definition, 'documentation_plain');
    }
    const byModel = new Map(models.map(model => [model.id, model]));
    const previews = tables.has('PROJECT_FILE') ? db.prepare('SELECT CONTENT AS content FROM PROJECT_FILE WHERE PATH=?') : null;
    const diagrams = db.prepare('SELECT ID AS id, NAME AS name, DIAGRAM_TYPE AS type, PARENT_MODEL_ID AS parentId, DEFINITION AS definition FROM DIAGRAM').all();
    for (const diagram of diagrams) {
      diagram.definition = decode(diagram.definition);
      diagram.documentHtml = stringField(diagram.definition, 'textualAnalysisDocument');
      diagram.preview = previewFor(previews, diagram.definition);
      diagram.shapes = [];
    }
    const order = new Map([...decode(project.ordering).matchAll(/<([^>]+)>/g)].map((m, i) => [m[1], i]));
    diagrams.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
    const byDiagram = new Map(diagrams.map(diagram => [diagram.id, diagram]));
    const shapes = db.prepare('SELECT ID AS id, SHAPE_TYPE AS type, MODEL_ELEMENT_ID AS modelId, PARENT_ID AS parentId, DIAGRAM_ID AS diagramId, DEFINITION AS definition FROM DIAGRAM_ELEMENT');
    for (const row of shapes.iterate()) {
      const diagram = byDiagram.get(row.diagramId);
      if (diagram) diagram.shapes.push(readShape(row, byModel));
    }
    for (const diagram of diagrams) resolveGeometry(diagram.shapes);
    const explorer = buildExplorer(models, diagrams, decode(project.roots));
    return { id: project.id, name: project.name, diagrams, models, explorer };
  } finally {
    db.close();
  }
}
