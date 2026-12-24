// Validate the portable, unanswered quiz, retaining only fields used by the
// player. An imported file cannot choose an existing notebook or supply results.
export function readInteractiveQuiz(pack) {
  const text = (value, limit, field) => {
    if (typeof value !== 'string' || !value.trim() || value.length > limit) throw Error(`Invalid ${field}. Expected 1–${limit} characters.`);
    return value.trim();
  };
  if (pack?.format !== 'notecomplete-study' || pack.version !== 1 || pack.interactive !== true ||
      !Array.isArray(pack.quizzes) || pack.quizzes.length !== 1 || pack.decks?.length || pack.notes || pack.fingerprint)
    throw Error('An interactive study file must contain one standalone quiz.');
  const raw = pack.quizzes[0];
  const title = text(raw?.title, 200, 'quiz title');
  const id = text(raw?.id, 200, 'quiz ID');
  if (!Array.isArray(raw.questions) || !raw.questions.length || raw.questions.length > 500)
    throw Error('An interactive quiz needs 1–500 questions.');
  const questions = raw.questions.map((q, i) => {
    const field = 'question ' + (i + 1);
    const question = text(q?.question, 8192, field);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 9)
      throw Error(`Expected 2–9 choices for ${field}.`);
    const options = q.options.map(s => text(s, 2048, field + ' choice'));
    if (new Set(options).size !== options.length) throw Error(`Duplicate choices in ${field}.`);
    const answers = q.answers ?? [q.answer];
    if (!Array.isArray(answers) || !answers.length || answers.length > options.length ||
        answers[0] !== q.answer || new Set(answers).size !== answers.length ||
        answers.some(n => !Number.isInteger(n) || n < 0 || n >= options.length))
      throw Error(`Invalid answer key for ${field}.`);
    const result = { question, options, answer: q.answer };
    if (answers.length > 1) Object.assign(result, { multi: true, answers });
    if (q.explanation != null) {
      result.explanation = { text: text(q.explanation.text, 8192, field + ' explanation'), withAnswer: true, inline: true };
    }
    if (q.source != null) {
      const { page, quote } = q.source;
      if (!Number.isInteger(page) || page < 1 || page > 1000000) throw Error(`Invalid source page for ${field}.`);
      result.source = { page, ...(quote != null ? { quote: text(quote, 400, field + ' source') } : {}) };
    }
    return result;
  });
  const created = Number.isSafeInteger(raw.created) ? raw.created : Date.now();
  return { id, title, created, questions, answers: {}, at: 0, interactive: true };
}

export async function playInteractiveQuiz(store, value) {
  const quiz = readInteractiveQuiz(value);
  const fingerprint = 'general:quiz-' + quiz.id;
  const key = 'quizzes:' + fingerprint;
  const list = await store.get('settings', key) || [];
  const existing = list.find(item => item.id === quiz.id);
  if (existing) {
    // Reordering and local corrections do not change the original question identity.
    if (!existing.interactive || existing.title !== quiz.title || existing.questions.length !== quiz.questions.length ||
        !existing.questions.every((q, i) => {
          const fresh = quiz.questions[q._order ?? i];
          return fresh && q.question === fresh.question && q.answer === fresh.answer &&
            q.options.length === fresh.options.length && q.options.every((s, j) => fresh.options[j] === s) &&
            String(q.answers) === String(fresh.answers) && q.explanation?.text === fresh.explanation?.text &&
            q.source?.page === fresh.source?.page && q.source?.quote === fresh.source?.quote;
        })) throw Error('This quiz ID already belongs to different questions. Give the new quiz its own ID.');
    return { quiz: existing, key };
  }
  await store.set('settings', 'doc:' + fingerprint, { title: quiz.title, entryKey: '', general: true, at: Date.now() });
  await store.set('settings', key, [quiz, ...list]);
  return { quiz, key };
}
