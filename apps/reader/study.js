// Study: flashcards and quizzes made by the user's own AI tool from the
// note's pages (images with tape lifted, plus typed/PDF/OCR/audio text).
// Decks are kept per note, reviewed and edited here, practised as flip cards
// and exported to Anki's text import.
import { factCheckPrompt, cleanFindings, findingsMarkdown, referenceText } from './fact-check.js';
import { pagesContext, jsonFrom, notesBlock, hasClipboardImage, clipboardImages, canvasImage, labelledText } from './ai-context.js';
import { quizPrompt, prepareQuestions, quizCards, isRight, DEFAULT_QUIZ_PROMPT } from './quiz.js';
import { modelPicker } from './model-picker.js';
import { scratchButton, newId, normalizeMessageImages, renderMessageImages, openImagePreview } from './scratchpad.js';
import { renderMarkdown } from './rich-text.js';
import { renderAnswer } from './chat.js';
import { runAI, smallStudy } from './small-model.js';
import { buildPack } from './study-pack.js';
import { icon } from './icons.js';
import { chineseField } from './chinese/ime.js';
import { ankiChinese, cardZh, ANKI_FORMATS } from './chinese/vocab.js';
import { openContextMenu } from './context-menu.js';

const $ = id => document.getElementById(id);
const BATCH = 6, PARALLEL = 3;

// Anki text import, same layout as the MCP server's write_anki_deck.
export function ankiText(deck, cards) {
  const cell = s => String(s).replace(/\t/g, '    ').replace(/\r?\n/g, '<br>');
  return [`#separator:tab`, `#html:true`, `#deck:${cell(deck).replace(/<br>/g, ' ')}`, `#tags column:3`,
    ...cards.map(c => `${cell(c.front)}\t${cell(c.back)}\t${c.page ? `p${c.page}` : ''}`)].join('\n') + '\n';
}

// Cards keep their line breaks (lists split by listLines) when shown as Markdown.
export function cardMarkdown(text) {
  return String(text ?? '').replace(/([^\n])\n(?!\n)/g, '$1  \n');
}
// Several decks in one Anki file: the deck goes in a column ("Note::Deck").
export function ankiDecks(groups) {
  const cell = s => String(s).replace(/\t/g, '    ').replace(/\r?\n/g, '<br>');
  return ['#separator:tab', '#html:true', '#tags column:3', '#deck column:4',
    ...groups.flatMap(({ deck, cards }) => cards.filter(c => String(c.front).trim() && String(c.back).trim())
      .map(c => `${cell(c.front)}\t${cell(c.back)}\t${c.page ? `p${c.page}` : ''}\t${cell(deck).replace(/<br>/g, ' ')}`))].join('\n') + '\n';
}
// A note's flashcard decks and quizzes as Anki decks named "Note::Deck".
export function studyGroups(note, decks = [], quizzes = []) {
  const name = String(note || 'NoteComplete').replace(/::/g, ':');
  return [...decks.map(d => ({ deck: `${name}::${d.title || 'Flashcards'}`, cards: d.cards || [] })),
    ...quizzes.map(q => ({ deck: `${name}::${q.title || 'Quiz'}`, cards: quizCards(q) }))].filter(g => g.cards.length);
}

// Models often write an enumeration inline ("… 1) a. 2) b. 3) c."); put each
// numbered item on its own line. Only a run that counts up from 1 or a) is split,
// so "(8,4)" or a lone "2)" stay where they are.
export function listLines(text) {
  const markers = [...text.matchAll(/(^|[\s:;.])(\d{1,2}|[a-h])\)\s/g)];
  const value = m => /\d/.test(m[2]) ? Number(m[2]) : m[2].charCodeAt(0) - 96;
  const run = [];
  for (const m of markers) if (value(m) === run.length + 1) run.push(m);
  if (run.length < 2) return text;
  let out = '', last = 0;
  for (const m of run) {
    const at = m.index + m[1].length;
    out += text.slice(last, at).replace(/[ \t]+$/, '') + (at && !/\n$/.test(text.slice(0, at)) ? '\n' : '');
    last = at;
  }
  return out + text.slice(last);
}
export function cleanCards(value, pages = []) {
  const list = value?.cards || value?.flashcards || value?.deck || (Array.isArray(value) ? value : []);
  return list.filter(c => typeof c?.front === 'string' && typeof c?.back === 'string' && c.front.trim() && c.back.trim())
    .map(c => {
      let pageNum = undefined;
      if (Number.isInteger(c.page)) pageNum = c.page;
      else if (typeof c.page === 'string') {
        const m = c.page.match(/\d+/);
        if (m) pageNum = Number(m[0]);
      }
      if (pages.length && Number.isInteger(pageNum)) {
        if (!pages.includes(pageNum - 1) && pageNum >= 1 && pageNum <= pages.length) {
          pageNum = pages[pageNum - 1] + 1;
        }
      }
      return {
        front: listLines(c.front.trim()),
        back: listLines(c.back.trim()),
        page: Number.isInteger(pageNum) ? pageNum : undefined
      };
    });
}
export function cleanQuestions(value) {
  return (value?.questions || []).filter(q => typeof q?.question === 'string' && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)
    .map(q => ({ question: q.question.trim(), options: q.options.map(String), answer: q.answer, explanation: String(q.explanation || ''), page: Number.isInteger(q.page) ? q.page : undefined }));
}

// Double check of one flashcard while practising: the AI re-reads the card's
// page and keeps or fixes the answer (and the question only if it must).
// withPage: true for a note page (image and text), 'section' for a text document's section.
const fromWords = withPage => (withPage === 'section' ? ' (the attached text is the section of the document it comes from)' : withPage ? ' (the attached image and text are the page it comes from)' : '');
export function cardCheckPrompt(card, withPage) {
  return `A student practising a flashcard made from their notes thinks it may be wrong${fromWords(withPage)}. Using the notes, check the answer and fix it if it is wrong, incomplete or misleading: keep it short and put each item of a list on its own line (\\n). Change the question only if it is ambiguous or does not match the answer. Write in the card's language.\nQuestion: ${card.front}\nAnswer: ${card.back}\nReply with ONLY JSON: {"correct": true or false, "front": "the question", "back": "the answer", "reason": "two or three sentences that cite the notes"}`;
}
// Ask AI about a card while practising: a short tutor explanation, then follow-ups.
export function cardAskPrompt(card, withPage, history = [], question = '') {
  const talk = history.map(m => `${m.role === 'user' ? 'Student' : 'You'}: ${m.content}`).join('\n\n');
  return [
    `A student practising a flashcard made from their notes does not fully understand it${fromWords(withPage)}. Explain the idea behind it using the notes, clearly and briefly, in the card's language; a short example or steps help. Say so if the notes do not cover it.`,
    `Question: ${card.front}\nAnswer: ${card.back}`,
    talk && `Conversation so far:\n${talk}`,
    question && `Student: ${question}`,
  ].filter(Boolean).join('\n\n');
}
export function cardVerdict(value, card) {
  const text = (v, fallback) => typeof v === 'string' && v.trim() ? listLines(v.trim()) : fallback;
  return { correct: value?.correct === true, front: text(value?.front, card.front), back: text(value?.back, card.back), reason: typeof value?.reason === 'string' ? value.reason.trim() : '' };
}

