
import { isTouchKeyboardHost } from "./modal-dialogs.js";

export function stepStrokeWidth(value, direction, min = 0.1) {
  const size = value + direction * (value < 2 || (value === 2 && direction < 0) ? 0.1 : 0.5);
  return Math.min(100, Math.max(min, Math.round(size * 10) / 10));
}

export function toolWidths({ $, ns, syncChoices, app }) {
  const WIDTH_DEFAULTS = {
    draw: [2, 3, 4, 7, 11, 16],
    highlight: [8, 12, 16, 24, 32, 40],
    tape: [20, 40, 64],
    shape: [1, 2, 3, 4, 6, 8],
  };
  const WIDTH_LADDER = [1, 2, 4, 8, 16, 24, 40, 64];
  let widthPresets = { ...WIDTH_DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem("notecomplete-widths") || "{}");
    if (["[1,2,4,8]", "[2,4,7,11]"].includes(JSON.stringify(saved.draw))) delete saved.draw;
    if (JSON.stringify(saved.highlight) === "[8,16,24,40]") delete saved.highlight;
    if (JSON.stringify(saved.shape) === "[1,2,4,8]") delete saved.shape;
    widthPresets = { ...WIDTH_DEFAULTS, ...saved };
  } catch {   }
  const widthPresetsNow = () => widthPresets;
  const widthLabel = (v) => `${Number(v)} px`;
  function setWidthValue(value) {
    const v = String(Number(value));
    if (!$("width").querySelector(`option[value="${v}"]`)) $("width").append(new Option(widthLabel(v), v));
    $("width").value = v;
  }
  function chooseWidth(value) {
    setWidthValue(value);
    $("width").dispatchEvent(new Event("change"));
    syncChoices();
  }
  $("widthLess").onclick = () => chooseWidth(stepStrokeWidth(Number($("width").value), -1));
  $("widthMore").onclick = () => chooseWidth(stepStrokeWidth(Number($("width").value), 1));
  function lineIcon(value) {
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const stroke = Math.min(12, 0.7 + 2.6 * Math.log1p(Number(value) / 2));
    svg.innerHTML = `<path d="M3 12h18" stroke-width="${stroke.toFixed(2)}"/>`;
    return svg;
  }
  function buildWidthRow() {
    const row = document.querySelector('.choice-row[data-for="width"]');
    if (!row) return;
    const presets = widthPresets[app.tool], values = presets || WIDTH_LADDER;
    row.replaceChildren(...values.map((value, index) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.value = String(value);
      b.setAttribute("role", "radio");
      b.title = presets ? `${widthLabel(value)} (hold or right-click to change it)` : widthLabel(value);
      b.setAttribute("aria-label", widthLabel(value));
      b.append(lineIcon(value));
      let held = false;
      b.onclick = () => { if (held) { held = false; return; } chooseWidth(value); };
      if (presets) {
        b.oncontextmenu = (e) => { e.preventDefault(); editWidth(app.tool, index); };
        b.addEventListener("pointerdown", (down) => {
          if (down.button !== 0) return;
          const timer = setTimeout(() => { held = true; editWidth(app.tool, index); }, 450);
          const stop = () => { clearTimeout(timer); removeEventListener("pointerup", stop, true); removeEventListener("pointercancel", stop, true); };
          addEventListener("pointerup", stop, true);
          addEventListener("pointercancel", stop, true);
        });
      }
      return b;
    }));
    syncChoices();
  }
  let widthEditing = null;
  function editWidth(name, index) {
    widthEditing = { name, index };
    const value = widthPresets[name][index];
    $("widthTitle").textContent = `${({ draw: "Pen", highlight: "Highlighter", tape: "Tape", shape: "Shapes" })[name] || "Tool"} width`;
    $("widthValue").value = $("widthRange").value = value;
    previewWidth();
    $("widthDialog").showModal();
    if (!isTouchKeyboardHost()) $("widthValue").select();
  }
  function previewWidth() {
    const v = Math.min(100, Math.max(0.5, Number($("widthValue").value) || 1));
    const path = $("widthPreview").querySelector("path");
    path.setAttribute("stroke-width", Math.min(56, v));
    path.style.color = $("color").value;
  }
  $("widthRange").oninput = () => { $("widthValue").value = $("widthRange").value; previewWidth(); };
  $("widthValue").oninput = () => { $("widthRange").value = $("widthValue").value; previewWidth(); };
  for (const [id, delta] of [["widthPresetLess", -0.5], ["widthPresetMore", 0.5]]) {
    $(id).onclick = () => {
      $("widthValue").value = $("widthRange").value = Math.max(0.5, Math.min(100, (Number($("widthValue").value) || 0.5) + delta));
      previewWidth();
    };
  }
  $("widthValue").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("widthSave").click(); } };
  $("widthCancel").onclick = () => $("widthDialog").close();
  $("widthReset").onclick = () => {
    const { name } = widthEditing || {};
    if (!name) return;
    widthPresets[name] = [...WIDTH_DEFAULTS[name]];
    saveWidths();
    $("widthDialog").close();
  };
  $("widthSave").onclick = () => {
    const { name, index } = widthEditing || {};
    const v = Math.round(Math.min(100, Math.max(0.5, Number($("widthValue").value) || 1)) * 2) / 2;
    if (!name) return;
    widthPresets[name] = widthPresets[name].map((w, i) => (i === index ? v : w));
    saveWidths();
    if (app.tool === name) chooseWidth(v);
    $("widthDialog").close();
  };
  function saveWidths() {
    try { localStorage.setItem("notecomplete-widths", JSON.stringify(widthPresets)); } catch {   }
    buildWidthRow();
    try { app.quick.redraw(); } catch {   }
  }
  buildWidthRow();
  return { WIDTH_LADDER, buildWidthRow, chooseWidth, editWidth, lineIcon, saveWidths, setWidthValue, widthLabel, widthPresetsNow };
}
