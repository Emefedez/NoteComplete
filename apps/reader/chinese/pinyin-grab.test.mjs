import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOcrPinyin,
  extractPinyinTokens,
  parseGrabbedChinese,
  resolvePinyinToHanzi,
  formatStyledCopy,
} from './pinyin-grab.js';

test('normalizeOcrPinyin cleans OCR artifacts while preserving tone marks and syllable boundaries', () => {
  assert.equal(normalizeOcrPinyin('nǐ\u3000hǎo  shì\u00A0jiè'), 'nǐ hǎo shì jiè');
  assert.equal(normalizeOcrPinyin('ni 3 hao 3'), 'ni3 hao3');
  assert.equal(normalizeOcrPinyin('lv3 xing2'), 'lü3 xing2');
  assert.equal(normalizeOcrPinyin('nu:3 er2'), 'nü3 er2');
  assert.equal(normalizeOcrPinyin('xi\u2019an | tian\u2018anmen'), "xi'an tian'anmen");
  assert.equal(normalizeOcrPinyin('ｎｉ３　ｈａｏ３'), 'ni3 hao3');
  assert.equal(normalizeOcrPinyin('nǐ hǎo\nxiè xie'), 'nǐ hǎo\nxiè xie');
});

test('extractPinyinTokens recognizes tone-marked, tone-numbered, and toneless Pinyin', () => {
  const marked = extractPinyinTokens('nǐ hǎo shì jiè');
  assert.equal(marked.isPinyin, true);
  assert.deepEqual(marked.syllables, ['nǐ', 'hǎo', 'shì', 'jiè']);
  assert.equal(marked.normalized, 'ni3 hao3 shi4 jie4');
  assert.equal(marked.toneMarked, 'nǐ hǎo shì jiè');

  const joinedMarked = extractPinyinTokens('nǐhǎo');
  assert.equal(joinedMarked.isPinyin, true);
  assert.deepEqual(joinedMarked.syllables, ['nǐ', 'hǎo']);
  assert.equal(joinedMarked.toneMarked, 'nǐ hǎo');

  const numbered = extractPinyinTokens('ni3hao3');
  assert.equal(numbered.isPinyin, true);
  assert.deepEqual(numbered.syllables, ['nǐ', 'hǎo']);
  assert.equal(numbered.toneMarked, 'nǐ hǎo');

  const singleMarked = extractPinyinTokens('hǎo');
  assert.equal(singleMarked.isPinyin, true);
  assert.deepEqual(singleMarked.syllables, ['hǎo']);

  const tonelessJoined = extractPinyinTokens('zhongguo');
  assert.equal(tonelessJoined.isPinyin, true);
  assert.deepEqual(tonelessJoined.syllables, ['zhong', 'guo']);
  assert.equal(tonelessJoined.toneMarked, 'zhong guo');

  const tonelessPhrase = extractPinyinTokens('ni hao ma');
  assert.equal(tonelessPhrase.isPinyin, true);
  assert.deepEqual(tonelessPhrase.syllables, ['ni', 'hao', 'ma']);

  const apostrophe = extractPinyinTokens("xī'ān");
  assert.equal(apostrophe.isPinyin, true);
  assert.deepEqual(apostrophe.syllables, ['xī', 'ān']);
});

test('extractPinyinTokens rejects English prose, Hanzi, and bare numbers', () => {
  for (const sample of [
    'the quick brown fox',
    'hello world',
    'Vocabulary',
    'Chapter 1',
    'page',
    'time line',
    'more data here',
    '2024',
    '你好',
    'a',
    '',
  ]) {
    const res = extractPinyinTokens(sample);
    assert.equal(res.isPinyin, false, `Expected "${sample}" not to be Pinyin`);
  }
});

