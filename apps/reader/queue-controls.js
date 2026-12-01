
const mb = (size) => `${(Number(size) / 1048576).toFixed(1)} MB`;

const svg = (inner, strokeWidth, extra = "") => `<svg${extra} viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="${strokeWidth}">${inner}</svg>`;
const TICK = `<path d="M5 13l4 4L19 7"/>`;
const ARROW = `<path d="M12 4v12m-4-4 4 4 4-4M5 20h14"/>`;
const CLOCK = `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>`;

export function queueStatusIcon(status) {
  const cls = (state) => ` class="queue-status-svg is-${state}"`;
  if (status === "done") return svg(TICK, 2.5, cls("done"));
  if (status === "downloading") return svg(ARROW, 2, cls("downloading"));
  if (status === "error") return svg(`<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>`, 2, cls("error"));
  return svg(`<circle cx="12" cy="12" r="9" stroke-dasharray="2 3"/><path d="M12 7v5l3 3"/>`, 2, cls("queued"));
}

export function queueItemLabel(item) {
  return `${item.name}${item.size ? ` (${mb(item.size)})` : ""}`;
}

export function queueRow(item, { onRemove = () => {}, doc = document } = {}) {
  const li = doc.createElement("li");
  li.className = "cloud-queue-item";
  const info = doc.createElement("span");
  info.className = "cloud-queue-item-info";
  info.innerHTML = queueStatusIcon(item.status);
  const label = doc.createElement("span");
  label.textContent = queueItemLabel(item);
  info.append(label);
  if (item.error) info.title = item.error;
  const remove = doc.createElement("button");
  remove.type = "button";
  remove.className = "item-remove";
  remove.innerHTML = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
  remove.title = "Remove from queue";
  remove.setAttribute("aria-label", `Remove ${item.name}`);
  remove.onclick = () => onRemove(item);
  li.append(info, remove);
  return li;
}

export function queueButtonState(status) {
  if (status === "done") return { className: "card-queue-btn is-done", icon: svg(TICK, 2.5), title: "Downloaded to library" };
  if (status === "downloading" || status === "queued") return { className: "card-queue-btn is-queued", icon: svg(CLOCK, 2), title: "Queued for download (click to remove)" };
  return { className: "card-queue-btn", icon: svg(ARROW, 2), title: "Queue for download" };
}

export function setQueueButton(button, status) {
  const state = queueButtonState(status);
  button.className = state.className;
  button.innerHTML = state.icon;
  button.title = state.title;
}

export function markQueueDone(button) {
  if (button) setQueueButton(button, "done");
}

export function queueButton({ queue, id, item, kept = null, doc = document }) {
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "card-queue-btn";
  const show = () => setQueueButton(button, queue.statusOf(id));
  show();
  kept?.then((hit) => { if (hit) markQueueDone(button); }).catch(() => {   });
  button.onclick = (e) => {
    e.stopPropagation();
    const status = queue.statusOf(id);
    if (status === "queued" || status === "downloading") queue.cancel(id);
    else queue.enqueue(item());
    show();
  };
  return button;
}

export function selectionCheck(doc = document) {
  const check = doc.createElement("span");
  check.className = "note-select-check";
  check.setAttribute("aria-hidden", "true");
  check.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>`;
  return check;
}

export function updateQueueControls({ mode, download, cancel, all, list }, { available, count, selecting, selected }) {
  if (!available || !count) {
    for (const el of [mode, download, cancel, all]) if (el) el.hidden = true;
    list?.classList?.remove?.("queue-selecting");
    return;
  }
  if (mode) mode.hidden = selecting;
  if (all) {
    all.hidden = selecting;
    if (!selecting) all.textContent = `Queue all (${count})`;
  }
  if (download) {
    download.hidden = !selecting;
    if (selecting) {
      download.textContent = `Download (${selected})`;
      download.disabled = selected === 0;
    }
  }
  if (cancel) cancel.hidden = !selecting;
  if (selecting) list?.classList?.add?.("queue-selecting");
  else list?.classList?.remove?.("queue-selecting");
}

export function queueWindow({ queue, $ = (id) => document.getElementById(id), doc = document } = {}) {
  function renderList(stats, listEl) {
    listEl.replaceChildren(...stats.items.map((item) => queueRow(item, { doc, onRemove: (it) => queue().cancel(it.id) })));
  }
  function update(stats) {
    const bar = $("cloudQueueBar");
    if (!bar) return;
    if (stats.total === 0) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const countEl = $("cloudQueueCount");
    if (countEl) countEl.textContent = `Queue (${stats.completed}/${stats.total})`;
    const progEl = $("cloudQueueProgress");
    if (progEl) progEl.value = stats.overallProgress;
    const iconEl = bar.querySelector?.(".cloud-queue-icon");
    if (iconEl) {
      iconEl.innerHTML = stats.completed === stats.total && stats.total > 0 && !stats.isBusy
        ? `<path d="M5 13l4 4L19 7"/>`
        : `<path d="M12 3v13m-5-5 5 5 5-5M4 20h16"/>`;
    }
    const statusEl = $("cloudQueueStatus");
    if (statusEl) {
      if (stats.activeItem) {
        const pct = stats.activeItem.progress ? ` (${Math.round(stats.activeItem.progress * 100)}%)` : "";
        statusEl.textContent = `Downloading ${stats.completed + 1} of ${stats.total}: ${stats.activeItem.name}${pct}`;
      } else if (stats.pending > 0) {
        statusEl.textContent = `${stats.pending} item${stats.pending === 1 ? "" : "s"} waiting in queue…`;
      } else if (stats.errors > 0 && stats.completed === 0) {
        const firstErr = stats.items.find((i) => i.status === "error")?.error;
        statusEl.textContent = firstErr ? `Download failed: ${firstErr}` : `${stats.errors} download${stats.errors === 1 ? "" : "s"} failed`;
      } else {
        const errNote = stats.errors ? `, ${stats.errors} failed` : "";
        statusEl.textContent = `Batch download complete (${stats.completed} files saved to library${errNote})`;
      }
    }
    const listEl = $("cloudQueueList");
    if (listEl && !listEl.hidden) renderList(stats, listEl);
  }
  const toggleBtn = $("cloudQueueToggle");
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      const listEl = $("cloudQueueList");
      if (!listEl) return;
      const willOpen = listEl.hidden;
      listEl.hidden = !willOpen;
      toggleBtn.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) renderList(queue().stats(), listEl);
    };
  }
  const clearBtn = $("cloudQueueClear");
  if (clearBtn) clearBtn.onclick = () => queue().clear();
  return { update };
}
