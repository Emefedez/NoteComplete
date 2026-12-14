import test from 'node:test';
import assert from 'node:assert/strict';
import { answerPattern, questionKey } from './answer.js';

test('a name does not supply the missing surname', () => {
  for (const q of ['Peter 姓什么?', 'Peter姓什麼？', '1. Peter 姓 什 么 ？']) {
    const model = answerPattern(q);
    assert.equal(model.prefix + '___' + model.suffix, 'Peter姓___。');
    assert.equal(model.slot, 'apellido');
  }
});
test('answer changes the addressee, preserves a third person, and declines unknown patterns', () => {
  assert.equal(answerPattern('你叫什么名字？').prefix, '我叫');
  assert.equal(answerPattern('她几岁？').prefix, '她');
  assert.equal(answerPattern('您贵姓？').prefix, '我姓');
  assert.equal(answerPattern('你好吗？'), null);
  assert.equal(answerPattern('你几岁？你叫什么名字？'), null);
});

import { workbookExamples, generatePattern, parsePattern } from './answer.js';
test('every workbook example has an editable local answer', () => {
  for (const q of workbookExamples) {
    const pattern = answerPattern(q);
    assert.ok(pattern?.example && pattern.hint && pattern.slot, q);
  }
  const reply = q => { const p = answerPattern(q); return p.prefix + p.example + p.suffix; };
  assert.equal(reply('马克：你姐姐在哪里工作？'), '我姐姐在医院工作。');
  assert.equal(reply('David: 你的手机号码是多少？'), '我的手机号码是一三八零零零零零零零零。');
  assert.equal(reply('今天星期几？'), '今天星期三。');
  assert.equal(reply('他做什么工作？'), '他是记者。');
  assert.equal(reply('我们一起去吃饭，好吗？'), '好啊，我们一起去吧。');
});
test('AI builds a single editable slot from the question only', async () => {
  const valid = {pattern:'我会说_。',example:'汉语',slot:'idioma',hint:'Indica el idioma.'};
  const ai = {
    providers: async () => [{id:'test', available:true}],
    run: async request => {
      assert.equal(request.provider,'test');
      assert.deepEqual(request.images,[]);
      assert.equal(request.notePath, undefined);
      assert.match(request.prompt,/你会说什么语言/);
      return {text:JSON.stringify(valid)};
    },
  };
  const q = '你会说什么语言？';
  assert.equal(answerPattern(q),null);
  const pattern = await generatePattern(q,ai,'test');
  assert.equal(pattern.prefix + pattern.example + pattern.suffix,'我会说汉语。');
  assert.equal(await generatePattern(q,ai,'test',()=>false),null);
  await assert.rejects(generatePattern(q,null,'test'), /proveedor/);
  for (const pattern of ['我会说。','我_说_。','only_']) {
    assert.throws(()=>parsePattern(JSON.stringify({...valid,pattern,example:'blank'})),/válida/);
  }
});

test('saved questions tolerate OCR spacing and punctuation but preserve names', () => {
  assert.equal(questionKey(' Peter 姓 什 么？ '), questionKey('Peter姓什么?'));
  assert.equal(questionKey('你 会说什么语言'), questionKey('你会说什么语言？'));
  assert.notEqual(questionKey('Peter姓什么？'), questionKey('Anna姓什么？'));
  assert.notEqual(questionKey('你会说什么语言？'), questionKey('他会说什么语言？'));
});
