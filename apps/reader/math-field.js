let loading = null;

export function loadMathLive() {
  return loading ||= import('./vendor/mathlive/mathlive.min.mjs').then((module) => {
    const { MathfieldElement } = module;
    MathfieldElement.fontsDirectory = new URL('./vendor/katex/fonts/', import.meta.url).href;
    MathfieldElement.soundsDirectory = null;
    MathfieldElement.keypressSound = null;
    MathfieldElement.plonkSound = null;
    return module;
  }).catch((error) => { loading = null; throw error; });
}

export function mathliveTemplate(template) {
  const mark = template.indexOf('‸'), atEnd = mark === template.length - 1;
  let out = mark < 0 ? template : template.slice(0, mark) + (atEnd ? '' : '#0') + template.slice(mark + 1);
  out = out.replace(/\{\}/g, '{#?}').replace(/\[\]/g, '[#?]').replace(/\(\)/g, '(#?)');
  return out.replace(/\\left\|#0\\right\|/, '\\left|#0\\right|');
}

export const MOVES = { left: 'moveToPreviousChar', right: 'moveToNextChar', up: 'moveUp', down: 'moveDown', back: 'deleteBackward', next: 'moveToNextPlaceholder', previous: 'moveToPreviousPlaceholder' };

export async function mathField(value, style, { onInput } = {}) {
  await loadMathLive();
  const mf = document.createElement('math-field');
  mf.className = 'text-math-field';
  mf.setAttribute('aria-label', 'Formula');
  mf.mathVirtualKeyboardPolicy = 'manual';
  mf.smartFence = true;
  mf.value = value;
  styleField(mf, style);
  mf.addEventListener('input', () => onInput?.(mf.value));
  return mf;
}
export function mounted(mf) {
  try { mf.menuItems = []; } catch {   }
}
export function focusField(mf, tries = 6) {
  const attempt = (left) => {
    if (!mf.isConnected || mf.readOnly) return;
    mf.focus();
    if (left > 0) setTimeout(() => { if (!mf.hasFocus?.() && document.activeElement !== mf) attempt(left - 1); }, 80);
  };
  mf.addEventListener('mount', () => attempt(tries), { once: true });
  requestAnimationFrame(() => attempt(tries));
}
export function styleField(mf, { size = 16, rgba = [0, 0, 0, 1] } = {}) {
  const color = `rgba(${rgba.slice(0, 3).map((c) => Math.round(c * 255)).join(',')},${rgba[3] ?? 1})`;
  mf.style.fontSize = `${size}px`;
  mf.style.color = color;
  mf.style.setProperty('--text-color', color);
  mf.style.setProperty('--caret-color', 'var(--accent, #2f6fed)');
  mf.style.setProperty('--smart-fence-color', color);
  mf.style.setProperty('--placeholder-color', color);
}
