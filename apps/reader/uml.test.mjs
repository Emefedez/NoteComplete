import test from 'node:test';
import assert from 'node:assert/strict';
import { DIAGRAMS, ELEMENTS, CONNECTORS, LISTS, ENUMS, SHAPE_ICONS, starterModel, normalizeModel, renderUml, parseLine, formatLine, makeElement, makeConnector, fitBounds, iconPath, umlName, connectorPath } from './uml.js';
import { exportXmi, importXmi, exportVp, importVp, importUml, parseXml, writeXml, detectFormat, vpDiagrams } from './uml-xml.js';

test('every type in a diagram is in the registry, with a shape, an icon, and file names', () => {
  for (const [kind, d] of Object.entries(DIAGRAMS)) {
    assert.ok(d.label && (d.vp || d.notUml || d.notRecommended), kind);
    for (const t of d.elements) {
      const def = ELEMENTS[t];
      assert.ok(def, `${kind}: element ${t}`);
      assert.ok(SHAPE_ICONS[def.shape], `${t}: an icon for shape ${def.shape}`);
      assert.ok(def.vp?.element && def.xmi?.type, `${t}: Visual Paradigm and XMI names`);
      assert.equal(def.size.length, 2, t);
      for (const [field, k] of Object.entries(def.fields)) assert.ok(['text', 'bool', 'tags', 'number', 'longText'].includes(k) || ENUMS[k] || LISTS[k?.list], `${t}.${field}: field kind ${JSON.stringify(k)}`);
    }
    for (const t of d.connectors) {
      const def = CONNECTORS[t];
      assert.ok(def && def.vp?.element && def.xmi?.type, `${kind}: connector ${t}`);
      assert.ok(iconPath('connector', t), t);
    }
  }
});

test('variables read from and write back to one UML line', () => {
  const cases = [
    ['attribute', '- isbn: String [1] = "0"'],
    ['attribute', 'static # count: int'],
    ['attribute', '+ tags: String [0..*]'],
    ['operation', '+ lend(to: Member, out ok: Boolean): void'],
    ['operation', 'abstract ~ run()'],
    ['operation', 'static + of(items: List<Map<K, V>>): Set'],
    ['literal', 'RED'],
    ['action', 'entry / start timer'],
    ['action', 'do / count'],
  ];
  for (const [list, line] of cases) assert.equal(formatLine(list, parseLine(list, line)), line, `${list}: ${line}`);
  const op = parseLine('operation', 'static + of(items: List<Map<K, V>>): Set');
  assert.equal(op.params.length, 1, 'commas inside <> stay in one parameter');
  assert.equal(op.static, true);
  assert.deepEqual(parseLine('attribute', '- name'), { visibility: '-', name: 'name', type: '', multiplicity: '', default: '', static: false });
  assert.equal(formatLine('attribute', parseLine('attribute', 'static # count: int'), { keywords: false }), '# count: int');
});

