const STORE = 'notecomplete-panel-width:';
const read = (key) => { try { return Number(localStorage.getItem(STORE + key)) || 0; } catch { return 0; } };
const write = (key, width) => { try { if (width) localStorage.setItem(STORE + key, String(Math.round(width))); else localStorage.removeItem(STORE + key); } catch {   } };

export const clampWidth = (width, min, max) => Math.round(Math.min(max, Math.max(min, width)));
function uiZoom() {
  if (typeof document === 'undefined') return 1;
  const z = parseFloat(document.documentElement?.style?.zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}

export function resizablePanels(grid, panels) {
  if (getComputedStyle(grid).position === 'static') grid.style.position = 'relative';
  const grips = [];
  for (const spec of panels) {
    const { panel, variable, side, key, min = 120, max = 640 } = spec;
    const saved = read(key);
    if (saved) grid.style.setProperty(variable, `${clampWidth(saved, min, max)}px`);
    const grip = document.createElement('div');
    grip.className = 'panel-grip';
    grip.dataset.panel = key;
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'vertical');
    grip.setAttribute('aria-label', 'Drag to resize this panel; double-click for its usual width');
    grip.title = 'Drag to resize · double-click: usual width';
    grip.tabIndex = -1;
    let drag = null;
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, width: panel.offsetWidth || (panel.getBoundingClientRect().width / uiZoom()) };
      grip.classList.add('dragging');
      document.body.classList.add('panel-resizing');
    });
    grip.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = ((e.clientX - drag.x) / uiZoom()) * (side === 'left' ? 1 : -1);
      grid.style.setProperty(variable, `${clampWidth(drag.width + dx, min, max)}px`);
      place();
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      grip.classList.remove('dragging');
      document.body.classList.remove('panel-resizing');
      write(key, panel.offsetWidth || (panel.getBoundingClientRect().width / uiZoom()));
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => {
      grid.style.removeProperty(variable);
      write(key, 0);
      place();
    });
    grid.append(grip);
    grips.push({ grip, panel, side });
  }
  function place() {
    const gw = grid.offsetWidth, gh = grid.offsetHeight;
    for (const { grip, panel, side } of grips) {
      const pw = panel.offsetWidth, ph = panel.offsetHeight;
      const shown = pw > 0 && ph > 0 && Math.abs(panel.offsetTop) < 2 && ph >= gh - 2;
      grip.hidden = !shown;
      if (!shown) continue;
      if (side === 'left') {
        grip.style.right = 'auto';
        grip.style.left = `${Math.max(0, panel.offsetLeft + pw - 3)}px`;
      } else {
        grip.style.left = 'auto';
        grip.style.right = `${Math.max(0, gw - panel.offsetLeft - 3)}px`;
      }
    }
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => place()) : null;
  observer?.observe(grid);
  for (const { panel } of grips) observer?.observe(panel);
  requestAnimationFrame(place);
  return {
    update: place,
    destroy() { observer?.disconnect(); for (const { grip } of grips) grip.remove(); },
  };
}
