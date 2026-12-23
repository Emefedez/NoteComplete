import { score } from './quiz.js';

const percent = (points, max) => max ? Math.round((points / max) * 100) : null;
const valid = n => Number.isInteger(n) && n >= 0 && n <= 100;

export function masterySummary(quizzes, ratings = {}) {
  const { earned, possible } = ratings;
  const paper = Number.isFinite(earned) && Number.isFinite(possible) && possible > 0 && earned >= 0 && earned <= possible;
  let points = paper ? earned : 0, max = paper ? possible : 0, answered = 0;
  const cells = [];
  for (const quiz of quizzes) {
    if (!Array.isArray(quiz?.questions) || !quiz.id) continue;
    let result;
    try { result = score(quiz); } catch { continue; } // Skip unreadable legacy records.
    const possiblePoints = result.answered * 2; // Unanswered items are not evidence.
    points += result.points;
    max += possiblePoints;
    answered += result.answered;
    const manual = ratings.quizzes?.[quiz.id];
    cells.push({ id: quiz.id, title: quiz.title || 'Quiz', ...result,
      calculated: percent(result.points, possiblePoints), manual: valid(manual) ? manual : null });
  }
  return { title: 'Notebook', cells, points, max, answered, calculated: percent(points, max),
    manual: valid(ratings.manual) ? ratings.manual : null };
}

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function numberField(label, value, max = '') {
  const input = node('input');
  Object.assign(input, { type: 'number', min: '0', max, step: max ? '1' : 'any', value: value ?? '' });
  input.setAttribute('aria-label', label);
  return input;
}

function tile(cell, edit) {
  const value = cell.manual ?? cell.calculated;
  const button = node('button', null, 'mastery-tile');
  button.type = 'button';
  const name = node('strong', cell.title);
  name.title = cell.title;
  const mark = node('b', value == null ? 'Unrated' : value + '%');
  const meta = node('span', cell.manual != null ? 'Manual' : cell.answered + ' answered');
  button.append(name, mark, meta);
  if (value != null) button.style.setProperty('--mastery-heat', (8 + value * .36) + '%');
  button.onclick = edit;
  return button;
}

function editRating(form, cell, ratings, save, cancel) {
  const manual = numberField('Manual rating (%)', cell.manual, '100');
  manual.placeholder = 'Auto';
  const calculated = cell.calculated == null ? 'Unrated' : cell.calculated + '%';
  const heading = node('strong', cell.title);
  const label = node('label', 'Manual % ');
  label.append(manual);
  const auto = node('button', 'Use calculated');
  auto.type = 'button';
  auto.onclick = () => { manual.value = ''; manual.focus(); };
  const earned = numberField('Test points earned', ratings.earned);
  const possible = numberField('Test points possible', ratings.possible);
  const paper = node('div', null, 'mastery-paper');
  paper.append(node('span', 'Paper tests'), earned, node('span', '/'), possible);
  paper.title = 'Total earned and possible points across your graded tests';
  const submit = node('button', 'Save', 'primary');
  submit.type = 'submit';
  const close = node('button', 'Cancel');
  close.type = 'button';
  close.onclick = cancel;
  const message = node('span', 'Calculated · ' + calculated);
  message.setAttribute('role', 'status');
  form.replaceChildren(heading, message, label, auto);
  if (!cell.id) form.append(paper);
  form.append(submit, close);
  form.hidden = false;
  form.oninput = () => possible.setCustomValidity('');
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const next = { ...ratings };
    const value = manual.value === '' ? null : manual.valueAsNumber;
    if (cell.id) {
      next.quizzes = { ...ratings.quizzes, [cell.id]: value };
    } else {
      next.manual = value;
      const hasTest = earned.value || possible.value;
      if (hasTest && !(possible.valueAsNumber > 0 && earned.valueAsNumber <= possible.valueAsNumber)) {
        possible.setCustomValidity('Enter both scores. The maximum must be positive and at least the earned score.');
        possible.reportValidity();
        return;
      }
      next.earned = hasTest ? earned.valueAsNumber : null;
      next.possible = hasTest ? possible.valueAsNumber : null;
    }
    submit.disabled = close.disabled = true;
    try { await save(next); }
    catch { message.textContent = 'Could not save. Try again.'; submit.disabled = close.disabled = false; }
  };
}

export function renderMastery(container, groups, settings, persist) {
  const filters = [];
  let query = '';
  const rows = [];
  for (const { fp, heading, items } of groups) {
    const row = node('section', null, 'mastery-row');
    const key = 'mastery:' + fp;
    const headingText = heading.toLowerCase();
    let tiles, form;
    function apply() {
      const all = !query || headingText.includes(query);
      let match = all;
      for (let i = 1; i < tiles.length; i++) {
        const { button, text } = tiles[i];
        const show = all || text.includes(query);
        if (show) match = true;
        if (button.hidden === show) button.hidden = !show;
      }
      if (row.hidden === match) row.hidden = !match;
      if (!form.hidden && form.previousElementSibling?.hidden) {
        form.previousElementSibling.setAttribute('aria-expanded', 'false');
        form.hidden = true;
      }
      return match;
    }
    filters.push(apply);
    function draw(ratings, focus) {
      const summary = masterySummary(items, ratings);
      tiles = [];
      const grid = node('div', null, 'mastery-grid');
      form = node('form', null, 'mastery-edit');
      form.hidden = true;
      const title = node('h4', heading);
      const detail = node('span', summary.max ? ' · ' + Number(summary.points.toFixed(2)) + ' / ' + Number(summary.max.toFixed(2)) + ' points' : '');
      title.append(detail);
      row.replaceChildren(title, grid);
      [summary, ...summary.cells].forEach((cell, index) => {
        const button = tile(cell, () => {
          if (form.querySelector('button:disabled')) return;
          for (const other of grid.querySelectorAll('.mastery-tile')) other.setAttribute('aria-expanded', String(other === button));
          const cancel = () => { form.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus(); };
          editRating(form, cell, ratings, async next => {
            await persist(key, next);
            if (!row.isConnected) return;
            draw(next, index);
          }, cancel);
          button.after(form);
          form.querySelector('input').focus();
        });
        button.setAttribute('aria-expanded', 'false');
        grid.append(button);
        tiles.push({ button, text: String(cell.title).toLowerCase() });
      });
      if (focus != null) apply();
      if (focus != null && !container.closest('[hidden]')) tiles[focus].button.focus();
    }
    draw(settings.get(key) || {});
    rows.push(row);
  }
  const empty = node('p', null, 'muted');
  container.replaceChildren(...rows, empty);
  return filter => {
    query = filter;
    const count = filters.filter(apply => apply()).length;
    empty.hidden = !!count;
    if (!count) empty.textContent = filter ? 'No matching notes or quizzes.' : 'Open a note to set your first rating or answer a quiz.';
  };
}