test('each diagram kind draws an SVG with its elements, and the badge can be turned off', () => {
  for (const kind of Object.keys(DIAGRAMS)) {
    const m = normalizeModel(starterModel(kind));
    assert.ok(m.elements.length >= 3 && m.connectors.length >= 2, kind);
    const out = renderUml(m, { ids: true });
    assert.ok(out.width > 100 && out.height > 60, `${kind}: ${out.width} × ${out.height}`);
    assert.match(out.svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.doesNotMatch(out.svg.slice(0, out.svg.indexOf('>')), /font-family/);
    for (const e of m.elements) assert.ok(out.svg.includes(`data-uml-id="${e.id}"`), `${kind}: ${e.type} drawn`);
    if (DIAGRAMS[kind].notUml) continue;
    assert.match(out.svg, /class="uml-badge"/);
    assert.doesNotMatch(renderUml({ ...m, badge: false }).svg, /uml-badge/);
    assert.match(umlName(m), /^UML .* diagram$/);
  }
  const m = normalizeModel({ diagram: 'class', elements: [makeElement('class', [0, 0], { name: 'List<T> & "x"' })], connectors: [] });
  assert.match(renderUml(m).svg, /List&lt;T&gt; &amp; &quot;x&quot;/);
});

test('a class grows to show its attributes and operations', () => {
  const e = makeElement('class', [0, 0], { props: { attributes: Array.from({ length: 8 }, (_, i) => parseLine('attribute', `- field${i}: AVeryLongTypeName${i}`)), operations: [] } });
  const [, , w, h] = fitBounds(e);
  assert.ok(w > e.bounds[2] && h > e.bounds[3], `${w} × ${h}`);
});

test('a model read from anywhere is made whole: unknown types kept, broken links dropped, no position placed', () => {
  const m = normalizeModel({ diagram: 'nonsense', elements: [{ id: 'a', type: 'class', name: 'A' }, { id: 'b', type: 'futureThing', name: 'B', props: { colour: 'red' } }], connectors: [{ id: 'c', type: 'association', from: 'a', to: 'b' }, { id: 'd', type: 'association', from: 'a', to: 'gone' }] });
  assert.equal(m.diagram, 'class');
  assert.equal(m.elements[1].props.colour, 'red');
  assert.deepEqual(m.connectors.map((c) => c.id), ['c']);
  for (const e of m.elements) assert.ok(e.bounds.every(Number.isFinite), 'placed');
  assert.notDeepEqual(m.elements[0].bounds.slice(0, 2), m.elements[1].bounds.slice(0, 2));
  assert.ok(renderUml(m).svg.includes('B'), 'an unknown type draws as a box with its name');
});

function same(a, b, grid = 1) {
  const nameOf = (m, id) => { const e = m.elements.find((q) => q.id === id); return `${e.type}:${e.name}`; };
  const key = (m) => ({
    diagram: m.diagram,
    elements: m.elements.map((e) => JSON.stringify([e.type, e.name, grid > 1 ? null : e.bounds.map(Math.round), e.parent ? nameOf(m, e.parent) : null, Object.entries(e.props).sort()])).sort(),
    connectors: m.connectors.map((c) => JSON.stringify([c.type, nameOf(m, c.from), nameOf(m, c.to), Object.entries(c.props).sort()])).sort(),
  });
  assert.deepEqual(key(b), key(a));
  if (grid > 1) for (const e of a.elements) {
    const dist = (q) => q.bounds.reduce((sum, v, i) => sum + Math.abs(v - e.bounds[i]), 0);
    const o = b.elements.filter((q) => q.type === e.type && q.name === e.name).sort((p, q) => dist(p) - dist(q))[0];
    assert.ok(o.bounds.every((v, i) => Math.abs(v - e.bounds[i]) <= grid / 2), `${e.name}: ${o.bounds} ≈ ${e.bounds}`);
  }
}

function everything() {
  const out = [];
  for (const kind of Object.keys(DIAGRAMS)) {
    const m = starterModel(kind);
    const add = (type, extra = {}) => { const e = makeElement(type, [40 + m.elements.length * 30, 400 + m.elements.length * 10], extra, m); m.elements.push(e); return e; };
    const link = (type, a, b, extra = {}) => { const c = makeConnector(type, a.id, b.id, extra, m); m.connectors.push(c); return c; };
    if (kind === 'class') {
      const en = add('enumeration', { name: 'Colour', props: { literals: [{ name: 'RED' }, { name: 'GREEN' }] } });
      const i = add('interface', { name: 'Lendable', props: { operations: [parseLine('operation', '+ lend(): void')] } });
      const pk = add('package', { name: 'model' });
      const inner = add('class', { name: 'Shelf', parent: pk.id, props: { abstract: true, stereotypes: ['entity'], attributes: [parseLine('attribute', 'static - count: Integer [0..1] = 0')], operations: [parseLine('operation', 'abstract # place(b: Book): Boolean')] } });
      const book = m.elements.find((e) => e.name === 'Book');
      link('composition', inner, book, { props: { name: 'holds', fromEnd: { role: 'shelf', multiplicity: '1', navigable: false }, toEnd: { role: 'books', multiplicity: '*', navigable: true } } });
      link('aggregation', inner, en);
      link('realization', book, i);
      link('dependency', inner, i, { props: { name: 'uses', stereotypes: [] } });
      const note = add('note', { name: 'Books are lent\nfor 14 days' });
      link('anchor', note, book);
    }
    if (kind === 'useCase') {
      const a = m.elements.find((e) => e.name === 'Borrow book');
      const ext = add('useCase', { name: 'Pay fine', parent: m.elements[0].id });
      link('extend', ext, a, { props: { condition: 'late' } });
      const admin = add('actor', { name: 'Admin' });
      link('generalization', admin, m.elements.find((e) => e.type === 'actor'));
    }
    if (kind === 'state') {
      const comp = add('compositeState', { name: 'Active', props: { actions: [parseLine('action', 'entry / log')] } });
      const s1 = add('state', { name: 'Idle', parent: comp.id });
      const ch = add('choice'); const h = add('history', { props: { historyKind: 'deep' } }); const fk = add('fork'); const jn = add('join');
      link('transition', s1, ch, { props: { trigger: 'tick', guard: 'n > 0', effect: 'n--' } });
      link('transition', ch, h); link('transition', fk, jn);
    }
    if (kind === 'activity') {
      const lane = add('partition', { name: 'Warehouse' });
      const pick = add('action', { name: 'Pick items', parent: lane.id });
      const obj = add('objectNode', { name: 'Order', props: { type: 'Order' } });
      const ff = add('flowFinal'); const mg = add('merge'); const fk = add('fork'); const jn = add('join');
      link('objectFlow', pick, obj); link('controlFlow', obj, mg, { props: { guard: 'ok', name: '' } }); link('controlFlow', mg, ff); link('controlFlow', fk, jn);
    }
    if (kind === 'sequence') {
      const lib = m.elements.find((e) => e.name === ':Library');
      const frag = add('fragment', { props: { operator: 'loop', guard: 'for each book' } });
      const late = add('lifeline', { name: 'log', props: { type: 'Logger' } });
      link('asyncMessage', lib, late, { props: { name: 'write', args: 'line', y: 260 } });
      link('createMessage', lib, late, { props: { name: 'new', y: 280 } });
      assert.ok(frag);
    }
    out.push(normalizeModel(m));
  }
  return out;
}

test('every diagram kind survives XMI and Visual Paradigm XML, there and back', () => {
  for (const m of everything().filter((q) => !DIAGRAMS[q.diagram].notUml && !DIAGRAMS[q.diagram].notRecommended)) {
    same(m, importXmi(exportXmi(m)));
    same(m, importVp(exportVp(m)), 4);
    same(m, importUml(JSON.stringify(m)));
    const back = importXmi(exportXmi(m));
    assert.equal(exportXmi(back), exportXmi(importXmi(exportXmi(back))), `${m.diagram}: stable`);
  }
});

test('XMI from another tool: elements, members and relations without layout are placed', () => {
  const xmi = `<?xml version="1.0"?>
<xmi:XMI xmi:version="2.1" xmlns:xmi="http://schema.omg.org/spec/XMI/2.1" xmlns:uml="http://schema.omg.org/spec/UML/2.1">
  <uml:Model xmi:id="m" name="Shop">
    <packagedElement xmi:type="uml:Class" xmi:id="C1" name="Order" isAbstract="true" customAttr="kept">
      <ownedAttribute xmi:id="a1" name="total" visibility="private" type="T1"><lowerValue xmi:type="uml:LiteralInteger" value="1"/><upperValue xmi:type="uml:LiteralUnlimitedNatural" value="*"/></ownedAttribute>
      <ownedOperation xmi:id="o1" name="pay" visibility="public"><ownedParameter xmi:id="p1" name="card" type="C2"/><ownedParameter xmi:id="p2" direction="return"><type href="http://schema.omg.org/spec/UML/2.1/uml.xml#Boolean"/></ownedParameter></ownedOperation>
    </packagedElement>
    <packagedElement xmi:type="uml:Class" xmi:id="C2" name="Card"><generalization xmi:id="g1" general="C1"/></packagedElement>
    <packagedElement xmi:type="uml:DataType" xmi:id="T1" name="Money"/>
    <packagedElement xmi:type="uml:Association" xmi:id="as1" memberEnd="e1 e2">
      <ownedEnd xmi:id="e1" type="C1" association="as1"/>
      <ownedEnd xmi:id="e2" type="C2" association="as1" aggregation="composite" name="cards"><upperValue xmi:type="uml:LiteralUnlimitedNatural" value="*"/></ownedEnd>
    </packagedElement>
  </uml:Model>
</xmi:XMI>`;
  assert.equal(detectFormat(xmi), 'xmi');
  const m = importUml(xmi);
  assert.equal(m.diagram, 'class');
  const order = m.elements.find((e) => e.name === 'Order');
  assert.equal(order.props.abstract, true);
  assert.equal(formatLine('attribute', order.props.attributes[0]), '- total: Money [1..*]');
  assert.equal(formatLine('operation', order.props.operations[0]), '+ pay(card: Card): Boolean');
  assert.equal(m.source.extra[order.id].customAttr, 'kept');
  const comp = m.connectors.find((c) => c.type === 'composition');
  assert.equal(m.elements.find((e) => e.id === comp.from).name, 'Order', 'the whole is the start');
  assert.equal(comp.props.toEnd.role, 'cards');
  assert.ok(m.connectors.some((c) => c.type === 'generalization'));
  for (const e of m.elements) assert.ok(e.bounds.every(Number.isFinite));
  assert.ok(exportXmi(m).includes('xmi:id="C1"'), 'their ids go back out');
});

test('the XML reader handles entities, CDATA, comments and self-closing tags', () => {
  const doc = parseXml('<?xml version="1.0"?><!-- x --><a k="1 &amp; 2"><b/><c><![CDATA[<raw>]]></c><d>&lt;&#65;&#x42;</d></a>');
  assert.equal(doc.attrs.k, '1 & 2');
  assert.deepEqual(doc.children.map((c) => c.name), ['b', 'c', 'd']);
  assert.equal(doc.children[1].text, '<raw>');
  assert.equal(doc.children[2].text, '<AB');
  assert.equal(writeXml({ name: 'x', attrs: { q: 'a"b' }, children: [] }), '<x q="a&quot;b"/>');
  assert.throws(() => importUml('just text'), /Not a UML file/);
});

test('node graphs: no UML badge or files, start and accepting nodes, tree layout, arrows both ways apart', () => {
  const m = normalizeModel(starterModel('graph'));
  assert.equal(m.badge, false);
  assert.equal(umlName(m), 'Node graph');
  assert.throws(() => exportXmi(m), /not a UML diagram/);
  assert.throws(() => exportVp(m), /not a UML diagram/);
  same(m, importUml(JSON.stringify(m)));
  const at = (name) => m.elements.find((e) => e.name === name).bounds;
  assert.ok(at('5')[1] > at('10')[1] && at('3')[1] > at('5')[1]);
  const mid = (b) => b[0] + b[2] / 2;
  assert.ok(Math.abs(mid(at('10')) - (mid(at('5')) + mid(at('15'))) / 2) < 1);
  assert.ok(Math.abs(mid(at('5')) - (mid(at('3')) + mid(at('7'))) / 2) < 1);
  const a = { type: 'uml', diagram: 'graph', elements: [], connectors: [] };
  const q0 = makeElement('node', [0, 0], { name: 'q0', props: { start: true } }, a), q1 = makeElement('node', [200, 0], { name: 'q1', props: { accepting: true } }, a);
  a.elements.push(q0, q1);
  a.connectors.push(makeConnector('edge', q0.id, q1.id, { props: { name: 'a' } }, a), makeConnector('edge', q1.id, q0.id, { props: { name: 'b' } }, a));
  const g = normalizeModel(a);
  const [p, q] = g.connectors.map((c) => connectorPath(g, c));
  assert.ok(Math.abs(p[0][1] - q[0][1]) > 8, 'two lines, not one');
  const svg = renderUml(g).svg;
  assert.equal((svg.match(/<ellipse/g) || []).length, 3, 'q1 has a second ring');
  assert.match(svg, />q0</);
});

test('Visual Paradigm projects from VP 16: the diagram chosen, its swimlanes, bends and arrows', async () => {
  const { readFileSync } = await import('node:fs');
  const sample = (d) => readFileSync(new URL(`../../samples/diagrams/${d}/project.xml`, import.meta.url), 'utf8');
  const a = importUml(sample('a'));
  assert.equal(a.diagram, 'activity');
  const lanes = a.elements.filter((e) => e.type === 'partition');
  assert.deepEqual(lanes.map((e) => e.name), ['Usuario Registrado', 'Sistema']);
  assert.ok(lanes.every((l) => l.bounds[3] > 600), 'lanes run the height of the diagram');
  const busca = a.elements.find((e) => e.name === 'Busca');
  assert.equal(busca.parent, lanes[1].id);
  assert.ok(a.elements.some((e) => e.type === 'initial'), 'an activity\'s InitialNode');
  assert.equal(a.connectors.length, 21);
  assert.ok(a.connectors.some((c) => c.waypoints.length >= 2), 'bends kept');
  assert.deepEqual(vpDiagrams(sample('b')).map((d) => d.kind), ['useCase', 'activity']);
  const uc = importUml(sample('b'));
  assert.equal(uc.diagram, 'useCase');
  assert.ok(!uc.elements.some((e) => e.type === 'partition' || e.type === 'action'), 'only what the use case diagram shows');
  const act = importUml(sample('b'), { diagram: vpDiagrams(sample('b'))[1].index });
  assert.equal(act.diagram, 'activity');
  assert.equal(act.elements.filter((e) => e.type === 'partition').length, 3);
  assert.equal(act.elements.filter((e) => e.type === 'fork' || e.type === 'join').length, 2);
  const c = importUml(sample('c'));
  const named = (s) => c.elements.find((e) => e.name === s);
  assert.ok(c.elements.every((e) => !(e.props.stereotypes || []).length));
  assert.equal(c.connectors.filter((q) => q.type === 'association').length, 7);
  const gen = c.connectors.find((q) => q.type === 'generalization');
  assert.equal(gen.to, named('Visitante').id);
  const ext = c.connectors.filter((q) => q.type === 'extend');
  assert.ok(ext.every((q) => q.from === named('Gestionar permisos de un usuario').id));
  const again = importVp(exportVp(c));
  assert.equal(again.connectors.find((q) => q.type === 'generalization').to, again.elements.find((e) => e.name === 'Visitante').id);
});

test('connector labels go beside the line, move by their offset, and are drawn over every line', async () => {
  const { renderUml, labelBox, normalizeModel } = await import('./uml.js');
  const at = labelBox([[0, 0], [200, 0]], 'name');
  assert.ok(at.y < 0, 'above a level line');
  const moved = labelBox([[0, 0], [200, 0]], 'name', [10, 30]);
  assert.equal(moved.x - at.x, 10);
  assert.equal(moved.y - at.y, 30);
  const model = normalizeModel({ diagram: 'useCase', elements: [{ id: 'a', type: 'actor', name: 'A', bounds: [0, 0, 60, 100] }, { id: 'u', type: 'useCase', name: 'U', bounds: [300, 20, 150, 64] }, { id: 'v', type: 'useCase', name: 'V', bounds: [300, 200, 150, 64] }], connectors: [{ id: 'c1', type: 'include', from: 'u', to: 'v' }, { id: 'c2', type: 'association', from: 'a', to: 'v' }] });
  const { svg } = renderUml(model, { ids: true });
  const label = svg.indexOf('data-uml-kind="label"'), lastLine = svg.lastIndexOf('data-uml-kind="connector"');
  assert.ok(label > lastLine, 'labels after every connector');
  assert.match(svg, /«include»/);
});

test('the full editor: every element and connector, no UML files, and other kinds paste into it', async () => {
  const { clipFitsDiagram } = await import('./uml-clipboard.js');
  const all = new Set(Object.entries(DIAGRAMS).filter(([k]) => k !== 'full').flatMap(([, d]) => d.elements));
  assert.deepEqual(new Set(DIAGRAMS.full.elements), all);
  assert.ok(DIAGRAMS.full.connectors.includes('transition') && DIAGRAMS.full.connectors.includes('syncMessage'));
  const m = normalizeModel(starterModel('full'));
  assert.throws(() => exportXmi(m), /full editor/);
  assert.throws(() => exportVp(m), /full editor/);
  assert.ok(clipFitsDiagram(normalizeModel(starterModel('state')), 'full'));
});

function styledClassModel() {
  const m = starterModel('class');
  const [book, member, ebook] = m.elements;
  book.props.nameStyle = { italic: true };
  book.props.attributes[1].style = { italic: true, underline: true };
  book.props.operations[0].style = { bold: true };
  member.props.nameStyle = { bold: true };
  const assoc = m.connectors.find((c) => c.type === 'association');
  Object.assign(assoc.props, { labelStyle: { italic: true }, reading: 'backward', fromText: 'lender', fromTextStyle: { italic: true }, toText: 'borrower', toTextOffset: [4, -6] });
  assoc.props.fromEnd.style = { italic: true };
  m.elements.push(makeElement('note', [420, 200], { name: 'A remark\non two lines', props: { nameStyle: { italic: true } } }, m));
  return { m, book, member, ebook, assoc };
}

test('text styles: italic, bold and underline are drawn where they are chosen', async () => {
  const { cleanStyle, toggleStyle } = await import('./uml.js');
  assert.equal(cleanStyle({ italic: false, bold: 0 }), null);
  assert.deepEqual(cleanStyle({ italic: true, size: 3 }), { italic: true });
  const o = {};
  toggleStyle(o, 'nameStyle', 'italic');
  assert.deepEqual(o, { nameStyle: { italic: true } });
  toggleStyle(o, 'nameStyle', 'italic');
  assert.deepEqual(o, {}, 'the key goes when nothing is left (sparse)');
  const { m } = styledClassModel();
  const svg = renderUml(normalizeModel(m)).svg;
  const textOf = (s) => [...svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].find((t) => t[2] === s)?.[1] || '';
  assert.match(textOf('Book'), /font-style="italic"/);
  assert.match(textOf('Book'), /font-weight="bold"/, 'a class name stays bold');
  assert.doesNotMatch(textOf('EBook'), /italic/);
  assert.match(textOf('- title: String'), /font-style="italic"/);
  assert.match(textOf('- title: String'), /text-decoration="underline"/);
  assert.match(textOf('+ lend(to: Member): void'), /font-weight="bold"/);
  assert.match(textOf('borrows'), /font-style="italic"/);
  assert.match(textOf('0..*'), /font-style="italic"/, 'the role and multiplicity at the start');
  assert.match(textOf('lender'), /font-style="italic"/);
  assert.doesNotMatch(textOf('borrower'), /italic/);
  assert.match(textOf('A remark'), /font-style="italic"/);
  assert.match(textOf('on two lines'), /font-style="italic"/);
});

test('text styles: every kind of element draws its name in its style', () => {
  for (const kind of Object.keys(DIAGRAMS)) {
    const m = starterModel(kind);
    const named = m.elements.filter((e) => e.name && !ELEMENTS[e.type].noName);
    for (const e of named) e.props.nameStyle = { italic: true };
    const svg = renderUml(m).svg;
    for (const e of named) {
      const first = e.name.split(/\s+/)[0];
      assert.ok([...svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)].some((t) => t[2].includes(first) && /italic/.test(t[1])), `${kind}: ${e.type} ${e.name}`);
    }
  }
  const s = starterModel('state');
  s.elements.find((e) => e.props.actions?.length).props.actions[0].style = { italic: true };
  assert.match(renderUml(s).svg, /font-style="italic"[^>]*>entry \/ start timer</);
  const en = makeElement('enumeration', [0, 0], { name: 'Color', props: { literals: [{ name: 'RED', style: { italic: true } }, { name: 'BLUE' }] } });
  const svg = renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [en], connectors: [] }).svg;
  assert.match(svg, /font-style="italic"[^>]*>RED</);
  assert.doesNotMatch(svg, /font-style="italic"[^>]*>BLUE</);
});

