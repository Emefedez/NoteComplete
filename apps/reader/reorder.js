const THRESHOLD = 6, HOLD_MS = 320, HOLD_SLOP = 10, EDGE = 32;

const DETACH = 48;
export function pulledOut({ x, y }, row, view, vertical = false) {
  const off = vertical ? x < row.left - DETACH || x > row.right + DETACH : y < row.top - DETACH || y > row.bottom + DETACH;
  return off || x < 0 || y < 0 || x > view.width || y > view.height;
}

export function slotFor(x, centres) {
  return centres.filter(c => c < x).length;
}

export function sortable(container, { items, key, onReorder, onDetach = null, allowSingleDetach = false, ignore = '' }) {
  container.addEventListener('pointerdown', down => {
    const item = down.target.closest(items);
    if (!item || down.button !== 0 || !container.contains(item) || (ignore && down.target.closest(ignore))) return;
    const startX = down.clientX, startY = down.clientY, pointer = down.pointerId;
    const touch = down.pointerType === 'touch';
    let dragging = false, grab = 0, out = false, held = !touch, holdTimer = 0;
    const vertical = getComputedStyle(container).flexDirection.startsWith('column');
    const at = vertical ? (e) => e.clientY : (e) => e.clientX;
    const start = (r) => (vertical ? r.top : r.left), size = (r) => (vertical ? r.height : r.width);
    const translate = (d) => (vertical ? `translateY(${d}px)` : `translateX(${d}px)`);
    const siblings = () => [...container.querySelectorAll(items)];
    if (touch) {
      holdTimer = setTimeout(() => {
        held = true;
        item.classList.add('lifted');
        navigator.vibrate?.(8);
      }, HOLD_MS);
    }
    const still = e => { if (held && touch) e.preventDefault(); };
    container.addEventListener('touchmove', still, { passive: false });
    container.addEventListener('contextmenu', still);
    const move = event => {
      if (event.pointerId !== pointer) return;
      if (!held) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) > HOLD_SLOP) finish(event, true);
        return;
      }
      if (!dragging) {
        const limit = down.pointerType === 'pen' ? THRESHOLD * 2 : THRESHOLD;
        const dist = onDetach
          ? Math.hypot(event.clientX - startX, event.clientY - startY)
          : Math.abs(at(event) - (vertical ? startY : startX));
        if (!touch && dist < limit) return;
        dragging = true;
        grab = (vertical ? startY : startX) - start(item.getBoundingClientRect());
        item.classList.add('dragging');
        container.classList.add('reordering');
        try { item.setPointerCapture(pointer); } catch {   }
      }
      if (onDetach) {
        out = (allowSingleDetach || siblings().length > 1) && pulledOut({ x: event.clientX, y: event.clientY }, container.getBoundingClientRect(), { width: innerWidth, height: innerHeight }, vertical);
        item.classList.toggle('detaching', out);
        if (out) return;
      }
      const box = container.getBoundingClientRect();
      if (vertical ? container.scrollHeight > container.clientHeight : container.scrollWidth > container.clientWidth) {
        const scroll = vertical ? 'scrollTop' : 'scrollLeft';
        if (at(event) < start(box) + EDGE) container[scroll] -= 8;
        else if (at(event) > start(box) + size(box) - EDGE) container[scroll] += 8;
      }
      item.style.transform = '';
      const others = siblings().filter(el => el !== item);
      const left = at(event) - grab, centre = left + (vertical ? item.offsetHeight : item.offsetWidth) / 2;
      const index = slotFor(centre, others.map(el => { const r = el.getBoundingClientRect(); return start(r) + size(r) / 2; }));
      const ref = others[index];
      const inPlace = ref ? item.nextElementSibling === ref : others.at(-1)?.nextElementSibling === item;
      if (!inPlace && others.length) {
        const before = new Map(others.map(el => [el, start(el.getBoundingClientRect())]));
        if (ref) container.insertBefore(item, ref);
        else others.at(-1).after(item);
        for (const el of others) {
          const dx = before.get(el) - start(el.getBoundingClientRect());
          if (!dx) continue;
          el.style.transition = 'none';
          el.style.transform = translate(dx);
          el.getBoundingClientRect();
          el.style.transition = '';
          el.style.transform = '';
        }
      }
      item.style.transform = translate(left - start(item.getBoundingClientRect()));
    };
    const up = event => { if (event.pointerId === pointer) finish(event, false); };
    function finish(event, scrolled) {
      clearTimeout(holdTimer);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      container.removeEventListener('touchmove', still);
      setTimeout(() => container.removeEventListener('contextmenu', still), 400);
      item.classList.remove('lifted');
      if (scrolled || !dragging) {
        if (held && touch && !scrolled) swallowClick();
        return;
      }
      item.classList.remove('dragging', 'detaching');
      container.classList.remove('reordering');
      item.style.transform = '';
      swallowClick();
      if (event.type !== 'pointerup') return;
      if (onDetach && (allowSingleDetach || siblings().length > 1)) {
        out = pulledOut({ x: event.clientX, y: event.clientY }, container.getBoundingClientRect(), { width: innerWidth, height: innerHeight }, vertical);
      }
      if (out) onDetach(key(item), {
        screenX: event.screenX,
        screenY: event.screenY,
        clientX: event.clientX,
        clientY: event.clientY,
      });
      else if (siblings().length > 1) onReorder(siblings().map(key), key(item));
    }
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });
}

function swallowClick() {
  const swallow = e => { e.stopPropagation(); e.preventDefault(); };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', swallow, { capture: true }), 0);
}
