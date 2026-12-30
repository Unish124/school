const CDN = "https://cdn.jsdelivr.net/npm/";
// PDF.js and icons are fetched only when the first PDF is opened
let pdfjs, L, ready;
const load = () => ready ??= (async () => {
  [pdfjs, L] = await Promise.all([import(CDN + "pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs"), import(CDN + "lucide@0.383.0/+esm")]);
  pdfjs.GlobalWorkerOptions.workerSrc = CDN + "pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs";
  for (const href of [CDN + "pdfjs-dist@4.10.38/web/pdf_viewer.css", new URL("pdf-reader.css", import.meta.url).href])
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
})();

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const icon = ([tag, attrs, kids = []]) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  n.append(...kids.map(icon));
  return n;
};
const btn = (label, name, onclick, cls = "") => {
  const b = el("button", { type: "button", title: label, className: cls, onclick }, icon(L[name]));
  b.setAttribute("aria-label", label);
  return b;
};
let closeCurrent;

export async function openPdf({ url, title, allowDownload = true, accent, onClose }) {
  await load();
  closeCurrent?.(true);
  title ||= decodeURIComponent(new URL(url, location.href).pathname.split("/").pop() || "Document")
    .replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  const returnFocus = document.activeElement, overflow = document.body.style.overflow;
  const key = "pr:" + new URL(url, location.href).href;
  let doc, base, scale = 1, zoom = "width", rotate = 0, page = 1, tab = "pages", searchId = 0, query = "", pinch = 0, dead = false;
  let marks = store.get(key + ":marks", []);
  const observers = new Map();
  let toastTimer;
  const toast = el("div", { className: "pr-toast", role: "status", hidden: true });
  function say(text, label, action, ms = 4000) {
    toast.replaceChildren(text);
    if (label) toast.append(el("button", { type: "button", textContent: label, onclick: () => { toast.hidden = true; action(); } }));
    toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.hidden = true, ms);
  }
  const scroller = el("div", { className: "pr-scroll" }), docEl = el("div", { className: "pr-doc" });

  // Annotations are saved in PDF coordinates, so they stay in place at any zoom or rotation
  let tool = "", notes = store.get(key + ":notes", []), past = [], future = [];
  const MARKUP = ["hl", "ul", "st"];
  const color = { value: "#ffcc00" };
  const swatches = el("span", {}, ...[["Yellow", "#ffcc00"], ["Green", "#34c759"], ["Blue", "#0a84ff"], ["Red", "#ff453a"]].map(([name, hex], i) => {
    const b = el("button", { type: "button", className: "pr-swatch", title: name, ariaLabel: name, onclick: () => {
      color.value = hex; swatches.childNodes.forEach(x => x.setAttribute("aria-pressed", x === b));
    } });
    b.style.setProperty("--c", hex); b.setAttribute("aria-pressed", !i); return b;
  }));
  const hint = el("div", { className: "pr-hint", role: "status", hidden: true });
  const HINTS = { hl: "Drag across text to highlight", ul: "Drag across text to underline", st: "Drag across text to strike through",
    draw: "Drag on the page to draw", box: "Drag to make a rectangle", note: "Tap the page to add a note", erase: "Drag across annotations to erase, hold Alt to restore" };
  const save = next => { hidePeek(); notes = next; store.set(key + ":notes", notes); docEl.querySelectorAll(".pr-page").forEach(x => paint(x)); };
  const commit = next => { if (next.length < notes.length) say("Deleted", "Undo", undo); past.push(notes); future = []; save(next); };
  const undo = () => { if (past.length) { future.push(notes); save(past.pop()); } };
  const redo = () => { if (future.length) { past.push(notes); save(future.pop()); } };
  const tools = el("div", { className: "pr-tools", hidden: true });
  const pick = t => {
    tool = tool === t ? "" : t; root.dataset.tool = tool;
    hint.hidden = !tool; hint.textContent = HINTS[tool] || ""; menu.hidden = true;
    tools.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === tool));
    markup();
  };
  for (const [t, icon, label] of [["hl", "Highlighter", "Highlight"], ["ul", "Underline", "Underline"], ["st", "Strikethrough", "Strikethrough"],
    ["draw", "Pen", "Draw"], ["box", "Square", "Rectangle"], ["note", "StickyNote", "Add note"], ["erase", "Eraser", "Erase"]]) {
    const b = btn(label, icon, () => pick(t)); b.dataset.t = t; tools.append(b);
  }
  tools.append(swatches, btn("Undo", "Undo2", undo), btn("Redo", "Redo2", redo));
  tools.onpointerdown = e => e.preventDefault();
  const menu = el("div", { className: "pr-menu", hidden: true }, ...[["hl", "Highlight"], ["ul", "Underline"], ["st", "Strike"]].map(([t, text]) =>
    el("button", { type: "button", textContent: text, onclick: () => { markup(t); menu.hidden = true; } })),
    el("button", { type: "button", textContent: "Copy", onclick: () => { navigator.clipboard?.writeText(String(getSelection())).then(() => say("Copied"), () => say("Could not copy")); menu.hidden = true; } }));
  menu.onpointerdown = e => e.preventDefault();
  let menuTimer;
  const onSelect = () => {
    clearTimeout(menuTimer); menuTimer = setTimeout(() => {
      const sel = getSelection();
      menu.hidden = !!tool || sel.isCollapsed || !docEl.contains(sel.anchorNode);
      if (menu.hidden) return;
      const r = sel.getRangeAt(0).getBoundingClientRect(), o = root.getBoundingClientRect();
      menu.style.left = Math.max(8, Math.min(r.left - o.left, o.width - 300)) + "px";
      menu.style.top = Math.min(r.bottom - o.top + 10, o.height - 130) + "px";
    }, 200);
  };
  document.addEventListener("selectionchange", onSelect);
  const caret = (x, y) => {
    const c = document.caretPositionFromPoint?.(x, y);
    const r = c ? [c.offsetNode, c.offset] : (q => q && [q.startContainer, q.startOffset])(document.caretRangeFromPoint?.(x, y));
    return r && r[0].nodeType === 3 && r[0].parentElement.closest(".textLayer") ? r : null;
  };

  function paint(p, draft) {
    p.querySelector(".pr-ann")?.remove();
    if (!p.vp) return;
    const make = (tag, attrs) => {
      const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      return n;
    };
    const layer = make("svg", { class: "pr-ann", viewBox: `0 0 ${p.vp.width} ${p.vp.height}` }), view = ([x, y]) => p.vp.convertToViewportPoint(x, y);
    [...notes, draft].forEach((a, i) => {
      if (!a || a.p !== +p.dataset.page) return;
      const line = { fill: "none", stroke: a.c, "stroke-width": 2 * scale, "stroke-linecap": "round", "stroke-linejoin": "round" };
      const [s, e = s] = a.pts;
      let n;
      if (a.type === "draw") n = make("polyline", { ...line, points: a.pts.map(view).join(" ") });
      else if (a.type === "ul" || a.type === "st") {
        const y = a.type === "ul" ? Math.min(s[1], e[1]) : (s[1] + e[1]) / 2;
        const [x1, y1] = view([s[0], y]), [x2, y2] = view([e[0], y]);
        n = make("line", { ...line, x1, y1, x2, y2 });
      } else {
        const [x1, y1] = view(s), [x2, y2] = view(e);
        const at = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1),
              ...(a.type === "hl" ? { fill: a.c, "fill-opacity": .35 } : line) };
        if (a.type === "note") {
          n = make("g", { class: "pr-pin", transform: `translate(${x1} ${y1})` });
          n.append(make("path", { d: "M6 0H22L30 8V24Q30 30 24 30H6Q0 30 0 24V6Q0 0 6 0Z", fill: a.c }),
            make("path", { d: "M22 0V5Q22 8 25 8H30Z", fill: "#000", "fill-opacity": .2 }),
            make("path", { d: "M7 12H21M7 17H23M7 22H17", stroke: "#fff", "stroke-width": 2, "stroke-linecap": "round" }));
        } else n = make("rect", at);
        if (a.text) { const t = make("title", {}); t.textContent = a.text; n.append(t); }
      }
      n.dataset.i = i; layer.append(n);
    });
    p.append(layer);
  }
  const point = (p, x, y) => { const r = p.getBoundingClientRect(); return p.vp.convertToPdfPoint(x - r.left, y - r.top); };
  function markup(type = tool) {
    const sel = getSelection();
    if (!MARKUP.includes(type) || sel.isCollapsed) return;
    const added = [];
    for (const c of sel.getRangeAt(0).getClientRects()) {
      const p = [...docEl.children].find(x => { const r = x.getBoundingClientRect(); return x.vp && c.top >= r.top && c.bottom <= r.bottom && c.left >= r.left - 1; });
      if (p && c.width > 2 && c.height < 60 * scale) added.push({ p: +p.dataset.page, type, c: color.value, pts: [point(p, c.left, c.top), point(p, c.right, c.bottom)] });
    }
    if (added.length) commit([...notes, ...added]);
    sel.removeAllRanges();
  }
  function editNote(p, index, note) {
    docEl.querySelector(".pr-editor")?.remove();
    const area = el("textarea", { value: note.text || "", ariaLabel: "Note text", rows: 3 });
    area.placeholder = "Write a note";
    const remove = el("button", { type: "button", textContent: index < 0 ? "Cancel" : "Delete", onclick: () => {
      box.remove(); if (index >= 0) commit(notes.filter((_, i) => i !== index));
    } });
    const box = el("div", { className: "pr-editor" }, area, remove, el("button", { type: "button", textContent: "Done", onclick: () => {
      box.remove();
      const text = area.value.trim();
      if (text) commit(index < 0 ? [...notes, { ...note, text }] : notes.map((n, i) => i === index ? { ...n, text } : n));
    } }));
    const [x, y] = p.vp.convertToViewportPoint(...note.pts[0]);
    box.style.left = Math.max(0, Math.min(x, p.clientWidth - 220)) + "px"; box.style.top = y + 38 + "px";
    area.onkeydown = e => (e.ctrlKey || e.metaKey) && e.key === "Enter" && box.lastChild.click();
    p.append(box); area.focus();
  }
  // Note actions: shown on hover with a mouse, or on tap on a touch screen
  let peekPin, peekTimer;
  const hidePeek = () => { clearTimeout(peekTimer); peek.hidden = true; };
  const hidePeekSoon = () => { clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 350); };
  const peek = el("div", { className: "pr-peek", hidden: true },
    el("button", { type: "button", textContent: "Open", onclick: () => {
      const p = peekPin.closest(".pr-page"), i = +peekPin.dataset.i;
      hidePeek(); if (p) editNote(p, i, notes[i]);
    } }),
    btn("Delete note", "Trash2", () => {
      const i = +peekPin.dataset.i;
      hidePeek(); docEl.querySelector(".pr-editor")?.remove(); commit(notes.filter((_, j) => j !== i));
    }, "pr-trash"));
  function showPeek(pin) {
    clearTimeout(peekTimer); peekPin = pin; peek.hidden = false;
    const r = pin.getBoundingClientRect(), o = root.getBoundingClientRect();
    peek.style.left = Math.max(60, Math.min(r.left - o.left + r.width / 2, o.width - 60)) + "px";
    peek.style.top = r.top - o.top - 46 + "px";
  }
  peek.onpointerenter = () => clearTimeout(peekTimer);
  peek.onpointerleave = e => e.pointerType !== "touch" && hidePeekSoon();
  docEl.onpointerover = e => { const pin = e.target.closest(".pr-pin"); if (pin && e.pointerType !== "touch" && (!tool || tool === "note")) showPeek(pin); };
  docEl.onpointerout = e => { if (e.pointerType !== "touch" && e.target.closest(".pr-pin")) hidePeekSoon(); };
  docEl.onpointerdown = e => {
    if (!e.target.closest(".pr-pin")) hidePeek();
    const p = e.target.closest(".pr-page");
    if (!p?.vp || !e.isPrimary || e.target.closest(".pr-editor")) return;
    const i = e.target.closest("[data-i]")?.dataset.i, pin = e.target.closest(".pr-pin");
    if (pin && tool !== "erase") {
      e.preventDefault();
      if (e.pointerType === "touch") return showPeek(pin);
      hidePeek(); return editNote(p, +i, notes[i]);
    }
    if (!tool) return;
    if (tool === "erase") {
      // Drag across annotations to fade them, release to delete. Hold Alt to restore faded ones.
      e.preventDefault();
      const gone = new Set();
      let last = [e.clientX, e.clientY];
      const mark = (x, y, restore) => {
        for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]])
          for (const n of document.elementsFromPoint(x + dx, y + dy)) {
            const k = n.closest(".pr-ann [data-i]")?.dataset.i;
            if (k == null) continue;
            restore ? gone.delete(+k) : gone.add(+k);
            docEl.querySelectorAll(`.pr-ann [data-i="${k}"]`).forEach(m => m.classList.toggle("pr-gone", !restore));
          }
      };
      const move = (x, y, restore) => {
        const steps = Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / 6));
        for (let k = 1; k <= steps; k++) mark(last[0] + (x - last[0]) * k / steps, last[1] + (y - last[1]) * k / steps, restore);
        last = [x, y];
      };
      mark(e.clientX, e.clientY, e.altKey);
      p.setPointerCapture(e.pointerId);
      p.onpointermove = m => move(m.clientX, m.clientY, m.altKey);
      p.onpointerup = p.onpointercancel = () => {
        p.onpointermove = p.onpointerup = p.onpointercancel = null;
        if (gone.size) commit(notes.filter((_, j) => !gone.has(j)));
      };
      return;
    }
    e.preventDefault();
    if (MARKUP.includes(tool)) {
      let start = caret(e.clientX, e.clientY);
      p.setPointerCapture(e.pointerId); getSelection().removeAllRanges();
      p.onpointermove = m => {
        const end = caret(m.clientX, m.clientY);
        start ||= end;
        if (start && end) getSelection().setBaseAndExtent(...start, ...end);
      };
      p.onpointerup = p.onpointercancel = () => { p.onpointermove = p.onpointerup = p.onpointercancel = null; markup(); };
      return;
    }
    const draft = { p: +p.dataset.page, type: tool, c: color.value, pts: [point(p, e.clientX, e.clientY)] };
    if (tool === "note") return editNote(p, -1, draft);
    p.setPointerCapture(e.pointerId);
    p.onpointermove = m => {
      const q = point(p, m.clientX, m.clientY);
      if (draft.type === "box") draft.pts[1] = q; else draft.pts.push(q);
      paint(p, draft);
    };
    p.onpointerup = p.onpointercancel = () => {
      p.onpointermove = p.onpointerup = p.onpointercancel = null;
      if (draft.pts.length > 1) commit([...notes, draft]);
    };
  };

  const list = el("div", { className: "pr-list" }), tabs = el("nav"), side = el("aside", { className: "pr-side", hidden: true }, tabs, list);
  const percent = el("output"), pageInput = el("input", { inputMode: "numeric", ariaLabel: "Page number" });
  const total = el("span"), progress = el("input", { type: "range", min: 1, value: 1, className: "pr-scrub", ariaLabel: "Slide to a page" });
  progress.oninput = () => go(+progress.value);
  const mark = btn("Bookmark this page", "Bookmark", () => {
    marks = marks.includes(page) ? marks.filter(n => n !== page) : [...marks, page].sort((a, b) => a - b);
    store.set(key + ":marks", marks); update(); say(marks.includes(page) ? "Bookmark added" : "Bookmark removed"); if (tab === "saved") showTab();
  });
  const bar = el("header", { className: "pr-bar" },
    btn("Close", "X", () => history.back()),
    btn("Sidebar", "PanelLeft", () => { side.hidden = !side.hidden; if (!side.hidden && doc) showTab(); }),
    el("h1", { textContent: title }),
    el("span", { className: "pr-wide" },
      btn("Zoom out", "Minus", () => setZoom(current() / 1.2)), percent,
      btn("Zoom in", "Plus", () => setZoom(current() * 1.2)),
      btn("Fit to width", "MoveHorizontal", () => setZoom("width")),
      btn("Fit to page", "File", () => setZoom("page")),
      btn("Rotate", "RotateCw", () => { rotate = (rotate + 90) % 360; layout(); if (!side.hidden) showTab(); })),
    btn("Dark mode", "Moon", () => store.set("pr:theme", root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark")));
  bar.append(btn("Annotate", "Pencil", () => { tools.hidden = !tools.hidden; if (tools.hidden && tool) pick(tool); }));
  if (allowDownload) bar.append(btn("Download", "Download", async () => {
    if (!doc) return;
    const href = URL.createObjectURL(new Blob([await doc.getData()], { type: "application/pdf" }));
    el("a", { href, download: title.replace(/\.pdf$/i, "") + ".pdf" }).click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }));
  if (document.fullscreenEnabled) bar.append(btn("Fullscreen", "Maximize",
    () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen(), "pr-wide"));
  const foot = el("footer", { className: "pr-nav" },
    btn("Previous page", "ChevronLeft", () => go(page - 1)), pageInput, total,
    btn("Next page", "ChevronRight", () => go(page + 1)), mark, progress);
  const root = el("div", { className: "pr", tabIndex: -1 }, bar, tools, hint, side, scroller, foot, menu, peek, toast);
  if (accent) root.style.setProperty("--pr-accent", accent);
  root.dataset.theme = store.get("pr:theme", "auto");
  const host = el("div", { className: "pr-overlay", role: "dialog", ariaLabel: title }, root);
  host.setAttribute("aria-modal", "true");
  document.body.append(host);
  document.body.style.overflow = "hidden";
  history.pushState({ ...history.state, pdfReader: true }, "");
  root.focus();

  // Pages render only when near the screen and are freed when they leave it
  function fill(container, scrollRoot, s, text) {
    observers.get(container)?.disconnect();
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? render(e.target, text) : free(e.target)),
      { root: scrollRoot, rootMargin: "600px" });
    observers.set(container, io);
    const turned = rotate % 180;
    return Array.from({ length: doc.numPages }, (_, i) => {
      const p = el("div", { className: "pr-page" });
      p.dataset.page = i + 1;
      p.dataset.s = s;
      p.style.width = (turned ? base.height : base.width) * s + "px";
      p.style.height = (turned ? base.width : base.height) * s + "px";
      p.style.setProperty("--scale-factor", s);
      io.observe(p);
      return p;
    });
  }
  function free(p) {
    p.job?.task?.cancel(); p.job = p.vp = null;
    const c = p.querySelector("canvas"); if (c) c.width = 0;
    p.replaceChildren();
  }
  async function render(p, text) {
    if (p.job) return;
    const s = +p.dataset.s;
    const job = p.job = {};
    try {
      const pg = await doc.getPage(+p.dataset.page);
      const viewport = pg.getViewport({ scale: s, rotation: (pg.rotate + rotate) % 360 });
      if (p.job !== job) return;
      p.style.width = viewport.width + "px"; p.style.height = viewport.height + "px";
      const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8e6 / (viewport.width * viewport.height)));
      const canvas = el("canvas", { width: viewport.width * dpr, height: viewport.height * dpr });
      job.task = pg.render({ canvasContext: canvas.getContext("2d"), viewport, transform: [dpr, 0, 0, dpr, 0, 0] });
      await job.task.promise;
      if (p.job !== job) return;
      p.replaceChildren(canvas);
      if (!text) return;
      p.vp = viewport; paint(p);
      const layer = el("div", { className: "textLayer" });
      p.append(layer);
      await new pdfjs.TextLayer({ textContentSource: pg.streamTextContent(), container: layer, viewport }).render();
      if (query) layer.querySelectorAll("span").forEach(x => x.textContent.toLowerCase().includes(query) && x.classList.add("pr-hit"));
    } catch (e) { if (e.name !== "RenderingCancelledException" && !dead) console.error(e); }
  }
  function layout() {
    if (!doc) return;
    gesture = null; clearTimeout(zoomTimer); docEl.style.transform = "";
    scale = fitScale(zoom);
    percent.textContent = Math.round(scale * 100) + "%";
    const keep = page;
    docEl.querySelectorAll(".pr-page").forEach(free);
    docEl.replaceChildren(...fill(docEl, scroller, scale, true));
    go(keep);
  }
  let gesture, zoomTimer;
  const clamp = z => Math.min(5, Math.max(.25, z));
  function fitScale(z) {
    const turned = rotate % 180, w = turned ? base.height : base.width, h = turned ? base.width : base.height;
    const fit = (scroller.clientWidth - (scroller.clientWidth < 700 ? 16 : 64)) / w;
    return z === "width" ? fit : z === "page" ? Math.min(fit, (scroller.clientHeight - 140) / h) : z;
  }
  const centre = () => { const r = scroller.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const current = () => gesture?.to ?? scale;
  function setZoom(z, x, y, animate = true) {
    if (!doc) return;
    zoom = typeof z === "number" ? clamp(z) : z;
    if (x === undefined) [x, y] = centre();
    if (!gesture) {
      const r = docEl.getBoundingClientRect();
      gesture = { x, y };
      docEl.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
    }
    hidePeek(); gesture.to = fitScale(zoom);
    docEl.style.transition = animate ? "transform .22s cubic-bezier(.2,.8,.2,1)" : "none";
    docEl.style.transform = `scale(${gesture.to / scale})`;
    percent.textContent = Math.round(gesture.to * 100) + "%";
    clearTimeout(zoomTimer); zoomTimer = setTimeout(applyZoom, animate ? 240 : 180);
  }
  // Resize pages in place: the old image stays visible until the sharp one is ready
  function applyZoom() {
    clearTimeout(zoomTimer);
    if (!gesture) return;
    const { x, y, to } = gesture, ratio = to / scale, pages = [...docEl.children];
    gesture = null;
    docEl.style.transition = docEl.style.transform = "";
    const anchor = pages.find(n => n.getBoundingClientRect().bottom >= y) || pages.at(-1);
    const a = anchor.getBoundingClientRect(), fx = (x - a.left) / a.width, fy = (y - a.top) / a.height;
    scale = to;
    const io = observers.get(docEl);
    for (const n of pages) {
      n.style.width = parseFloat(n.style.width) * ratio + "px";
      n.style.height = parseFloat(n.style.height) * ratio + "px";
      n.style.setProperty("--scale-factor", to);
      n.dataset.s = to;
      n.job?.task?.cancel(); n.job = n.vp = null;
      n.querySelectorAll(".textLayer,.pr-editor").forEach(c => c.remove());
      io.unobserve(n); io.observe(n);
    }
    const b = anchor.getBoundingClientRect();
    scroller.scrollLeft += b.left + fx * b.width - x;
    scroller.scrollTop += b.top + fy * b.height - y;
  }
  function go(n) {
    const p = docEl.children[n - 1];
    if (p) { scroller.scrollTop = p.offsetTop - 72; page = n; update(); }
  }
  function update() {
    pageInput.value = page; progress.value = page;
    mark.firstChild.setAttribute("fill", marks.includes(page) ? "currentColor" : "none");
    store.set(key, page);
  }
  const item = (text, onclick) => el("button", { type: "button", textContent: text, onclick });
  async function showTab() {
    tabs.replaceChildren(...["pages", "contents", "search", "saved"].map(t => {
      const b = item(t[0].toUpperCase() + t.slice(1), () => { tab = t; showTab(); });
      b.setAttribute("aria-pressed", t === tab); return b;
    }));
    list.querySelectorAll(".pr-page").forEach(free);
    list.replaceChildren();
    if (tab === "pages") fill(list, list, 120 / base.width, false).forEach((p, i) => {
      const b = item("", () => go(i + 1)); b.className = "pr-thumb"; b.append(p, String(i + 1)); list.append(b);
    });
    if (tab === "saved") list.append(...(marks.length ? marks.map(n => item("Page " + n, () => go(n))) : [el("p", { textContent: "Bookmark a page to find it here." })]));
    if (tab === "contents") {
      const rows = [], walk = (items, depth) => items.forEach(o => {
        const b = item(o.title, async () => {
          const d = typeof o.dest === "string" ? await doc.getDestination(o.dest) : o.dest;
          if (d) go((typeof d[0] === "number" ? d[0] : await doc.getPageIndex(d[0])) + 1);
        });
        b.style.paddingLeft = 12 + depth * 16 + "px"; rows.push(b); walk(o.items, depth + 1);
      });
      walk(await doc.getOutline() ?? [], 0);
      if (tab === "contents") list.replaceChildren(...(rows.length ? rows : [el("p", { textContent: "This PDF has no table of contents." })]));
    }
    if (tab === "search") {
      const input = el("input", { type: "search", placeholder: "Search, then press Enter", ariaLabel: "Search document", value: query });
      const status = el("p", { role: "status" }), results = el("div");
      input.onkeydown = async e => {
        if (e.key !== "Enter") return;
        const id = ++searchId; query = input.value.trim().toLowerCase(); results.replaceChildren(); status.textContent = ""; layout();
        let found = 0;
        for (let n = 1; query && n <= doc.numPages && !dead; n++) {
          const t = await (await doc.getPage(n)).getTextContent();
          if (id !== searchId) return;
          const text = t.items.map(i => i.str + (i.hasEOL ? " " : "")).join(""), at = text.toLowerCase().indexOf(query);
          if (at >= 0) { found++; results.append(item(`Page ${n}: …${text.slice(Math.max(0, at - 20), at + query.length + 30).trim()}…`, () => go(n))); }
          status.textContent = `${found} matching pages, searched ${n} of ${doc.numPages}`;
        }
      };
      list.append(input, status, results);
    }
  }

  scroller.onscroll = () => {
    menu.hidden = true; hidePeek();
    const mid = scroller.scrollTop + scroller.clientHeight / 2;
    let n = 1;
    for (const p of docEl.children) { if (p.offsetTop > mid) break; n = +p.dataset.page; }
    if (n !== page) { page = n; update(); }
  };
  pageInput.onkeydown = e => e.key === "Enter" && go(+pageInput.value);
    scroller.onclick = e => { if (!tool && !e.target.closest(".pr-pin,.pr-editor") && matchMedia("(pointer: coarse)").matches && !String(getSelection())) root.classList.toggle("pr-bare"); };
  scroller.ondblclick = e => { if (!tool && !e.target.closest(".textLayer span")) setZoom(zoom === "width" ? scale * 2 : "width", e.clientX, e.clientY); };
  scroller.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom(current() * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * .006), e.clientX, e.clientY, false);
  }, { passive: false });
  const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  scroller.ontouchstart = e => pinch = e.touches.length === 2 ? { d: gap(e.touches), s: current() } : 0;
  scroller.ontouchmove = e => {
    if (e.touches.length !== 2 || !pinch) return;
    e.preventDefault();
    const [p, q] = e.touches;
    setZoom(pinch.s * gap(e.touches) / pinch.d, (p.clientX + q.clientX) / 2, (p.clientY + q.clientY) / 2, false);
  };
  scroller.ontouchend = () => { if (pinch) { pinch = 0; applyZoom(); } };
  const onKey = e => {
    const key = e.key.toLowerCase();
    if (key === "escape") {
      const editor = docEl.querySelector(".pr-editor");
      if (editor) return editor.remove();
      if (!peek.hidden) return hidePeek();
      if (tool) return pick(tool);
      if (!side.hidden) return side.hidden = true;
      if (!tools.hidden) return tools.hidden = true;
      return history.back();
    }
    if (doc && (e.ctrlKey || e.metaKey) && key === "f") {
      e.preventDefault(); side.hidden = false; tab = "search"; showTab();
      return list.querySelector("input").focus();
    }
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const shortcut = { h: "hl", u: "ul", s: "st", d: "draw", r: "box", n: "note", e: "erase" }[key];
    if (shortcut) { tools.hidden = false; return pick(shortcut); }
    if (key === "b") return mark.click();
    if (key === "0") return setZoom("width");
    if (key === "?") return say("H highlight, U underline, S strike, D draw, R box, N note, E erase, B bookmark, 0 fit width", "", null, 9000);
    if (e.key === "ArrowRight") go(page + 1);
    if (e.key === "ArrowLeft") go(page - 1);
    if (e.key === "+" || e.key === "=") setZoom(current() * 1.2);
    if (e.key === "-") setZoom(current() / 1.2);
  };
  document.addEventListener("keydown", onKey);
  let width = innerWidth, timer;
  const onResize = () => { clearTimeout(timer); timer = setTimeout(() => { if (innerWidth !== width) { width = innerWidth; layout(); } }, 200); };
  const onPop = () => close();
  addEventListener("resize", onResize);
  addEventListener("popstate", onPop);

  const note = el("p", { className: "pr-note", role: "status", textContent: "Loading document…" });
  scroller.append(note);
  const task = pdfjs.getDocument({ url });
  task.onPassword = submit => {
    const input = el("input", { type: "password", ariaLabel: "PDF password" });
    input.onkeydown = e => e.key === "Enter" && submit(input.value);
    note.replaceChildren("This PDF needs a password. Press Enter to open. ", input);
    input.focus();
  };
  task.promise.then(async d => {
    base = (await d.getPage(1)).getViewport({ scale: 1 });
    if (dead) return;
    doc = d;
    page = Math.min(d.numPages, store.get(key, 1));
    total.textContent = "of " + d.numPages; progress.max = d.numPages;
    scroller.replaceChildren(docEl);
    layout();
    if (!side.hidden) showTab();
    if (page > 1) say(`Resumed at page ${page}`, "Start over", () => go(1));
  }).catch(() => { if (!dead) note.textContent = "This PDF couldn’t be opened. Check the link or your connection."; });

  function close(replacing) {
    dead = true; searchId++; closeCurrent = null;
    observers.forEach(o => o.disconnect()); task.destroy(); host.remove();
    removeEventListener("resize", onResize); removeEventListener("popstate", onPop);
    document.removeEventListener("selectionchange", onSelect); document.removeEventListener("keydown", onKey); clearTimeout(toastTimer); clearTimeout(zoomTimer);
    document.body.style.overflow = overflow;
    if (!replacing) { returnFocus?.focus(); onClose?.(); }
  }
  closeCurrent = close;
}
window.openPdf = openPdf;

const tag = document.querySelector('script[src*="pdf-reader.js"][data-intercept]');
if (tag) {
  const domains = (tag.dataset.domains || "").split(",");
  const wanted = e => {
    const a = e.target.closest?.("a[href]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.hasAttribute("download") || a.closest("[data-no-reader]") || (a.target === "_blank" && !tag.hasAttribute("data-blank"))) return;
    const u = new URL(a.href, location.href);
    if (/\.pdf$/i.test(u.pathname) && (u.origin === location.origin || domains.includes(u.hostname))) return { a, u };
  };
  // start loading the reader as soon as someone points at a PDF link
  for (const type of ["pointerover", "touchstart"]) document.addEventListener(type, e => wanted(e) && load(), { passive: true });
  document.addEventListener("click", e => {
    const hit = wanted(e);
    if (!hit) return;
    e.preventDefault();
    openPdf({ url: hit.u.href, title: hit.a.dataset.title, accent: tag.dataset.accent });
  });
}