test('text styles: abstract stays italic whatever is chosen', async () => {
  const { nameItalicReason, rowItalicReason } = await import('./uml.js');
  const e = makeElement('class', [0, 0], { name: 'Shape', props: { abstract: true, operations: [parseLine('operation', 'abstract + draw(): void')] } });
  assert.equal(nameItalicReason(e), 'Abstract is shown in italics');
  assert.equal(rowItalicReason('operation', e.props.operations[0]), 'Abstract is shown in italics');
  assert.equal(nameItalicReason(makeElement('class', [0, 0])), '');
  const svg = renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [e], connectors: [] }).svg;
  assert.match(svg, /font-style="italic"[^>]*>Shape</);
  assert.match(svg, /font-style="italic"[^>]*>\+ draw\(\): void</);
});

test('text styles, end texts and reading survive XMI (NoteComplete extension) and stay out of VP XML', () => {
  const { m } = styledClassModel();
  const back = importXmi(exportXmi(m));
  const by = Object.fromEntries(back.elements.map((e) => [e.name, e]));
  assert.deepEqual(by.Book.props.nameStyle, { italic: true });
  assert.deepEqual(by.Book.props.attributes[1].style, { italic: true, underline: true });
  assert.deepEqual(by.Book.props.operations[0].style, { bold: true });
  assert.deepEqual(by.Member.props.nameStyle, { bold: true });
  const assoc = back.connectors.find((c) => c.type === 'association');
  assert.deepEqual(assoc.props.labelStyle, { italic: true });
  assert.deepEqual(assoc.props.fromEnd.style, { italic: true });
  assert.equal(assoc.props.fromText, 'lender');
  assert.deepEqual(assoc.props.fromTextStyle, { italic: true });
  assert.equal(assoc.props.toText, 'borrower');
  assert.deepEqual(assoc.props.toTextOffset, [4, -6]);
  assert.equal(assoc.props.reading, 'backward');
  const vp = exportVp(m);
  assert.doesNotMatch(vp, /italic|nameStyle|lender/);
  assert.equal(importVp(vp).elements.length, m.elements.length);
});

