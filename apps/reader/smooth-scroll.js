export function fractionalScroller(scroller, content) {
  let exact = null;
  function show(left, top) {
    scroller.scrollLeft = left;
    scroller.scrollTop = top;
    const sx = scroller.scrollLeft, sy = scroller.scrollTop;
    const fx = Math.abs(sx - left) < 1, fy = Math.abs(sy - top) < 1;
    const dx = fx ? sx - left : 0, dy = fy ? sy - top : 0;
    exact = [fx ? left : sx, fy ? top : sy];
    content.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : "";
  }
  return {
    begin() {
      exact = null;
      content.style.willChange = "transform";
    },
    to(left, top) {
      if (!content.style.willChange) content.style.willChange = "transform";
      show(left, top);
    },
    by(dx, dy) {
      const [left, top] = exact ?? [scroller.scrollLeft, scroller.scrollTop];
      this.to(left + dx, top + dy);
      return Math.abs(exact[0] - left) > 1e-6 || Math.abs(exact[1] - top) > 1e-6;
    },
    end() {
      exact = null;
      content.style.transform = "";
      content.style.willChange = "";
    },
    get exact() { return exact; },
  };
}
