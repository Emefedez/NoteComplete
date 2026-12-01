export function makeDragScrollStrip(strip) {
  if (!strip || strip.__dragStripWired) return () => {};
  strip.__dragStripWired = true;
  const syncFade = () => {
    const maxScroll = strip.scrollWidth - strip.clientWidth;
    const overflow = maxScroll > 2;
    strip.classList.toggle('is-overflowing', overflow);
    const left = overflow && strip.scrollLeft > 2;
    const right = overflow && strip.scrollLeft < maxScroll - 2;
    if (left && right) strip.dataset.fade = 'both';
    else if (left) strip.dataset.fade = 'left';
    else if (right) strip.dataset.fade = 'right';
    else delete strip.dataset.fade;
  };
  let listeners = null, dragged = false;
  strip.addEventListener('pointerdown', (e) => {
    if (listeners || !e.isPrimary || e.button !== 0 || strip.scrollWidth <= strip.clientWidth + 2) return;
    const startX = e.clientX, startLeft = strip.scrollLeft;
    listeners = new AbortController();
    const options = { signal: listeners.signal };
    dragged = false;
    window.addEventListener('pointermove', (move) => {
      if (move.pointerId !== e.pointerId) return;
      const dx = move.clientX - startX;
      if (!dragged && Math.abs(dx) <= 5) return;
      if (!dragged) strip.classList.add('is-dragging');
      dragged = true;
      strip.scrollLeft = startLeft - dx;
    }, options);
    const endDrag = (end) => {
      if (end.type !== 'blur' && end.pointerId !== e.pointerId) return;
      listeners.abort();
      listeners = null;
      strip.classList.remove('is-dragging');
      if (dragged) setTimeout(() => { dragged = false; }, 0);
    };
    window.addEventListener('pointerup', endDrag, options);
    window.addEventListener('pointercancel', endDrag, options);
    window.addEventListener('blur', endDrag, options);
  });
  strip.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  strip.addEventListener('wheel', (e) => {
    if (strip.scrollWidth <= strip.clientWidth + 2) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      strip.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });
  strip.addEventListener('scroll', syncFade, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncFade).observe(strip);
  requestAnimationFrame(syncFade);
  return syncFade;
}