test('reading direction: a filled triangle beside the name, pointing along the line', async () => {
  const { connectorReading, labelBox } = await import('./uml.js');
  const a = makeElement('class', [0, 0], { name: 'A', bounds: [0, 0, 100, 60] }), b = makeElement('class', [0, 0], { name: 'B', bounds: [400, 0, 100, 60] });
  const c = makeConnector('association', a.id, b.id, { props: { name: 'owns' } });
  const m = { type: 'uml', version: 1, diagram: 'class', elements: [a, b], connectors: [c] };
  assert.equal(c.props.reading, 'none', 'new connectors show no direction');
  assert.equal(connectorReading(c), null);
  assert.doesNotMatch(renderUml(m).svg, /uml-reading/);
  c.props.reading = 'forward';
  const tri = (svg) => svg.match(/class="uml-reading" d="M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/).slice(1).map(Number);
  const [tipX, , baseX] = tri(renderUml(m).svg);
  assert.ok(tipX > baseX, 'forward points right, toward B');
  c.props.reading = 'backward';
  const [tipX2, , baseX2] = tri(renderUml(m).svg);
  assert.ok(tipX2 < baseX2, 'backward points left, toward A');
  c.props.name = '';
  assert.equal(connectorReading(c), null);
  assert.deepEqual(labelBox([[0, 0], [0, 100]], 'x').dir, [0, 1]);
  assert.ok('reading' in CONNECTORS.dependency.fields && 'reading' in CONNECTORS.edge.fields);
});

test('end texts: by each end, under the multiplicity, away from the middle label', async () => {
  const { endTextBox, hasEndTexts } = await import('./uml.js');
  assert.ok(hasEndTexts('association') && hasEndTexts('dependency') && hasEndTexts('transition'));
  assert.ok(!hasEndTexts('anchor') && !hasEndTexts('syncMessage') && !hasEndTexts('associationClass'));
  const a = makeElement('class', [0, 0], { name: 'A', bounds: [0, 0, 100, 60] }), b = makeElement('class', [0, 0], { name: 'B', bounds: [400, 0, 100, 60] });
  const c = makeConnector('association', a.id, b.id, { props: { fromText: 'start words', toText: 'end words', fromEnd: { role: '', multiplicity: '1', navigable: false }, toEnd: { role: '', multiplicity: '*', navigable: false } } });
  const svg = renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [a, b], connectors: [c] }, { ids: true }).svg;
  const y = (s) => Number([...svg.matchAll(/<text x="[\d.]+" y="([\d.]+)"[^>]*>([^<]*)</g)].find((t) => t[2] === s)[1]);
  assert.ok(y('1') > 30 && y('start words') > y('1') + 10, 'below a level line, on the line under the multiplicity');
  assert.ok(y('end words') > y('*') + 10);
  assert.match(svg, /data-uml-kind="endText" data-uml-end="from"/);
  const moved = endTextBox([[0, 0], [100, 0]], 'from', 'x', { offset: [5, 7] });
  const home = endTextBox([[0, 0], [100, 0]], 'from', 'x');
  assert.deepEqual([moved.x - home.x, moved.y - home.y], [5, 7]);
  const d = makeConnector('dependency', a.id, b.id, { props: { toText: 'uses' } });
  assert.match(renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [a, b], connectors: [d] }).svg, />uses</);
});