// The JSON shapes the prompts ask for, as JSON Schema. The model in this app
// (local-ai.js) is constrained to them; the desktop tools ignore the field.
export function studySchema(kind) {
  const page = { type: 'integer' };
  if (kind === 'cards') return { type: 'object', properties: { cards: { type: 'array', items: { type: 'object', properties: { front: { type: 'string' }, back: { type: 'string' }, page }, required: ['front', 'back', 'page'] } } }, required: ['cards'] };
  if (kind === 'quiz') return { type: 'object', properties: { questions: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' }, source: { type: 'object', properties: { page, quote: { type: 'string' } }, required: ['page'] } }, required: ['question', 'options', 'answer', 'source'] } } }, required: ['questions'] };
  return undefined;
}

export function prompts(kind, { amount, language, title, unit = 'page', pages = [] }) {
  const lang = language ? `Write in ${language}.` : "Write in the note's own language.";
  const count = pages.length || 1;
  const total = (Number(amount) || 4) * count;
  const pageNums = pages.length ? pages.map(p => p + 1) : [1];
  const samplePage = pageNums[0];
  const multiInfo = count > 1
    ? `This request covers ${count} ${unit}s (${pageNums.join(', ')}). Make about ${amount} flashcards per ${unit}, for a TOTAL of about ${total} flashcards across these ${count} ${unit}s. Distribute them evenly and do NOT stop early.`
    : `Make about ${amount} flashcards per ${unit}.`;
  const multiQuestions = count > 1
    ? `This request covers ${count} ${unit}s (${pageNums.join(', ')}). Write about ${amount} questions per ${unit}, for a TOTAL of about ${total} questions across these ${count} ${unit}s. Distribute the questions evenly across all ${count} ${unit}s; do NOT stop at only ${amount} questions.`
    : `Write about ${amount} multiple-choice questions per ${unit} that test understanding, each with 4 plausible options and exactly one correct.`;
  // Text documents come as numbered sections of text, without images.
  if (unit === 'section') {
    const intro = `You are helping a student study their own text document, "${title}". You get its text split into numbered sections. Cover all the material in each section evenly.`;
    if (kind === 'cards')
      return `${intro}\n${multiInfo} One fact or concept per card, a clear question on the front and a short, exact answer on the back (definitions, comparisons, causes and effects, formulas, worked steps). Keep the answer's structure: each item of a list, case or step goes on its own line (use \\n in the JSON string). For each card set "page" to the integer section number (${pageNums.join(', ')}). ${lang}\nReply with ONLY this JSON, no prose: {"cards":[{"front":"…","back":"…","page":${samplePage}}]}`;
    return `${intro}\n${multiQuestions} ${lang}\nReply with ONLY this JSON, no prose: {"questions":[{"question":"…","options":["…","…","…","…"],"answer":<index of the correct option, 0-3>,"explanation":"why, in one or two sentences","page":${samplePage}}]}`;
  }
  const intro = `You are helping a student study their own notes, "${title}". You get page images and the text extracted from those pages. The images show any tape lifted, so covered parts are readable. Cover all the material on each page evenly (printed text, slides, typed notes and handwriting alike); being highlighted or under tape does not make something more important. Ignore slide decoration and page furniture.`;
  if (kind === 'cards')
    return `${intro}\n${multiInfo} One fact or concept per card, a clear question on the front and a short, exact answer on the back (definitions, comparisons, causes and effects, formulas, worked steps). Keep the answer's structure: each item of a list, case or step goes on its own line (use \\n in the JSON string). For each card set "page" to the integer page number (${pageNums.join(', ')}). ${lang}\nReply with ONLY this JSON, no prose: {"cards":[{"front":"…","back":"…","page":${samplePage}}]}`;
  return `${intro}\n${multiQuestions} ${lang}\nReply with ONLY this JSON, no prose: {"questions":[{"question":"…","options":["…","…","…","…"],"answer":<index of the correct option, 0-3>,"explanation":"why, in one or two sentences","page":${samplePage}}]}`;
}

export function studyController({ ai, pageCanvas, pageText, pageWords = async () => null, documentInfo, currentPage, library, fingerprint, jump, status, download, notePath, jobs, quizzes, markdown = null, pagePdf = null, notesText = async () => '', continueInChat = null, keep = null, growWindow = () => {}, appendNotes = null, openNotes = null, openSavedResources = null }) {
  let mode = 'cards', cancelled = false, deck = null, practice = null, activeDeckKey = null;
  const instructions = () => { try { return localStorage.getItem('notecomplete-quiz-prompt') || DEFAULT_QUIZ_PROMPT; } catch { return DEFAULT_QUIZ_PROMPT; } };
  const key = () => `decks:${fingerprint() || documentInfo().title}`;
  const deckKey = () => activeDeckKey || key();
  const savedDecks = async (k = deckKey()) => (await library.store.get('settings', k).catch(() => null)) || [];
  const model = ai ? modelPicker($('studyModel'), $('studyModelOther'), ai) : null;
  async function fillProviders() {
    const select = $('studyProvider');
    if (select.options.length) return model.load(select.value);
    const providers = await ai.providers();
    for (const p of providers) select.add(new Option(p.available ? p.label : `${p.label} (not installed)`, p.id, false, false));
    const first = providers.find(p => p.available);
    let saved = '';
    try { saved = localStorage.getItem('notecomplete-ai-provider') || ''; } catch { /* Optional. */ }
    select.value = providers.some(p => p.id === saved && p.available) ? saved : first?.id || providers[0]?.id;
    select.onchange = () => model.load(select.value);
    await model.load(select.value);
  }
  function unavailable() {
    status('Flashcards, quizzes and chat need the desktop app with an AI tool (Claude Code, Antigravity, Codex, OpenCode or Muse Code), or a browser with WebGPU (recent Chrome, Edge or Safari) to run a model in this app.', true);
  }
  async function open(kind) {
    if (!ai) return unavailable();
    mode = kind;
    await fillProviders();
    const { pages, unit } = documentInfo(), text = unit === 'section';
    $('studyTitle').textContent = kind === 'cards' ? 'Generate flashcards' : kind === 'check' ? 'Fact check' : 'Generate quiz (AI)';
    $('studyAmountLabel').firstChild.textContent = `${kind === 'cards' ? 'Cards' : 'Questions'} per ${text ? 'section' : 'page'} `;
    // A fact check has no amount: it reports what it finds, and adds it to the notes.
    $('studyAmountLabel').hidden = kind === 'check';
    $('studyGo').textContent = kind === 'check' ? 'Check in background' : 'Generate in background';
    // A text document is split into sections; the one being read is the current one.
    $('studyScopePage').textContent = text ? 'Section being read' : 'Current page';
    $('studyScopeRange').textContent = text ? `Sections (${pages})` : 'Pages';
    $('studyScopeAll').textContent = text ? 'Whole document' : 'Whole note';
    $('studyFrom').max = $('studyTo').max = pages;
    $('studyFrom').value = $('studyTo').value = currentPage() + 1;
    $('studyStatus').textContent = jobs.busy('ai') ? 'Another generation is still running; it can be stopped from the bar.' : `Runs in the background: keep reading while your AI tool works. ${text ? 'The sections are sent as text.' : 'Pages are sent as images with tape lifted, plus their text.'}${kind === 'check' ? ` Errors, inconsistencies (also between ${text ? 'sections' : 'pages'}), unclear and missing points go into your notes, each under its ${text ? 'section' : 'page'}'s badge, with a correction.` : ''}`;
    $('studyGo').disabled = jobs.busy('ai');
    $('studyPromptEdit').hidden = kind !== 'quiz';
    $('studyDialog').showModal();
  }
  const selectRange = () => {
    const r = document.querySelector('input[name="studyScope"][value="range"]');
    if (r) r.checked = true;
  };
  $('studyFrom').onfocus = $('studyFrom').oninput = $('studyFrom').onchange = $('studyFrom').onclick =
  $('studyTo').onfocus = $('studyTo').oninput = $('studyTo').onchange = $('studyTo').onclick = selectRange;
  $('studyScopeRange').onclick = selectRange;
  function chosenPages() {
    const { pages } = documentInfo();
    const scope = document.querySelector('input[name="studyScope"]:checked')?.value || 'page';
    if (scope === 'all') return [...Array(pages).keys()];
    const v1 = Math.max(1, Math.min(pages, Number($('studyFrom').value) || 1));
    const v2 = Math.max(1, Math.min(pages, Number($('studyTo').value) || v1));
    const from = Math.min(v1, v2);
    const to = scope === 'page' ? from : Math.max(v1, v2);
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  }
  $('studyGo').onclick = () => {
    if (jobs.busy('ai')) return;
    const provider = $('studyProvider').value, chosen = model.value;
    const providerName = $('studyProvider').selectedOptions[0].textContent;
    try { localStorage.setItem('notecomplete-ai-provider', provider); localStorage.setItem('notecomplete-ai-model:' + provider, chosen); } catch { /* Optional. */ }
    const pages = chosenPages(), { title, unit } = documentInfo(), kind = mode;
    const amount = $('studyAmount').value, language = $('studyLanguage').value;
    // Small model (small-model.js): each page read and worked on alone, then merged.
    const small = model.small, vision = model.vision, contextTokens = model.contextTokens;
    const batches = [];
    for (let i = 0; i < pages.length; i += BATCH) batches.push(pages.slice(i, i + BATCH));
    $('studyDialog').close();
    cancelled = false;
    const job = jobs.start(kind === 'cards' ? 'Flashcards' : kind === 'check' ? 'Fact check' : 'Quiz', { pages: small ? 0 : pages.length, batches: small ? 1 : batches.length, kind: 'ai', cancel: () => { cancelled = true; ai.cancel('study'); } });
    (async () => {
      // A few batches at a time: each request mostly waits on the AI service,
      // and page preparation for the next batch overlaps the ones in flight.
      const answers = [];
      let prepared = 0, next = 0, failure = null;
      let avoid = [], texts = [];
      try {
        avoid = kind === 'quiz' ? (await quizzes.disputed()).slice(0, 40) : [];
      } catch { /* Optional. */ }
      let failed = [];
      // A fact check over several batches compares each with the text of all the others.
      if (!small && kind === 'check' && batches.length > 1) {
        for (const p of pages) {
          if (cancelled) break;
          const parts = await pageText(p).catch(() => ({}));
          texts.push({ page: p, label: `${unit === 'section' ? 'Section' : 'Page'} ${p + 1}`, text: labelledText(parts) });
        }
      }
      const lane = async () => {
        while (!cancelled && !failure && next < batches.length) {
          const b = next++, batch = batches[b];
          try {
            const context = await pagesContext(batch, { pageCanvas, pageText, unit, onProgress: () => job.prepared(++prepared) });
            if (cancelled) return;
            job.asking(b, providerName);
            const batchPrompt = (kind === 'cards'
              ? prompts('cards', { amount, language, title, unit, pages: batch })
              : kind === 'check'
                ? factCheckPrompt({ title, language, unit, pages: batch, reference: referenceText(texts.filter(t => !batch.includes(t.page))) })
                : quizPrompt(instructions(), { amount, language, title, unit, pages: batch }))
              + (avoid.length ? `\nThe student marked these earlier questions as wrong or unhelpful; do not ask them or close variants:\n${avoid.map(q => `- ${q}`).join('\n')}` : '');
            const batchLabel = `${kind === 'cards' ? 'Cards' : kind === 'check' ? 'Fact check' : 'Quiz'} · ${b + 1}/${batches.length}`;
            const { text } = await ai.run({ provider, model: chosen, notePath: notePath(), images: context.images, prompt: `${batchPrompt}\n\n${context.text}`, tag: 'study', label: batchLabel, schema: studySchema(kind) });
            if (cancelled) return;
            const parsed = jsonFrom(text);
            answers[b] = kind === 'cards' ? cleanCards(parsed, batch) : kind === 'check' ? cleanFindings(parsed, batch) : prepareQuestions(parsed, batch);
            job.answered(b);
          } catch (error) {
            // One failed batch stops the rest; what came back is still kept.
            failure ||= error;
            cancelled = true;
            ai.cancel('study');
          }
        }
      };
      const smallRun = async () => {
        const own = instructions() !== DEFAULT_QUIZ_PROMPT ? instructions() : '';
        const out = await smallStudy({
          ai, provider, model: chosen, notePath: notePath(), kind, pages, amount, language, title, unit, vision, contextTokens,
          instructions: [own, avoid.length ? `Do not ask these questions the student marked as wrong, or close variants:\n${avoid.slice(0, 10).map(q => `- ${q}`).join('\n')}` : ''].filter(Boolean).join('\n'),
          pageImage: async p => {
            const drawn = await pageCanvas(p, 1400, { liftTape: true });
            if (!drawn?.canvas) return null;
            const image = await canvasImage(drawn.canvas, `page-${p + 1}`);
            drawn.canvas.width = drawn.canvas.height = 0;
            return image;
          },
          pageText: async p => labelledText(await pageText(p, { recognize: true }).catch(() => ({}))),
          pageWords,
          clean: (k, value, batch) => (k === 'cards' ? cleanCards(value, batch) : k === 'check' ? cleanFindings(value, batch) : prepareQuestions(value, batch)),
          onProgress: ({ phase, fraction }) => job.set(fraction, phase),
          cancelled: () => cancelled,
        });
        failed = out.failures;
        answers.push(out.items);
      };
      try {
        if (small) await smallRun();
        else await Promise.all(Array.from({ length: Math.min(PARALLEL, batches.length) }, lane));
        const results = answers.flatMap(a => a || []);
        if (failure && !results.length) throw failure;
        if (failed.length && !results.length && !cancelled) throw Error(failed[0].error);
        // Small model: pages that failed are skipped, the others kept.
        const word = unit === 'section' ? 'section' : 'page';
        const skipped = failed.length ? ` (${failed.length} ${word}${failed.length === 1 ? '' : 's'} failed: ${failed[0].error})` : '';
        if (kind === 'check') {
          const stoppedEarly = (cancelled ? (failure ? ` (stopped early: ${failure.message})` : ' (stopped early)') : '') + skipped;
          if (!results.length) return job.fail(cancelled ? 'Fact check stopped.' : 'The AI returned nothing usable. Try again or choose other pages.');
          const issues = results.reduce((n, f) => n + f.issues.length, 0);
          if (!appendNotes) throw new Error('This document has no notes to add the fact check to.');
          await appendNotes(findingsMarkdown(results, { provider: providerName, unit }));
          return job.finish(issues ? `Fact check: ${issues} ${issues === 1 ? 'suggestion' : 'suggestions'} on ${results.filter(f => f.issues.length).length} of ${results.length} ${word}s, added to your notes${stoppedEarly}.` : `Fact check: nothing to correct on ${results.length} ${results.length === 1 ? word : `${word}s`}; noted in your notes${stoppedEarly}.`, openNotes ? { label: 'Open notes', run: openNotes } : undefined);
        }
        if (!results.length) return job.fail(cancelled ? 'Generation stopped.' : 'The AI returned nothing usable. Try again or choose other pages.');
        const stopped = (cancelled ? (failure ? ` (stopped early: ${failure.message})` : ' (stopped early)') : '') + skipped;
        const name = `${title} · ${unit === 'section' ? '§' : 'p.'} ${pages[0] + 1}${pages.length > 1 ? `–${pages.at(-1) + 1}` : ''}`;
        if (kind === 'cards') {
          const value = { id: String(Date.now()), title: name, created: Date.now(), cards: results };
          const decks = await savedDecks();
          await library.store.set('settings', key(), [value, ...decks]);
          job.finish(`${results.length} flashcards ready${stopped}.`, { label: 'Open flashcards', run: () => showDeck(value) });
        } else {
          const value = { id: String(Date.now()), title: name, created: Date.now(), pages, questions: results, answers: {}, at: 0 };
          await quizzes.add(value);
          job.finish(`Quiz ready: ${results.length} questions${stopped}.`, { label: 'Start quiz', run: () => quizzes.open(value) });
        }
      } catch (error) {
        job.fail(error === failure || !cancelled ? error.message : 'Generation stopped.');
      }
    })();
  };
  $('studyClose').onclick = () => $('studyDialog').close();
  $('studyPromptEdit').onclick = () => {
    $('quizPromptText').value = instructions();
    $('quizPromptDialog').showModal();
  };
  $('quizPromptSave').onclick = () => {
    try { localStorage.setItem('notecomplete-quiz-prompt', $('quizPromptText').value.trim() || DEFAULT_QUIZ_PROMPT); } catch { /* Optional. */ }
    $('quizPromptDialog').close();
  };
  $('quizPromptReset').onclick = () => { $('quizPromptText').value = DEFAULT_QUIZ_PROMPT; };
  $('quizPromptCancel').onclick = () => $('quizPromptDialog').close();

  // Deck review: every card editable, then save, practise or export.
  function showDeck(value, unsaved = false, customKey = null) {
    activeDeckKey = customKey || null;
    deck = structuredClone(value);
    // Decks saved before list items were split get the same line breaks.
    for (const card of deck.cards) { card.front = listLines(card.front); card.back = listLines(card.back); }
    $('deckTitle').value = deck.title;
    $('deckSaved').textContent = unsaved ? 'Not saved yet' : (activeDeckKey ? 'Saved study deck' : 'Saved with this note');
    renderCards();
    $('deckList').hidden = false; $('deckPractice').hidden = true; zhWritingBox.hidden = true;
    if ($('deckDialog').classList.contains('floating')) { $('deckDialog').close(); $('deckDialog').classList.remove('floating', 'minimized'); for (const p of ['left', 'top', 'width', 'height', 'right', 'bottom', 'margin']) $('deckDialog').style[p] = ''; }
    if (!$('deckDialog').open) $('deckDialog').showModal();
  }
  // Cards read like cards: question over answer. Clicking one edits it in place,
  // with fields that grow to their text instead of scrolling.
  const grow = area => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; };
  function renderCards(editing = -1) {
    $('deckCount').textContent = `${deck.cards.length} cards`;
    zhWriting.hidden = !deck.cards.some(c => cardZh(c));
    const fragment = document.createDocumentFragment();
    deck.cards.forEach((card, i) => {
      const item = document.createElement('li');
      item.className = 'deck-card';
      const body = document.createElement('div');
      body.className = 'deck-card-body';
      if (i === editing) {
        item.classList.add('editing');
        for (const [field, label] of [['front', 'Question'], ['back', 'Answer']]) {
          const area = document.createElement('textarea');
          area.value = card[field]; area.rows = 1; area.placeholder = label;
          area.setAttribute('aria-label', `Card ${i + 1} ${label.toLowerCase()}`);
          area.oninput = () => { card[field] = area.value; grow(area); $('deckSaved').textContent = 'Unsaved changes'; };
          area.onkeydown = e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); renderCards(); } };
          body.append(area);
          chineseField(area, 'deck-card');
          requestAnimationFrame(() => grow(area));
        }
      } else {
        const front = document.createElement('p'), back = document.createElement('p');
        front.className = 'deck-card-front'; back.className = 'deck-card-back';
        front.textContent = card.front || 'Empty question'; back.textContent = card.back || 'Empty answer';
        front.classList.toggle('empty', !card.front); back.classList.toggle('empty', !card.back);
        body.append(front, back);
        body.tabIndex = 0; body.title = 'Click to edit';
        body.setAttribute('role', 'button'); body.setAttribute('aria-label', `Edit card ${i + 1}`);
        body.onclick = () => renderCards(i);
        body.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); renderCards(i); } };
      }
      const tools = document.createElement('div');
      tools.className = 'deck-card-tools';
      const number = document.createElement('span');
      number.className = 'muted'; number.textContent = i + 1;
      tools.append(number);
      if (card.page) {
        const go = document.createElement('button');
        go.type = 'button'; go.className = 'page-badge'; go.textContent = `p. ${card.page}`; go.title = 'Show this page';
        go.onclick = () => jump(card.page - 1);
        tools.append(go);
      }
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'card-delete'; remove.textContent = '✕'; remove.title = 'Delete card'; remove.setAttribute('aria-label', `Delete card ${i + 1}`);
      remove.onclick = () => { deck.cards.splice(i, 1); $('deckSaved').textContent = 'Unsaved changes'; renderCards(); };
      tools.append(remove);
      item.append(body, tools);
      fragment.append(item);
    });
    $('deckCards').replaceChildren(fragment);
    if (editing >= 0) requestAnimationFrame(() => $('deckCards').children[editing]?.querySelector('textarea')?.focus());
  }
  // Chinese decks: writing practice over their characters (chinese/writing.js), in the dialog.
  const zhWriting = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Writing practice', title: 'Write the characters of this deck stroke by stroke', hidden: true });
  const zhWritingBox = Object.assign(document.createElement('div'), { className: 'deck-writing', hidden: true });
  $('deckPracticeStart').before(zhWriting);
  $('deckList').after(zhWritingBox);
  zhWriting.onclick = async () => {
    const { writingPractice } = await import('./chinese/writing.js');
    $('deckList').hidden = true; zhWritingBox.hidden = false;
    writingPractice(zhWritingBox, { cards: deck.cards, onExit: () => { zhWritingBox.hidden = true; $('deckList').hidden = false; } });
  };
  $('deckDialog').addEventListener('close', () => { zhWritingBox.hidden = true; zhWritingBox.replaceChildren(); });
  $('deckAdd').onclick = () => { deck.cards.push({ front: '', back: '' }); renderCards(deck.cards.length - 1); $('deckCards').lastElementChild?.scrollIntoView({ block: 'nearest' }); };
  $('deckSave').onclick = async () => {
    deck.title = $('deckTitle').value.trim() || deck.title;
    deck.cards = deck.cards.filter(c => c.front.trim() && c.back.trim());
    const decks = (await savedDecks()).filter(d => d.id !== deck.id);
    await library.store.set('settings', key(), [deck, ...decks]);
    $('deckSaved').textContent = 'Saved with this note';
    renderCards();
  };
  const fileName = title => (title.trim() || 'NoteComplete').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const shareStudyQr = async ({ title, subtitle, pack, onDownloadFallback, fallbackLabel }) => {
    try {
      const { showQrTransfer } = await import('./qr-transfer.js');
      await showQrTransfer({
        title,
        subtitle,
        payload: { kind: 'study', pack },
        onDownloadFallback,
        fallbackLabel,
        status,
      });
    } catch (error) {
      status(error?.message || 'Could not share via QR.', true);
    }
  };
  // A deck with Chinese words: its Anki layout chosen first (chinese/vocab.js ankiChinese).
  const ankiExport = async (title, cards, format = null) => {
    const name = fileName(title), kept = cards.filter(c => c.front?.trim() && c.back?.trim());
    await download(format ? ankiChinese(name, kept, format) : ankiText(name, kept), `${name}.txt`, 'text/plain');
    status(format === 'fields' ? 'Chinese vocabulary exported: Hanzi, Pinyin and Meaning fields. In Anki: File → Import, then match the fields.' : 'Anki deck exported. In Anki: File → Import, then choose the file.');
  };
  function chooseAnki(anchor, title, cards) {
    if (!cards.some(c => cardZh(c))) return ankiExport(title, cards);
    const r = anchor.getBoundingClientRect();
    openContextMenu(r.left, r.bottom + 4, ANKI_FORMATS.map(([id, label]) => ({ label, icon: 'export', run: () => ankiExport(title, cards, id === 'plain' ? null : id) })), { title: 'Export to Anki', host: anchor.closest('dialog') });
  }
  $('deckExport').onclick = () => chooseAnki($('deckExport'), $('deckTitle').value, deck.cards);
  async function qrDeck(targetDeck, onDownloadFallback = null) {
    const cleanTitle = String(targetDeck?.title || 'Flashcards').trim() || 'Flashcards';
    const cards = (targetDeck?.cards || []).filter(c => c.front?.trim() && c.back?.trim());
    if (!cards.length) return status('Add at least one card before sharing via QR.', true);
    const cleanDeck = { ...targetDeck, title: cleanTitle, cards };
    const noteTitle = documentInfo().title || cleanTitle;
    const pack = buildPack({ title: noteTitle, fingerprint: fingerprint(), study: { decks: [cleanDeck] } });
    await shareStudyQr({
      title: `Share “${cleanTitle}” via QR`,
      subtitle: 'On the other device: File → Import, export and share… → Send or receive study material → Receive → Scan QR stream.',
      pack,
      onDownloadFallback: onDownloadFallback || (() => exportDeck(cleanDeck)),
      fallbackLabel: 'Export Anki .txt instead',
    });
  }
  async function qrQuiz(quiz) {
    quiz ||= quizzes.current || (await quizzes.list())[0];
    if (!quiz) return status('No quiz for this note yet.', true);
    const cleanTitle = String(quiz.title || 'Quiz').trim() || 'Quiz';
    const noteTitle = documentInfo().title || cleanTitle;
    const pack = buildPack({ title: noteTitle, fingerprint: fingerprint(), study: { quizzes: [quiz] } });
    await shareStudyQr({
      title: `Share quiz “${cleanTitle}” via QR`,
      subtitle: 'On the other device: File → Import, export and share… → Send or receive study material → Receive → Scan QR stream.',
      pack,
      onDownloadFallback: () => exportQuiz(quiz),
      fallbackLabel: 'Export Anki .txt instead',
    });
  }
  $('deckQr').onclick = () => qrDeck({ ...deck, title: $('deckTitle').value.trim() || deck.title || 'Flashcards' }, () => $('deckExport').onclick());
  // Quizzes export the same way: the open one from Study, any one from the saved list.
  async function exportQuiz(quiz) {
    quiz ||= quizzes.current || (await quizzes.list())[0];
    if (!quiz) return status('No quiz for this note yet.', true);
    const name = fileName(quiz.title || 'Quiz'), cards = quizCards(quiz);
    await download(ankiText(name, cards), `${name}.txt`, 'text/plain');
    status(`Quiz exported to Anki: ${cards.length} card${cards.length === 1 ? '' : 's'}. In Anki: File → Import, then choose the file.`);
  }
  $('deckClose').onclick = () => $('deckDialog').close();
  $('deckDialog').addEventListener('close', () => { closeFix(); closeAsk(); });
  // Flip-card practice: unknown cards come back once more at the end. It runs in a
  // floating window, like the quiz, so the pages stay visible and usable beside it.
  function floatDeck(on) {
    const dialog = $('deckDialog');
    if (dialog.open) dialog.close();
    dialog.classList.toggle('floating', on);
    dialog.classList.remove('minimized', 'in-tray');
    // Place and size come from the floating window (floating.js) while it floats.
    for (const p of ['left', 'top', 'width', 'height', 'right', 'bottom', 'margin']) dialog.style[p] = '';
    if (on) { dialog.show(); if (document.activeElement === $('deckTitle')) $('deckTitle').blur(); } else dialog.showModal();
  }
  $('deckMinimize').onclick = () => $('deckDialog').classList.toggle('minimized');
  $('deckFloatClose').onclick = () => $('deckDialog').close();
  let cardShuffle = false;
  try { cardShuffle = localStorage.getItem('notecomplete-cards-shuffle') === '1'; } catch { /* Optional. */ }
  const syncCardShuffle = () => {
    const btn = $('deckShuffle');
    if (btn) btn.setAttribute('aria-pressed', String(cardShuffle));
  };
  syncCardShuffle();
  if ($('deckShuffle')) {
    $('deckShuffle').onclick = () => {
      cardShuffle = !cardShuffle;
      try { localStorage.setItem('notecomplete-cards-shuffle', cardShuffle ? '1' : '0'); } catch { /* Optional. */ }
      syncCardShuffle();
      if (!$('deckPractice').hidden && practice?.queue?.length > 1) {
        if (cardShuffle) practice.queue.sort(() => Math.random() - 0.5);
        else practice.queue.sort((a, b) => (deck?.cards.indexOf(a) ?? 0) - (deck?.cards.indexOf(b) ?? 0));
        showCard();
      }
      status(cardShuffle ? 'Random card order on.' : 'Cards in deck order.');
    };
  }
  $('deckPracticeStart').onclick = () => {
    const clean = deck.cards.filter(c => c.front.trim() && c.back.trim());
    const queue = cardShuffle ? [...clean].sort(() => Math.random() - 0.5) : [...clean];
    if (!queue.length) return;
    practice = { queue, known: 0, seen: 0, total: queue.length, again: new Set() };
    $('deckList').hidden = true; $('deckPractice').hidden = false;
    floatDeck(true);
    showCard();
  };
  const revealed = () => !$('practiceBack').hidden && !!practice?.queue[0];
  function showCard() {
    const card = practice.queue[0];
    closeFix(); closeAsk();
    $('practiceEdit').hidden = $('practiceCheck').hidden = $('practiceDiscard').hidden = $('practiceAsk').hidden = true;
    $('practiceDiscard').dataset.armed = ''; $('practiceDiscard').textContent = 'Discard';
    $('practiceExplained').hidden = true;
    if (!card) {
      $('practiceFront').textContent = `Done: ${practice.known} of ${practice.total} known first time.`;
      $('practiceBack').textContent = ''; $('practiceBack').hidden = true; $('practiceReveal').hidden = true; $('practiceKnow').hidden = $('practiceAgain').hidden = true;
      $('practiceProgress').textContent = '';
      $('practicePage').hidden = true;
      return;
    }
    cardText($('practiceFront'), card.front);
    cardText($('practiceBack'), card.back);
    $('practiceBack').hidden = true;
    $('practiceReveal').hidden = false; $('practiceKnow').hidden = $('practiceAgain').hidden = true;
    $('practiceProgress').textContent = `${practice.seen + 1} · ${practice.known} known`;
    $('practicePage').hidden = !card.page;
    $('practicePage').textContent = card.page ? `p. ${card.page}` : '';
    $('practicePage').onclick = () => jump(card.page - 1);
  }
  $('practiceReveal').onclick = () => {
    $('practiceBack').hidden = false; $('practiceReveal').hidden = true; $('practiceKnow').hidden = $('practiceAgain').hidden = false;
    $('practiceEdit').hidden = $('practiceCheck').hidden = $('practiceDiscard').hidden = $('practiceAsk').hidden = false;
    showExplained();
  };
  // 2 / I knew it: the card is done. 1 / Not yet: it comes back once more at the end.
  $('practiceKnow').onclick = () => { const card = practice.queue.shift(); if (!practice.again.has(card)) practice.known++; practice.seen++; showCard(); };
  $('practiceAgain').onclick = () => { const card = practice.queue.shift(); if (!practice.again.has(card)) { practice.again.add(card); practice.queue.push(card); } practice.seen++; showCard(); };
  // Correcting a card while practising, as quizzes do: edit it, have the AI
  // double check it against its page, or discard it. Changes are saved at once.
  async function saveDeck() {
    deck.title = $('deckTitle').value.trim() || deck.title;
    const targetKey = deckKey();
    const decks = await savedDecks(targetKey), value = { ...deck, cards: deck.cards.filter(c => c.front.trim() && c.back.trim()) };
    const at = decks.findIndex(d => d.id === deck.id);
    if (at >= 0) decks[at] = value; else decks.unshift(value);
    await library.store.set('settings', targetKey, decks);
    $('deckSaved').textContent = activeDeckKey ? 'Saved study deck' : 'Saved with this note';
  }
  // The AI tool and model for card requests, chosen in the Ask AI box and remembered.
  const cardModel = ai ? modelPicker($('practiceAskModel'), $('practiceAskModelOther'), ai) : null;
  let providersLoaded = null;
  function loadProviders() {
    return providersLoaded ||= (async () => {
      const select = $('practiceAskProvider'), providers = await ai.providers();
      for (const p of providers) select.add(new Option(p.available ? p.label : `${p.label} (not installed)`, p.id));
      let saved = '';
      try { saved = localStorage.getItem('notecomplete-ai-provider') || ''; } catch { /* Optional. */ }
      select.value = providers.some(p => p.id === saved && p.available) ? saved : providers.find(p => p.available)?.id || providers[0]?.id || 'claude';
      select.onchange = () => { try { localStorage.setItem('notecomplete-ai-provider', select.value); } catch { /* Optional. */ } cardModel.load(select.value); };
      await cardModel.load(select.value);
    })().catch(error => { providersLoaded = null; throw error; });
  }
  async function aiChoice() {
    await loadProviders().catch((e) => console.warn('AI providers:', e));
    const provider = $('practiceAskProvider').value || 'claude';
    return { provider, model: cardModel?.value || '', label: $('practiceAskProvider').selectedOptions[0]?.textContent || 'your AI tool' };
  }
  // What goes with a card request: its page (image and text), the page's source PDF,
  // and the whole note through the note's MCP tools (slower: the tool may read other pages).
  const pressed = id => $(id).getAttribute('aria-pressed') === 'true';
  const material = () => ({ page: pressed('practiceAskPage'), pdf: pressed('practiceAskPdf'), notes: pressed('practiceAskNotes'), note: pressed('practiceAskNote') });
  for (const id of ['practiceAskPage', 'practiceAskPdf', 'practiceAskNotes', 'practiceAskNote']) {
    $(id).onclick = () => {
      $(id).setAttribute('aria-pressed', String($(id).getAttribute('aria-pressed') !== 'true'));
      try { localStorage.setItem('notecomplete-card-material', JSON.stringify(material())); } catch { /* Optional. */ }
    };
  }
  try {
    const saved = JSON.parse(localStorage.getItem('notecomplete-card-material') || 'null');
    if (saved) for (const [id, on] of [['practiceAskPage', saved.page], ['practiceAskPdf', saved.pdf], ['practiceAskNotes', saved.notes], ['practiceAskNote', saved.note]]) $(id).setAttribute('aria-pressed', String(!!on));
  } catch { /* Optional. */ }
  const contexts = new Map();
  async function cardContext(card, want) {
    const out = { images: [], text: '', notes: [] };
    // The user's Markdown notes go as text, whatever the page.
    const own = want.notes ? notesBlock(await notesText().catch(() => '')) : '';
    if (!card.page) { out.text = own; return out; }
    const page = card.page - 1, { unit } = documentInfo();
    if (want.page) {
      const k = `${fingerprint()}:${unit}:${page}`;
      if (!contexts.has(k)) contexts.set(k, pagesContext([page], { pageCanvas, pageText, unit, width: 1400 }).catch(error => { contexts.delete(k); throw error; }));
      const context = await contexts.get(k);
      out.images.push(...context.images); out.text = context.text;
    }
    if (want.pdf && pagePdf && unit !== 'section') {
      const k = `pdf:${page}`;
      if (!contexts.has(k)) contexts.set(k, pagePdf(page).catch(() => null));
      const pdf = await contexts.get(k);
      if (pdf) { out.images.push(pdf); out.notes.push(`The attached PDF is the source document of page ${card.page}${pdf.page ? ` (its page ${pdf.page})` : ''}.`); }
      else out.notes.push('');
    }
    out.text = [out.text, own].filter(Boolean).join('\n\n');
    return out;
  }
  let fixing = null;
  function closeFix() {
    if (fixing?.asking) ai?.cancel('card-check');
    fixing = null;
    $('practiceFixBox').hidden = true;
  }
  function openFix() {
    const card = practice?.queue[0];
    if (!card) return null;
    closeFix(); closeAsk();
    fixing = { card };
    $('practiceFixReason').textContent = '';
    $('practiceFixFront').value = card.front; $('practiceFixBack').value = card.back;
    $('practiceFixBox').hidden = false;
    for (const area of [$('practiceFixFront'), $('practiceFixBack')]) grow(area);
    return fixing;
  }
  for (const area of [$('practiceFixFront'), $('practiceFixBack')]) area.oninput = () => grow(area);
  $('practiceEdit').onclick = () => { if (openFix()) $('practiceFixBack').focus(); };
  $('practiceCheck').onclick = async () => {
    if (!ai) return unavailable();
    const fix = openFix();
    if (!fix) return;
    const { card } = fix;
    fix.asking = true;
    $('practiceFixReason').textContent = 'Asking your AI tool to check this card against its page…';
    try {
      const { provider, model } = await aiChoice(), want = material();
      const context = await cardContext(card, { ...want, page: true });
      if (fixing !== fix) return;
      const { text } = await runAI(ai, { provider, model, notePath: want.note ? notePath() : '', images: context.images, tag: 'card-check', prompt: [cardCheckPrompt(card, card.page ? (documentInfo().unit === 'section' ? 'section' : true) : false), ...context.notes.filter(Boolean), context.text].filter(Boolean).join('\n\n') }, null, { small: cardModel?.small, vision: cardModel?.vision });
      fix.asking = false;
      if (fixing !== fix) return;
      const verdict = cardVerdict(jsonFrom(text), card);
      $('practiceFixReason').textContent = `${verdict.correct ? 'The card looks right.' : 'Suggested correction below; edit it if you like.'}${verdict.reason ? ` ${verdict.reason}` : ''}`;
      $('practiceFixFront').value = verdict.front; $('practiceFixBack').value = verdict.back;
      for (const area of [$('practiceFixFront'), $('practiceFixBack')]) grow(area);
    } catch (error) {
      fix.asking = false;
      if (fixing === fix) $('practiceFixReason').textContent = `${error.message} You can still correct the card yourself here.`;
    }
  };
  $('practiceFixSave').onclick = async () => {
    const card = fixing?.card, front = $('practiceFixFront').value.trim(), back = $('practiceFixBack').value.trim();
    if (!card || !front || !back) return;
    card.front = front; card.back = back;
    closeFix();
    cardText($('practiceFront'), card.front); cardText($('practiceBack'), card.back);
    await saveDeck();
    status('Card corrected and saved with this note.');
  };
  $('practiceFixCancel').onclick = closeFix;

  // The card's last explanation is kept with the deck: shown folded under the
  // answer (the arrow opens it), editable, and reused instead of asking again.
  // Card text: Markdown and formulas like the chat; a single line break stays a line break.
  const cardText = (element, text) => renderInto(element, cardMarkdown(text));
  let shownExplanation = null;
  const renderInto = (element, text) => markdown ? renderMarkdown(element, text, markdown).catch(() => element.replaceChildren(renderAnswer(text))) : Promise.resolve(element.replaceChildren(renderAnswer(text)));
  // The saved explanation opens from its own button beside Ask AI, not by asking again.
  const syncExplainedToggle = () => {
    $('practiceExplainedToggle').hidden = $('practiceExplained').hidden;
    $('practiceExplainedToggle').setAttribute('aria-expanded', String(!$('practiceExplained').hidden && $('practiceExplained').open));
  };
  $('practiceExplainedToggle').onclick = () => {
    $('practiceExplained').open = !$('practiceExplained').open;
    syncExplainedToggle();
    if ($('practiceExplained').open) { growWindow(); $('practiceExplained').scrollIntoView({ block: 'nearest' }); }
  };
  $('practiceExplained').addEventListener('toggle', syncExplainedToggle);
  function showExplained() {
    const card = practice?.queue[0], saved = card?.explanation;
    if (saved !== shownExplanation) { $('practiceExplained').open = false; shownExplanation = saved; }
    $('practiceExplained').hidden = !saved?.text || !revealed() || !$('practiceAskBox').hidden;
    syncExplainedToggle();
    if ($('practiceExplained').hidden) return;
    $('practiceExplainedEdit').hidden = true; $('practiceExplainedText').hidden = false; $('practiceExplainedTools').hidden = false;
    $('practiceExplainedMeta').textContent = saved.edited ? 'edited by you' : saved.provider ? `from ${saved.provider}` : '';
    renderInto($('practiceExplainedText'), saved.text);
  }
  $('practiceExplainedChange').onclick = () => {
    const card = practice?.queue[0];
    if (!card?.explanation) return;
    $('practiceExplained').open = true;
    $('practiceExplainedText').hidden = true; $('practiceExplainedTools').hidden = true;
    $('practiceExplainedEdit').hidden = false;
    $('practiceExplainedArea').value = card.explanation.text;
    grow($('practiceExplainedArea'));
    $('practiceExplainedArea').focus();
  };
  $('practiceExplainedArea').oninput = () => grow($('practiceExplainedArea'));
  $('practiceExplainedSave').onclick = async () => {
    const card = practice?.queue[0], text = $('practiceExplainedArea').value.trim();
    if (!card) return;
    card.explanation = text ? { ...card.explanation, text, edited: true, at: Date.now() } : undefined;
    await saveDeck();
    showExplained();
    status(text ? 'Explanation saved with the card.' : 'Explanation removed from the card.');
  };
  $('practiceExplainedCancel').onclick = showExplained;
  $('practiceExplainedAsk').onclick = () => ask();

  // Ask AI (C): the explanation streams in under the card, with the tool, model and
  // material chosen in the box; follow-ups keep the thread. The last answer is saved.
  let asking = null;
  function closeAsk() {
    if (asking?.busy) ai?.cancel('card-ask');
    clearInterval(asking?.clock);
    asking = null;
    if (pastedCards.length) { pastedCards.length = 0; drawCardTray(); }
    $('practiceAskBox').hidden = true;
    $('practiceAskStop').hidden = true;
    showExplained();
  }
  function openAsk(card) {
    closeFix(); closeAsk();
    asking = { card, history: [], id: newId() };
    $('practiceAskThread').replaceChildren();
    $('practiceAskBox').hidden = false;
    growWindow();
    $('practiceExplained').hidden = true;
    loadProviders().then(growWindow, error => status(error.message, true));
    // A saved explanation opens as the thread's first answer: no new request.
    if (card.explanation?.text) {
      const reply = Object.assign(document.createElement('div'), { className: 'practice-ask-answer chat-body' });
      $('practiceAskThread').append(reply);
      renderInto(reply, card.explanation.text).then(growWindow);
      asking.history.push({ role: 'user', content: 'Explain this card.' }, { role: 'assistant', content: card.explanation.text });
      return true;
    }
    return false;
  }
  // Ask AI opens the box and waits for the student's question; Enter with nothing typed
  // asks for an explanation.
  const askHint = () => { $('practiceAskInput').placeholder = asking?.history.length ? (continueInChat ? 'Ask a follow-up (it continues in Ask AI; the answer is kept here too)' : 'Ask something else about this card') : "What isn't clear about this card? Enter alone explains it"; };
  async function ask(question = '', { again = false, send = false } = {}) {
    if (!ai) return unavailable();
    const card = practice?.queue[0];
    if (!card) return;
    if (asking?.card !== card || again) {
      openAsk(card);
      if (again) { asking.history = []; $('practiceAskThread').replaceChildren(); }
    }
    askHint();
    if (!question && !again && !send) { $('practiceAskInput').focus(); return; }
    const thread = asking;
    if (thread.busy) return;
    thread.busy = true;
    $('practiceAskInput').value = '';
    $('practiceAskStop').hidden = false;
    const sentPasted = pastedCards.splice(0); drawCardTray();
    const sentImages = normalizeMessageImages(sentPasted);
    if (question || sentImages.length) {
      const qEl = Object.assign(document.createElement('div'), { className: 'practice-ask-question' });
      const gallery = renderMessageImages(sentImages);
      if (gallery) qEl.append(gallery);
      if (question) qEl.append(Object.assign(document.createElement('div'), { className: 'chat-user-text', textContent: question }));
      $('practiceAskThread').append(qEl);
    }
    const reply = Object.assign(document.createElement('div'), { className: 'practice-ask-answer chat-body' });
    $('practiceAskThread').append(reply);
    const started = Date.now();
    let streamed = '';
    try {
      const { provider, model, label } = await aiChoice(), want = material();
      const waiting = () => { if (!streamed) reply.textContent = `Asking ${label}… ${Math.round((Date.now() - started) / 1000)} s`; };
      waiting();
      thread.clock = setInterval(waiting, 1000);
      const context = await cardContext(card, want);
      if (asking !== thread) return;
      const prompt = [cardAskPrompt(card, want.page && card.page ? (documentInfo().unit === 'section' ? 'section' : true) : false, thread.history, question), ...context.notes.map(n => n || 'This page has no source PDF.'), context.text].filter(Boolean).join('\n\n');
      // Re-rendered at most every 120 ms while it streams, like the chat.
      let timer = 0, rendering = Promise.resolve();
      const show = () => { timer = 0; rendering = rendering.then(() => asking === thread && renderInto(reply, streamed)).then(growWindow); };
      const mine = await Promise.all(sentPasted.map(async (a, i) => ({ bytes: new Uint8Array(await (await fetch(a.url)).arrayBuffer()), type: a.url.startsWith('data:image/png') ? 'image/png' : 'image/jpeg', label: `pasted-${i + 1}` })));
      const { text } = await runAI(ai, { provider, model, notePath: want.note ? notePath() : '', images: [...context.images, ...mine], tag: 'card-ask', prompt }, delta => { streamed += delta; timer ||= setTimeout(show, 120); }, { small: cardModel?.small, vision: cardModel?.vision });
      clearTimeout(timer);
      await rendering;
      if (asking !== thread) return;
      const answer = text.trim();
      const userContent = question || (sentImages.length ? 'Explain this image.' : 'Explain this card.');
      thread.history.push(
        sentImages.length ? { role: 'user', content: userContent, images: sentImages } : { role: 'user', content: userContent },
        { role: 'assistant', content: answer },
      );
      await renderInto(reply, answer);
      growWindow();
      if (keep) {
        const upto = thread.history.slice(), row = document.createElement('div');
        row.className = 'chat-actions';
        row.append(scratchButton(keep, () => ({ id: thread.id, title: `From a flashcard: ${card.front}`, messages: upto })));
        reply.append(row);
      }
      // Follow-ups are added under what is kept; the first answer keeps its question.
      const entry = question ? `**${question}**\n\n${answer}` : answer;
      card.explanation = { text: card.explanation?.text && !again ? `${card.explanation.text}\n\n${entry}` : entry, provider: label, at: Date.now() };
      await saveDeck();
    } catch (error) {
      if (asking === thread) { reply.textContent = error.message; reply.classList.add('chat-error'); }
    } finally {
      thread.busy = false;
      clearInterval(thread.clock);
      if (asking === thread) { $('practiceAskStop').hidden = true; askHint(); $('practiceAskInput').focus(); }
    }
  }
  $('practiceAsk').onclick = () => ask();
  // A follow-up moves the conversation to Ask AI with its thread, the card and its page.
  $('practiceAskForm').onsubmit = async event => {
    event.preventDefault();
    const rawQ = $('practiceAskInput').value.trim(), q = rawQ || (pastedCards.length ? 'Explain this image.' : ''), card = practice?.queue[0];
    if (!card) return;
    // The first question is answered here; follow-ups move to Ask AI.
    if (!(asking?.card === card && asking.history.length)) return ask(rawQ, { send: true });
    if (!q) return;
    if (!continueInChat) return ask(q);
    const history = asking.history, extraImages = pastedCards.splice(0), useNote = material().note; drawCardTray();
    $('practiceAskInput').value = '';
    closeAsk();
    let image = null;
    if (card.page) {
      const { canvas } = await pageCanvas(card.page - 1, 1400, { liftTape: true }).catch(() => ({}));
      if (canvas) { image = canvas.toDataURL('image/jpeg', 0.85); canvas.width = canvas.height = 0; }
    }
    // Every answer in that Ask AI conversation is still kept with the card.
    const onAnswer = async (question, answer) => {
      if (!answer) return;
      card.explanation = { ...card.explanation, text: card.explanation?.text ? `${card.explanation.text}\n\n**${question}**\n\n${answer}` : `**${question}**\n\n${answer}`, provider: card.explanation?.provider || 'Ask AI', at: Date.now() };
      await saveDeck();
      if (practice?.queue[0] === card) showExplained();
    };
    await continueInChat({ title: `From a flashcard: ${card.front}`, about: `The conversation is about this flashcard from the student's notes${card.page ? ` (page ${card.page})` : ''}:\nQuestion: ${card.front}\nAnswer: ${card.back}`, messages: history, image, label: `page ${card.page || ''} of the notes`.trim(), question: q, onAnswer, extraImages, useNote });
  };
  const pastedCards = [];
  const drawCardTray = () => {
    let tray = $('practiceAskTray');
    if (!tray) { tray = Object.assign(document.createElement('div'), { id: 'practiceAskTray', className: 'chat-attachments' }); $('practiceAskForm').before(tray); }
    tray.hidden = !pastedCards.length;
    tray.replaceChildren(...pastedCards.map((a, i) => { const f = document.createElement('figure'), im = Object.assign(document.createElement('img'), { src: a.url, alt: a.label, title: a.label ? `${a.label} — click to enlarge` : 'Click to enlarge' }), x = Object.assign(document.createElement('button'), { type: 'button', textContent: '×', title: 'Remove' }); im.onclick = () => openImagePreview(a.url, a.label); x.onclick = () => { pastedCards.splice(i, 1); drawCardTray(); growWindow(); }; f.append(im, x); return f; }));
  };
  $('practiceAskForm').addEventListener('paste', async event => {
    if (!hasClipboardImage(event.clipboardData)) return;
    event.preventDefault();
    pastedCards.push(...await clipboardImages(event.clipboardData).catch(() => [])); drawCardTray(); growWindow();
  });
  $('practiceAskAgain').onclick = () => ask('', { again: true });
  $('practiceAskStop').onclick = () => ai?.cancel('card-ask');
  $('practiceAskClose').onclick = closeAsk;
  // Discard needs a second press: the card leaves the deck for good.
  $('practiceDiscard').onclick = async () => {
    const card = practice?.queue[0];
    if (!card) return;
    if (!$('practiceDiscard').dataset.armed) { $('practiceDiscard').dataset.armed = '1'; $('practiceDiscard').textContent = 'Press again to discard'; return; }
    practice.queue.shift();
    practice.total--;
    deck.cards = deck.cards.filter(c => c !== card);
    $('deckCount').textContent = `${deck.cards.length} cards`;
    await saveDeck();
    status('Card discarded from the deck.');
    showCard();
  };
  // Practice keys, asked first by the app's key handler (the window floats, so the
  // pages keep their own keys otherwise): Space/Enter show the answer, 1 not yet,
  // 2 I knew it, E edit, V double check, X (twice) discard, C ask AI, M minimize.
  // Esc closes an open box.
  function onKey(e) {
    if (!$('deckDialog').open || $('deckPractice').hidden) return false;
    if (e.key === 'Escape' && (fixing || asking)) { closeFix(); closeAsk(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select,[contenteditable=true]')) return false;
    if (e.key.toLowerCase() === 'm' && $('deckDialog').classList.contains('floating')) { $('deckDialog').classList.toggle('minimized'); return true; }
    if ($('deckDialog').classList.contains('minimized')) return false;
    const button = { ' ': 'practiceReveal', Enter: 'practiceReveal', 1: 'practiceAgain', 2: 'practiceKnow', e: 'practiceEdit', v: 'practiceCheck', x: 'practiceDiscard', c: 'practiceAsk' }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!button || $(button).hidden) return false;
    $(button).click();
    return true;
  }
  $('practiceBackToList').onclick = () => { closeFix(); closeAsk(); $('deckPractice').hidden = true; $('deckList').hidden = false; floatDeck(false); renderCards(); };

  // Saved resources: open the unified wide dialog when wired, with fallback to #deckPickerDialog.
  async function openSaved() {
    if (openSavedResources) return openSavedResources();
    const decks = await savedDecks(), saved = await quizzes.list();
    const row = ({ title, detail, kind, run, remove, restore, exportTo = null, shareQr = null }) => {
      const item = document.createElement('li');
      const show = () => {
        const open = document.createElement('button'), name = document.createElement('strong'), meta = document.createElement('span');
        open.type = 'button'; open.className = 'saved-open';
        name.textContent = title; name.title = title; meta.textContent = detail;
        open.append(name, meta);
        open.onclick = () => { $('deckPickerDialog').close(); run(); };
        const del = document.createElement('button');
        del.type = 'button'; del.className = 'saved-delete'; del.textContent = '✕';
        del.title = `Delete this ${kind}…`; del.setAttribute('aria-label', `Delete ${kind} ${title}`);
        del.onclick = confirm;
        const extra = [];
        if (shareQr) {
          const qrBtn = document.createElement('button');
          qrBtn.type = 'button'; qrBtn.className = 'saved-export saved-icon';
          qrBtn.title = `Share this ${kind} via progressive QR code`; qrBtn.setAttribute('aria-label', `Share ${kind} ${title} via QR`);
          qrBtn.append(icon('qr'));
          qrBtn.onclick = shareQr;
          extra.push(qrBtn);
        }
        if (exportTo) {
          const anki = document.createElement('button');
          anki.type = 'button'; anki.className = 'saved-export'; anki.textContent = 'Anki';
          anki.title = `Export this ${kind} to Anki`; anki.setAttribute('aria-label', `Export ${kind} ${title} to Anki`);
          anki.onclick = () => exportTo(anki);
          extra.push(anki);
        }
        item.replaceChildren(open, ...extra, del);
      };
      const bar = (text, ...buttons) => {
        const box = document.createElement('div');
        box.className = 'saved-confirm';
        const label = document.createElement('span');
        label.textContent = text; label.style.flex = '1';
        box.append(label, ...buttons);
        item.replaceChildren(box);
        buttons.at(-1).focus();
      };
      const button = (text, onclick, className = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = className; b.onclick = onclick; return b; };
      function confirm() {
        bar(`Delete “${title}”?`, button('Delete', async () => { await remove(); bar(`Deleted “${title}”.`, button('Undo', async () => { await restore(); show(); })); }, 'danger'), button('Keep', show));
      }
      show();
      return item;
    };
    $('deckPicker').replaceChildren(...decks.map((d, i) => row({
      kind: 'deck',
      shareQr: () => qrDeck(d),
      exportTo: (anchor) => exportDeck(d, anchor), title: d.title, detail: `${d.cards.length} cards${d.created ? ` · ${new Date(d.created).toLocaleDateString()}` : ''}`,
      run: () => showDeck(d),
      remove: async () => library.store.set('settings', key(), (await savedDecks()).filter(x => x.id !== d.id)),
      restore: async () => { const now = (await savedDecks()).filter(x => x.id !== d.id); now.splice(Math.min(i, now.length), 0, d); await library.store.set('settings', key(), now); },
    })));
    $('quizPicker').replaceChildren(...saved.map(q => {
      const answered = Object.keys(q.answers || {}).length;
      const points = Object.entries(q.answers || {}).reduce((n, [i, a]) => n + (isRight(q.questions[i], a) ? (a.hinted ? 1 : 2) : 0), 0);
      return row({
        kind: 'quiz',
        title: q.title,
        detail: `${answered}/${q.questions.length} answered · ${points} points`,
        run: () => quizzes.open(q),
        shareQr: () => qrQuiz(q),
        exportTo: () => exportQuiz(q),
        remove: () => quizzes.remove(q.id),
        restore: () => quizzes.restore(q),
      });
    }));
    if (!$('deckPickerDialog').open) $('deckPickerDialog').showModal();
  }
  // Import a deck exported as JSON (one deck, a list of decks, or {cards}) into this note.
  $('deckImport').onclick = () => $('deckFile').click();
  $('deckFile').onchange = async () => {
    const file = $('deckFile').files[0];
    $('deckFile').value = '';
    if (!file) return;
    try {
      const value = JSON.parse(await file.text());
      const list = (Array.isArray(value) ? value : [value]).map((d, i) => ({
        id: `${Date.now()}-${i}`, title: String(d.title || file.name.replace(/\.json$/i, '')), created: Number(d.created) || Date.now(),
        cards: cleanCards({ cards: d.cards }),
      })).filter(d => d.cards.length);
      if (!list.length) throw Error('No cards found in that file.');
      await library.store.set('settings', key(), [...list, ...await savedDecks()]);
      status(`Imported ${list.length === 1 ? `“${list[0].title}”` : `${list.length} decks`}: ${list.reduce((n, d) => n + d.cards.length, 0)} cards.`);
      openSaved();
    } catch (error) { status(`Could not import: ${error.message}`, true); }
  };
  $('deckPickerClose').onclick = () => $('deckPickerDialog').close();
  // File → Study as Anki: every deck and quiz of this note in one Anki file.
  async function exportAll() {
    const title = documentInfo().title || 'NoteComplete', groups = studyGroups(title, await savedDecks(), await quizzes.list());
    if (!groups.length) return status('This note has no flashcards or quizzes yet.', true);
    await download(ankiDecks(groups), `${fileName(title)} · study.txt`, 'text/plain');
    status(`Exported ${groups.length} deck${groups.length === 1 ? '' : 's'} to Anki (${groups.reduce((n, g) => n + g.cards.length, 0)} cards). In Anki: File → Import.`);
  }
  async function qrAll() {
    const title = documentInfo().title || 'NoteComplete', decks = await savedDecks(), savedQuizzes = await quizzes.list();
    if (!decks.length && !savedQuizzes.length) return status('This note has no flashcards or quizzes yet.', true);
    const pack = buildPack({ title, fingerprint: fingerprint(), study: { decks, quizzes: savedQuizzes } });
    await shareStudyQr({
      title: `Share “${title}” study sets via QR`,
      subtitle: 'Receiver scans via Share study material → Receive → Scan QR stream.',
      pack,
      onDownloadFallback: () => exportAll(),
      fallbackLabel: 'Export Anki .txt instead',
    });
  }
  // From Study → All quizzes and decks: a deck of the open note or a standalone imported one.
  async function openDeck(id, fp = '') {
    const customKey = fp ? `decks:${fp}` : null;
    const d = (await savedDecks(customKey || key())).find(x => x.id === id);
    if (!d) return status('That deck is no longer saved on this device.', true);
    showDeck(d, false, customKey);
  }
  async function exportDeck(d, anchor = null) {
    if (anchor instanceof Element) return chooseAnki(anchor, d.title || 'Flashcards', d.cards || []);
    return ankiExport(d.title || 'Flashcards', d.cards || []);
  }
  // Cards from elsewhere (Chinese vocabulary, the character panel): into a deck of this note,
  // or a new one. Cards whose front the deck has already are left out. Returns the deck.
  async function addCards(cards, { deckId = null, title = 'Flashcards' } = {}) {
    const decks = await savedDecks(key());
    let d = deckId && decks.find(x => x.id === deckId);
    if (d) {
      const have = new Set(d.cards.map(c => String(c.front).trim()));
      d.cards.push(...cards.filter(c => !have.has(String(c.front).trim())));
    } else decks.unshift(d = { id: String(Date.now()), title, created: Date.now(), cards: [...cards] });
    await library.store.set('settings', key(), decks);
    if (deck?.id === d.id && $('deckDialog').open) { deck = structuredClone(d); renderCards(); }
    return d;
  }
  const deckList = async () => (await savedDecks(key())).map(d => ({ id: d.id, title: d.title || 'Flashcards', count: d.cards?.length || 0 }));
  return { addCards, decks: deckList, showDeck: (d) => showDeck(d), cards: () => open('cards'), quiz: () => open('quiz'), check: () => open('check'), saved: openSaved, exportQuiz, exportAll, qrAll, qrDeck, qrQuiz, openDeck, exportDeck, fillProviders, key: onKey };
}
