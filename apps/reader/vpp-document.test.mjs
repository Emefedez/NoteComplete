import test from 'node:test';
import assert from 'node:assert/strict';
import { vppDiagramModel, vppMarkdown } from './vpp-document.js';
import { fitBounds } from './uml.js';

test('vppDiagramModel hides attributes when showAttributeType=0 and keeps DiagramOverview waypoints inside package', () => {
  const models = new Map([
    ['m1', { id: 'm1', name: 'Usuario', type: 'Class', definition: '\tabstract=T;\n\t{a1:"alias":Attribute {\n\t\ttype_string="String";\n\t}}\n\t{a2:"email":Attribute {\n\t\ttype_string="String";\n\t}}' }],
    ['m2', { id: 'm2', name: 'Paciente', type: 'Class', definition: '' }],
    ['mo', { id: 'mo', name: 'Usuarios', type: 'DiagramOverview', definition: '\tdiagramId="d_sub";\n' }],
  ]);
  const sub = {
    id: 'd_sub',
    name: 'Usuarios',
    type: 'ClassDiagram',
    shapes: [
      { id: 's1', type: 'Class', modelId: 'm1', name: 'Usuario', x: 50, y: 50, width: 100, height: 40, definition: '\tshowAttributeType=0;\n\tshowOperationType=1;\n', points: [] },
      { id: 's2', type: 'Class', modelId: 'm2', name: 'Paciente', x: 50, y: 120, width: 100, height: 40, definition: '\tshowAttributeType=1;\n', points: [] },
      { id: 'c1', type: 'Association', modelId: 'mc', name: 'asigna', fromId: 's1', toId: 's2', points: [{ x: 100, y: 160 }, { x: 100, y: 240 }, { x: 150, y: 240 }, { x: 150, y: 160 }] },
    ],
  };
  const overview = {
    id: 'd_pkg',
    name: 'DP',
    type: 'PackageDiagram',
    shapes: [
      { id: 'ov1', type: 'DiagramOverview', modelId: 'mo', name: 'Usuarios', x: 20, y: 20, width: 260, height: 180, definition: '', points: [] },
    ],
  };
  const diagramsById = new Map([['d_sub', sub], ['d_pkg', overview]]);

  const subModel = vppDiagramModel(sub, models, diagramsById);
  const usuario = subModel.elements.find((e) => e.name === 'Usuario');
  assert.deepEqual(usuario.props.attributes, [], 'showAttributeType=0 hides all attributes');
  assert.equal(fitBounds(usuario)[3], 40, 'collapsed class stays at 40px height');

  const pkgModel = vppDiagramModel(overview, models, diagramsById);
  const pkg = pkgModel.elements.find((e) => e.id === 'ov1');
  const conn = pkgModel.connectors[0];
  for (const [wx, wy] of conn.waypoints) {
    assert.ok(wx >= pkg.bounds[0] && wx <= pkg.bounds[0] + pkg.bounds[2], `waypoint x=${wx} inside package`);
    assert.ok(wy >= pkg.bounds[1] + 18 && wy <= pkg.bounds[1] + pkg.bounds[3], `waypoint y=${wy} inside package`);
  }
});

test('vppMarkdown unescapes Markdown punctuation in TextualAnalysis documents', () => {
  const project = {
    name: 'Demo',
    models: [],
    explorer: [{ id: 'ta1', kind: 'diagram', name: 'AT - Demo', type: 'TextualAnalysis' }],
    diagrams: [{
      id: 'ta1',
      name: 'AT - Demo',
      type: 'TextualAnalysis',
      documentHtml: '<body><p>2.1 Identidad</p><p>- Primer punto</p><p>### 2.2 Perfiles</p></body>',
      shapes: [],
    }],
  };
  const md = vppMarkdown(project);
  assert.doesNotMatch(md, /2\\\.1|\\- |\\###/);
});