test('a line routed around boxes goes around the one in its way, with right angles, and is straight when clear', async () => {
  const { routeAround } = await import('./uml.js');
  const m = normalizeModel({ type: 'uml', version: 1, diagram: 'class', elements: [], connectors: [] });
  const add = (b) => { const e = makeElement('class', [0, 0], {}, m); e.bounds = b; m.elements.push(e); return e; };
  const a = add([0, 0, 100, 60]), b = add([400, 0, 100, 60]), wall = add([200, -20, 100, 100]);
  const c = makeConnector('association', a.id, b.id, {}, m);
  m.connectors.push(c);
  const way = routeAround(m, c);
  assert.ok(way.length >= 2);
  const pts = [[50, 30], ...way, [450, 30]];
  const [wx, wy, ww, wh] = fitBounds(wall);
  for (let i = 1; i < way.length; i++) {
    const [p, q] = [way[i - 1], way[i]];
    assert.ok(p[0] === q[0] || p[1] === q[1]);
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    assert.ok(!(mid[0] > wx && mid[0] < wx + ww && mid[1] > wy && mid[1] < wy + wh));
  }
  assert.ok(pts.length > 2);
  wall.bounds = [200, 300, 100, 100];
  assert.deepEqual(routeAround(m, c), []);
});

test('a class tells its name from each attribute and operation line', async () => {
  const { compartmentAt, compartmentRow } = await import('./uml.js');
  const e = makeElement('class', [0, 0], { props: { attributes: [{ visibility: '-', name: 'a', type: 'int' }, { visibility: '-', name: 'b', type: 'int' }], operations: [{ visibility: '+', name: 'run', params: [], returns: 'void' }] } });
  const [x, y, w] = fitBounds(e);
  assert.equal(compartmentAt(e, [x + w / 2, y + 10]).part, 'name');
  const second = compartmentRow(e, 'attributes', 1);
  assert.deepEqual(compartmentAt(e, [x + w / 2, second[1] + second[3] / 2]), { part: 'attributes', list: 'attribute', index: 1 });
  const op = compartmentRow(e, 'operations', 0);
  assert.deepEqual(compartmentAt(e, [x + w / 2, op[1] + op[3] / 2]), { part: 'operations', list: 'operation', index: 0 });
  assert.equal(compartmentAt(e, [x - 5, y + 10]), null);
});

