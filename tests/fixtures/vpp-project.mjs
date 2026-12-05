import { DatabaseSync } from 'node:sqlite';

function definition(id, name, type, fields = '') {
  return Buffer.from(`${id}:"${name}":${type} {\n${fields}\n}`);
}

export function createVppFixture(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec(`
      CREATE TABLE PROJECT_INFO (ID, NAME, DB_VERSION, PROJECT_VERSION, DEFINITION, ROOT_MODEL_ELEMENTS_DEFINITION, DIAGRAMS_DEFINITION);
      CREATE TABLE MODEL_ELEMENT (ID, USER_ID, USER_ID_PARENT, MODEL_TYPE, PARENT_ID, NAME, DEFINITION);
      CREATE TABLE DIAGRAM (ID, DIAGRAM_TYPE, PARENT_MODEL_ID, NAME, DEFINITION);
      CREATE TABLE DIAGRAM_ELEMENT (ID, SHAPE_TYPE, DIAGRAM_ID, MODEL_ELEMENT_ID, COMPOSITE_MODEL_ELEMENT_ADDRESS, REF_MODEL_ELEMENT_ADDRESS, PARENT_ID, DEFINITION);
      CREATE TABLE PROJECT_FILE (PATH, CONTENT, STATUS);
    `);
    db.prepare('INSERT INTO PROJECT_INFO VALUES (?, ?, ?, ?, ?, ?, ?)').run('project', 'Diseño', '20121026', '20260622',
      definition('project', 'Diseño', 'Project'), null, 'rootDiagrams:"rootDiagrams":rootDiagrams {\n\tChild=(<classes>, <words>, <empty>);\n}');
    const model = db.prepare('INSERT INTO MODEL_ELEMENT (ID, MODEL_TYPE, PARENT_ID, NAME, DEFINITION) VALUES (?, ?, ?, ?, ?)');
    model.run('pkg', 'Package', null, 'Gestión', definition('pkg', 'Gestión', 'Package'));
    model.run('second', 'Package', null, 'Operaciones', definition('second', 'Operaciones', 'Package'));
    model.run('user', 'Class', 'pkg', 'Usuario', definition('user', 'Usuario', 'Class'));
    model.run('cand', 'CandidateItem', null, 'Usuario', definition('cand', 'Usuario', 'CandidateItem', '\tcandidateItemText="usuarios";\n\tcreateModel=<pkg:user>;'));
    const diagram = db.prepare('INSERT INTO DIAGRAM VALUES (?, ?, ?, ?, ?)');
    diagram.run('classes', 'ClassDiagram', 'pkg', 'Clases', definition('classes', 'Clases', 'ClassDiagram'));
    diagram.run('words', 'TextualAnalysis', 'pkg', 'Análisis', definition('words', 'Análisis', 'TextualAnalysis', '\ttextualAnalysisDocument="<body>Los usuarios</body>";'));
    diagram.run('empty', 'GridDiagram', null, 'Vacío', definition('empty', 'Vacío', 'GridDiagram'));
    const shape = db.prepare('INSERT INTO DIAGRAM_ELEMENT (ID, SHAPE_TYPE, DIAGRAM_ID, MODEL_ELEMENT_ID, PARENT_ID, DEFINITION) VALUES (?, ?, ?, ?, ?, ?)');
    shape.run('box', 'Package', 'classes', 'pkg', null, definition('box', 'Gestión', 'Package', '\tx=12;\n\ty=22;\n\twidth=300;\n\theight=180;'));
    shape.run('node', 'Class', 'classes', 'user', 'box', definition('node', 'Usuario', 'Class', '\tx=42;\n\ty=54;\n\twidth=80;\n\theight=40;'));
    shape.run('copy', 'Class', 'classes', 'user', null, definition('copy', 'Usuario', 'Class', '\tx=210;\n\ty=54;\n\twidth=80;\n\theight=40;'));
    shape.run('edge', 'Association', 'classes', null, null, definition('edge', 'enlace', 'Association',
      '\tx=100;\n\ty=64;\n\t_points="22,10;110,10;";\n\t_fromShape=<classes:node>;\n\t_toShape=<classes:copy>;'));
    shape.run('term', 'CandidateItem', 'words', 'cand', null, definition('term', 'Usuario', 'CandidateItem'));
  } finally {
    db.close();
  }
}