test('parseGrabbedChinese classifies Pinyin-only, Hanzi-only, stacked, inline, and bbox-paired inputs', () => {
  // Pinyin-only
  const pyOnly = parseGrabbedChinese('nǐ hǎo shì jiè');
  assert.equal(pyOnly.mode, 'pinyin');
  assert.deepEqual(pyOnly.hanLines, []);
  assert.deepEqual(pyOnly.pinyinLines, ['nǐ hǎo shì jiè']);
  assert.deepEqual(pyOnly.pairs, []);

  // Hanzi-only with non-Chinese noise
  const hanOnly = parseGrabbedChinese('Vocabulary\n电 话\n手 机');
  assert.equal(hanOnly.mode, 'han');
  assert.deepEqual(hanOnly.hanLines, ['电话', '手机']);
  assert.deepEqual(hanOnly.pinyinLines, []);
  assert.equal(hanOnly.hanText, '电话\n手机');

  // Stacked ruby (Pinyin above Hanzi)
  const stackedAbove = parseGrabbedChinese('nǐ hǎo\n你好');
  assert.equal(stackedAbove.mode, 'paired');
  assert.deepEqual(stackedAbove.pairs, [{ han: '你好', pinyin: 'nǐ hǎo', source: 'above' }]);

  // Stacked flashcard (Hanzi above Pinyin)
  const stackedBelow = parseGrabbedChinese('你好\nnǐ hǎo');
  assert.equal(stackedBelow.mode, 'paired');
  assert.deepEqual(stackedBelow.pairs, [{ han: '你好', pinyin: 'nǐ hǎo', source: 'below' }]);

  // Inline parentheses and brackets
  const inlineParen = parseGrabbedChinese('你好 (nǐ hǎo)');
  assert.equal(inlineParen.mode, 'paired');
  assert.deepEqual(inlineParen.pairs, [{ han: '你好', pinyin: 'nǐ hǎo', source: 'inline' }]);

  const inlineBracket = parseGrabbedChinese('你好[nǐhǎo]');
  assert.equal(inlineBracket.mode, 'paired');
  assert.deepEqual(inlineBracket.pairs, [{ han: '你好', pinyin: 'nǐ hǎo', source: 'inline' }]);

  const perCharBracket = parseGrabbedChinese('你[nǐ]好[hǎo]');
  assert.equal(perCharBracket.mode, 'paired');
  assert.deepEqual(perCharBracket.pairs, [{ han: '你好', pinyin: 'nǐ hǎo', source: 'inline' }]);

  // Structured OCR lines with bounding boxes
  const structured = parseGrabbedChinese({
    text: 'nǐ hǎo\n你好\nxiè xie\n谢谢',
    lines: [
      { text: 'nǐ hǎo', bbox: { x0: 10, y0: 10, x1: 120, y1: 30 } },
      { text: '你好', bbox: { x0: 12, y0: 34, x1: 118, y1: 72 } },
      { text: 'xiè xie', bbox: { x0: 10, y0: 110, x1: 120, y1: 130 } },
      { text: '谢谢', bbox: { x0: 12, y0: 134, x1: 118, y1: 172 } },
    ],
  });
  assert.equal(structured.mode, 'paired');
  assert.deepEqual(structured.pairs, [
    { han: '你好', pinyin: 'nǐ hǎo', source: 'above' },
    { han: '谢谢', pinyin: 'xiè xie', source: 'above' },
  ]);

  // Non-Chinese English
  const none = parseGrabbedChinese('The quick brown fox');
  assert.equal(none.mode, 'none');
});

test('resolvePinyinToHanzi resolves single-line, multi-clause, and multi-line Pinyin', async () => {
  const dict = {
    'ni3 hao3': [
      { text: '你好', pinyin: 'nǐ hǎo', consumed: 8, gloss: 'hello' },
      { text: '拟好', pinyin: 'nǐ hǎo', consumed: 8, gloss: 'draft well' },
    ],
    'shi4 jie4': [
      { text: '世界', pinyin: 'shì jiè', consumed: 9, gloss: 'world' },
      { text: '视界', pinyin: 'shì jiè', consumed: 9, gloss: 'horizon' },
    ],
    'xie4 xie': [
      { text: '谢谢', pinyin: 'xiè xie', consumed: 8, gloss: 'thanks' },
    ],
  };
  const calls = [];
  const candidatesFn = async (q, opts) => {
    calls.push({ q, opts });
    return { reading: q, rest: '', items: dict[q] || [] };
  };

  const single = await resolvePinyinToHanzi('nǐ hǎo', candidatesFn, { script: 'simplified', limit: 5 });
  assert.equal(single.best, '你好');
  assert.equal(single.alternatives.length, 2);
  assert.equal(single.alternatives[1].text, '拟好');
  assert.equal(single.query, 'ni3 hao3');

  const multiClause = await resolvePinyinToHanzi('nǐ hǎo, shì jiè', candidatesFn);
  assert.equal(multiClause.best, '你好，世界');
  assert.ok(multiClause.alternatives.some((a) => a.text === '你好，视界'));

  const multiLine = await resolvePinyinToHanzi('nǐ hǎo\nxiè xie', candidatesFn);
  assert.equal(multiLine.best, '你好\n谢谢');
});

test('formatStyledCopy formats han, pinyin, bracket, paren, and aligned/phrase ruby HTML', () => {
  assert.equal(formatStyledCopy('你好', 'nǐ hǎo', 'han'), '你好');
  assert.equal(formatStyledCopy('你好', 'ni3 hao3', 'pinyin'), 'nǐ hǎo');
  assert.equal(formatStyledCopy('你好', 'nǐ hǎo', 'bracket'), '你好[nǐ hǎo]');
  assert.equal(formatStyledCopy('你好', 'nǐ hǎo', 'paren'), '你好 (nǐ hǎo)');
  assert.equal(
    formatStyledCopy('你好', 'nǐ hǎo', 'html'),
    '<ruby>你<rt>nǐ</rt>好<rt>hǎo</rt></ruby>',
  );
  // Punctuation preserved outside ruby runs when syllable count matches Han count
  assert.equal(
    formatStyledCopy('你好，世界', 'nǐ hǎo shì jiè', 'html'),
    '<ruby>你<rt>nǐ</rt>好<rt>hǎo</rt></ruby>，<ruby>世<rt>shì</rt>界<rt>jiè</rt></ruby>',
  );
  // Phrase fallback when syllable count does not match Han count
  assert.equal(
    formatStyledCopy('你好世界', 'nǐhǎo', 'html'),
    '<ruby>你好世界<rt>nǐhǎo</rt></ruby>',
  );
  // Multi-line bracket and HTML
  assert.equal(
    formatStyledCopy('你好\n世界', 'nǐ hǎo\nshì jiè', 'bracket'),
    '你好[nǐ hǎo]\n世界[shì jiè]',
  );
  assert.equal(
    formatStyledCopy('你好\n世界', 'nǐ hǎo\nshì jiè', 'html'),
    '<ruby>你<rt>nǐ</rt>好<rt>hǎo</rt></ruby><br><ruby>世<rt>shì</rt>界<rt>jiè</rt></ruby>',
  );
});