test('flowcharts: colored step cards with multiline body, decisions and terminals, no UML badge', () => {
  const m = starterModel('flowchart');
  assert.equal(m.badge, false);
  assert.equal(umlName(m), 'Flowchart');
  const tall = makeElement('flowCard', [0, 0], { name: 'Check traps', props: { body: 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5', color: '#dc2626' } });
  assert.ok(fitBounds(tall)[3] > tall.bounds[3], 'tall body grows card height');
  const dec = makeElement('flowDecision', [240, 0], { name: 'Continuous?' });
  const term = makeElement('flowTerminal', [420, 0], { name: 'Done', props: { color: '#059669' } });
  m.elements.push(tall, dec, term);
  const { svg } = renderUml(m);
  assert.ok(!svg.includes('uml-badge'));
  assert.ok(svg.includes('stroke="#2563eb"') && svg.includes('stroke="#dc2626"') && svg.includes('stroke="#059669"'));
  assert.ok(svg.includes('Line 5') && svg.includes('Continuous?') && svg.includes('Done'));
});

test('compact classes collapse empty compartments, packages clip to body top, and connector labels avoid multiplicities', () => {
  const compact = makeElement('class', [0, 0], { name: 'Paciente', bounds: [0, 0, 90, 40] });
  assert.deepEqual(fitBounds(compact), [0, 0, 90, 40], 'tight empty class does not inflate past 40px');
  const compactSvg = renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [compact], connectors: [] }).svg;
  assert.equal((compactSvg.match(/<line /g) || []).length, 0, 'no empty compartment dividers in compact class');

  const full = makeElement('class', [0, 0], { name: 'Paciente', bounds: [0, 0, 180, 100] });
  const fullSvg = renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [full], connectors: [] }).svg;
  assert.equal((fullSvg.match(/<line /g) || []).length, 2, 'default-height class still draws both empty compartments');

  const topPkg = makeElement('package', [0, 0], { name: 'Usuarios', bounds: [0, 0, 300, 120] });
  const botPkg = makeElement('package', [0, 200], { name: 'Recetas', bounds: [0, 200, 300, 120] });
  const dep = makeConnector('dependency', botPkg.id, topPkg.id);
  const pkgPath = connectorPath({ type: 'uml', version: 1, diagram: 'package', elements: [topPkg, botPkg], connectors: [dep] }, dep);
  assert.equal(pkgPath[0][1], 218, 'connector leaving package top right of tab attaches to body border y + 18');

  const a = makeElement('class', [100, 0], { name: 'Receta', bounds: [100, 0, 100, 40] });
  const b = makeElement('class', [100, 100], { name: 'Video', bounds: [100, 100, 100, 40] });
  const v = makeConnector('association', a.id, b.id, { props: { name: 'tiene', fromEnd: { role: '', multiplicity: '0..1', navigable: false }, toEnd: { role: '', multiplicity: '0..*', navigable: false } } });
  const vSvg = renderUml({ type: 'uml', version: 1, diagram: 'class', elements: [a, b], connectors: [v] }).svg;
  const xOf = (s) => Number([...vSvg.matchAll(/<text x="([\d.-]+)"[^>]*>([^<]*)<\/text>/g)].find((m) => m[2] === s)?.[1]);
  assert.ok(xOf('0..1') < 150 && xOf('0..*') < 150 && xOf('tiene') > 150, 'vertical multiplicities sit opposite the middle label');
});

test('fork and join branches attach directly above or below each action', () => {
  const elements = [
    { id: 'start', type: 'fork', bounds: [0, 0, 300, 8] },
    { id: 'a', type: 'action', name: 'Prepare', bounds: [10, 70, 100, 50] },
    { id: 'end', type: 'join', bounds: [0, 180, 300, 8] },
  ];
  const model = normalizeModel({ diagram: 'activity', elements });
  assert.deepEqual(connectorPath(model, { from: 'start', to: 'a' }), [[60, 8], [60, 70]]);
  assert.deepEqual(connectorPath(model, { from: 'a', to: 'end' }), [[60, 120], [60, 180]]);
});

test('long package titles expand the tab and incoming arrows meet the expanded edge', () => {
  const model = normalizeModel({ diagram: 'package', elements: [
    { id: 'p', type: 'package', name: 'Solicitudes de Publicación', bounds: [0, 150, 320, 100] },
    { id: 'q', type: 'package', name: 'Source', bounds: [0, 0, 320, 80] },
  ] });
  assert.deepEqual(connectorPath(model, { from: 'q', to: 'p' }).at(-1), [160, 150]);
  assert.match(renderUml(model).svg, /M0 168V150H2\d\d/);
});

test('first-render arrowheads align with incoming segments for diamonds, rounded boxes, pills, and interior waypoints', () => {
  const dec = makeElement('flowDecision', [120, 40], { id: 'd1', name: 'Valid?' });
  const card = makeElement('flowCard', [340, 150], { id: 'c1', name: 'Process', props: { body: 'Line 1\nLine 2\nLine 3' } });
  const pill = makeElement('flowTerminal', [340, 20], { id: 't1', name: 'Done' });
  // Stale waypoint sitting inside the target card (simulating pre-layout / stale anchor)
  const e1 = makeConnector('edge', 'd1', 'c1', { id: 'conn1', waypoints: [[360, 185]] });
  // Bidirectional parallel edges between diamond and pill
  const e2 = makeConnector('edge', 'd1', 't1', { id: 'conn2' });
  const e3 = makeConnector('edge', 't1', 'd1', { id: 'conn3' });
  const model = { type: 'uml', version: 1, diagram: 'flowchart', elements: [dec, card, pill], connectors: [e1, e2, e3] };

  const pts1 = connectorPath(model, e1);
  assert.equal(pts1.length, 2, 'stale interior waypoint is stripped so path goes cleanly from diamond to card');
  const dx1 = pts1[1][0] - pts1[0][0], dy1 = pts1[1][1] - pts1[0][1];
  const l1 = Math.hypot(dx1, dy1);
  const ux1 = dx1 / l1, uy1 = dy1 / l1;

  // Render on the very first call and verify the filled arrowhead triangle points along (ux1, uy1)
  const { svg } = renderUml(model, { ids: true });
  const connBlock = svg.match(/data-uml-id="conn1"[^>]*>([\s\S]*?)<\/g>/)?.[1] || '';
  const arrowPath = connBlock.match(/<path d="M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)Z"/) || [];
  assert.ok(arrowPath.length === 7, 'filled arrowhead path rendered');
  const [, ax, ay, tx, ty, bx, by] = arrowPath.map(Number);
  const baseX = (ax + bx) / 2, baseY = (ay + by) / 2;
  const adx = tx - baseX, ady = ty - baseY, al = Math.hypot(adx, ady) || 1;
  const dot = (adx / al) * ux1 + (ady / al) * uy1;
  assert.ok(dot > 0.999, `arrowhead axis aligns with edge vector on first render (cos=${dot})`);

  // Parallel edges between diamond and pill should be parallel and land on the pill's rounded boundary
  const pts2 = connectorPath(model, e2);
  const pts3 = connectorPath(model, e3);
  const v2 = [pts2[1][0] - pts2[0][0], pts2[1][1] - pts2[0][1]];
  const v3 = [pts3[0][0] - pts3[1][0], pts3[0][1] - pts3[1][1]];
  const cosPar = (v2[0] * v3[0] + v2[1] * v3[1]) / (Math.hypot(...v2) * Math.hypot(...v3));
  assert.ok(cosPar > 0.999, `parallel connectors between diamond and pill stay parallel (cos=${cosPar})`);
});

test('flowchart and diagram shape aliases render differentiated shapes instead of collapsing to plain squares', () => {
  const model = {
    type: 'uml',
    diagram: 'flowchart',
    elements: [
      { id: 'n1', type: 'diamond', name: 'Check?', bounds: [20, 20, 120, 64] },
      { id: 'n2', type: 'stadium', name: 'Start', bounds: [200, 20, 140, 44] },
      { id: 'n3', type: 'rounded', name: 'Action', bounds: [200, 100, 140, 48] },
      { id: 'n4', type: 'circle', name: 'S0', bounds: [20, 120, 48, 48] },
    ],
    connectors: [{ id: 'c1', type: 'edge', from: 'n2', to: 'n1' }],
  };
  const { svg } = renderUml(model, { ids: true });
  const part = (id) => svg.match(new RegExp(`data-uml-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`))?.[1] || '';
  assert.match(part('n1'), /<path d="M[\d.-]+ [\d.-]+L[\d.-]+ [\d.-]+L[\d.-]+ [\d.-]+L[\d.-]+ [\d.-]+Z"/, 'diamond renders as 4-point diamond path');
  assert.match(part('n2'), /<rect[^>]+rx="22"/, 'stadium renders as pill with rx=h/2');
  assert.match(part('n3'), /<rect[^>]+rx="16"/, 'rounded renders as rounded rectangle');
  assert.match(part('n4'), /<ellipse /, 'circle renders as ellipse');
});
