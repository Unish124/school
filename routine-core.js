/* Shared code for every class routine.
   The page loads its class file (e.g. routine-12c.js) first, then this file. */
const C = CLASS_INFO;
const ID = (C.grade + C.section).toLowerCase();   // "12c"
const PAGE_PATH = "/" + C.page;

const weekHead = TIMES.map(([s, e], i) =>
  `<th>${["1st","2nd","3rd"][i] || (i + 1) + "th"}<br><span style="font-weight:400;opacity:.75">${s}\u2013${e}</span></th>`
).join("\n            ");

// Build the page
document.body.insertAdjacentHTML("afterbegin", `
<div class="wrap">

  <div class="top-bar">
    <a class="back-btn" href="${C.homeUrl}" style="${C.homeUrl ? "" : "visibility:hidden"}" aria-label="Back to college home">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
      Back
    </a>

    <a class="made-by-badge" href="https://unishbaskota.com.np" target="_blank" rel="noopener" aria-label="Made by Unish — visit unishbaskota.com.np">
      <span class="spark">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z"/></svg>
      </span>
      <span class="mb-label">Made by</span>
      <span class="mb-name">Unish</span>
    </a>

    <div class="menu-wrap">
      <button class="hamburger-btn" id="hamburgerBtn" type="button" aria-label="Menu" aria-haspopup="true" aria-expanded="false">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></svg>
      </button>
      <div class="dropdown-menu" id="dropdownMenu">
        <a class="menu-item" id="examRoutineLink" href="https://college.unish.info.np/exam-routine.html?from=${ID}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/><path d="M9 16l2 2 4-4"/></svg>
          <span class="menu-item-text">
            Exam routine
            <span class="menu-item-sub">Countdown &amp; exam schedule</span>
          </span>
        </a>
        <button class="menu-item" id="forceRefreshBtn" type="button">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
          <span class="menu-item-text">
            Refresh from server
            <span class="menu-item-sub">Fetch the latest routine now</span>
          </span>
        </button>
        <button class="menu-item" id="shareSiteBtn" type="button">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4"/><path d="M15.4 6.5l-6.8 4"/></svg>
          <span class="menu-item-text">
            Share website
            <span class="menu-item-sub">Show a QR code to scan</span>
          </span>
        </button>
      </div>
    </div>
  </div>

  <header>
    <div class="header-actions">
      <a class="header-exam-btn" href="https://college.unish.info.np/exam-routine.html?from=${ID}" aria-label="See exam routine">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/><path d="M9 16l2 2 4-4"/></svg>
        Exam routine
      </a>
      <button class="header-share-btn" id="headerShareBtn" type="button" aria-label="Share this website">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4"/><path d="M15.4 6.5l-6.8 4"/></svg>
        Share this website
      </button>
    </div>
    <h1>Class ${C.grade} <em>'${C.section}'</em> Routine</h1>
    <span class="effective-badge">Effective from ${C.effectiveFrom}</span>
  </header>

  <div class="install-banner" id="installBanner">
    <span class="ib-text" id="installBannerText"><b>Save this page</b> to open it instantly, even with no internet.</span>
    <span style="display:flex; gap:8px;">
      <button class="ib-dismiss" id="installDismissBtn" type="button">Not now</button>
      <button class="ib-action" id="installBannerBtn" type="button"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>Offline</button>
    </span>
  </div>

  <div class="view-toggle">
    <button id="dayViewBtn" type="button" class="active-mode">Day-by-day</button>
    <button id="weekViewBtn" type="button">Full week</button>
    <button id="teacherViewBtn" type="button">Teacher report</button>
    <a class="exam-toggle-link" href="https://college.unish.info.np/exam-routine.html?from=${ID}">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18"/><path d="M9 16l2 2 4-4"/></svg>
      Exam routine
    </a>
  </div>

  <!-- ===================== DAY-BY-DAY VIEW ===================== -->
  <div class="day-view">
    <nav class="tabs" id="tabs"></nav>

    <div class="swipe-outer" id="swipeOuter">
      <div class="swipe-track" id="swipeTrack"></div>
    </div>

    <div class="legend">
      <span><i class="dot-green"></i> Happening now</span>
      <span><i class="dot-amber"></i> Practical / Lab</span>
      <span><i class="dot-red"></i> Off period</span>
    </div>
  </div>

  <!-- ===================== FULL WEEK GRID VIEW ===================== -->
  <div class="week-grid" id="weekGrid">
    <div class="week-table-scroll">
      <table class="week" id="weekTable">
        <thead>
          <tr>
            <th>Day</th>
            ${weekHead}
          </tr>
        </thead>
        <tbody id="weekBody"></tbody>
      </table>
    </div>
    <div class="legend">
      <span><i class="dot-amber"></i> Practical / Lab</span>
      <span><i class="dot-red"></i> Off period</span>
    </div>
  </div>

  <!-- ===================== TEACHER REPORT VIEW ===================== -->
  <div class="teacher-grid" id="teacherGrid">
    <div class="teacher-toolbar">
      <h2>Teacher-wise Class Count</h2>
      <input type="text" id="teacherSearch" class="teacher-search" placeholder="Search teacher…" />
    </div>
    <p class="teacher-summary-bar" id="teacherSummary"></p>
    <div class="teacher-cards" id="teacherCards"></div>
  </div>

  <footer>Devi Secondary School, Birtamod-5, Jhapa &middot; Class ${C.grade} &lsquo;${C.section}&rsquo; Routine &middot; Built for quick reference</footer>
</div>

<!-- Persistent floating download/install button (appears after banner is dismissed) -->
<button class="floating-install-btn" id="floatingInstallBtn" type="button" title="Save for offline use" aria-label="Save for offline use">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>
</button>

<div class="refresh-toast" id="refreshToast">Checking for the latest routine…</div>

<div class="modal-backdrop" id="shareModalBackdrop">
  <div class="share-modal">
    <h3>Share this routine</h3>
    <p class="share-sub">Scan the code to open it on another phone</p>
    <div class="qr-box" id="qrBox"><span class="qr-loading">Loading QR…</span></div>
    <button class="download-qr-btn" id="downloadQrBtn" type="button">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>
      Download QR code
    </button>
    <div class="share-url-row">
      <span id="shareUrlText">college.unish.info.np/${C.page}</span>
      <button class="copy-link-btn" id="copyLinkBtn" type="button">Copy</button>
    </div>
    <div class="share-modal-actions">
      <button class="share-native-btn" id="shareNativeBtn" type="button" style="display:none;">Share…</button>
      <button class="share-close-btn" id="shareCloseBtn" type="button">Close</button>
    </div>
  </div>
</div>

<div class="xr-backdrop" id="xrBackdrop" role="dialog" aria-modal="true" aria-labelledby="xrTitle">
  <div class="xr-dialog">
    <h2 id="xrTitle">New exam routine added</h2>
    <p>The Class ${C.grade} Science exam routine is now available.</p>
    <p>Exams begin on <b>2083 Poush 21</b> (Tue, 5 Jan 2027), from <b>6:30 to 9:30 AM</b>.</p>
    <div class="xr-actions">
      <a class="xr-primary" id="xrView" href="https://college.unish.info.np/exam-routine.html?from=${ID}">View routine</a>
      <button class="xr-secondary" id="xrClose" type="button">Close</button>
    </div>
  </div>
</div>
`);

const DAY_KEYS = Object.keys(ROUTINE);
const DAY_SHORT = { Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu", Friday: "Fri" };
const JS_DAY_TO_KEY = { 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday" };

function fullSubjectLabel(code) { return SUBJECT_NAMES[code] || code; }
function parseTimeToMinutes(t) { const [h, m] = t.split(":").map(Number); return h * 60 + m; }

function getCurrentPeriodIndex(dayKey) {
  const now = new Date();
  const todayKey = JS_DAY_TO_KEY[now.getDay()];
  if (todayKey !== dayKey) return -1;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < TIMES.length; i++) {
    const start = parseTimeToMinutes(TIMES[i][0]);
    const end = parseTimeToMinutes(TIMES[i][1]);
    if (nowMin >= start && nowMin < end) return i;
  }
  return -1;
}

function todayKey() { return JS_DAY_TO_KEY[new Date().getDay()] || null; }

// ---------- STATE ----------
const tabsEl = document.getElementById("tabs");
const swipeTrack = document.getElementById("swipeTrack");
const swipeOuter = document.getElementById("swipeOuter");

let activeDayIdx = DAY_KEYS.indexOf(todayKey() || "Monday");
if (activeDayIdx < 0) activeDayIdx = 0;

// ---------- BUILD ALL PAGES ----------
function buildPeriodHTML(dayKey) {
  const periods = ROUTINE[dayKey];
  const activeCount = periods.filter(p => p !== null).length;
  const nowIdx = getCurrentPeriodIndex(dayKey);
  let html = `<div class="day-heading"><h2>${dayKey}</h2><span class="count">${activeCount} period${activeCount === 1 ? "" : "s"}</span></div><div class="periods">`;
  periods.forEach((p, i) => {
    const ordLabel = ["1st","2nd","3rd","4th","5th","6th","7th","8th"][i];
    const [start, end] = TIMES[i];
    let rowClasses = "period-row";
    if (i === nowIdx && p !== null) rowClasses += " is-now";
    if (p === null) rowClasses += " is-off";
    else if (p.type === "practical") rowClasses += " is-practical";
    if (p === null) {
      html += `<div class="${rowClasses}">
        <div class="p-num"><span class="ord">${ordLabel}</span><span class="lbl">Period</span></div>
        <div class="p-main"><div class="p-subject">Off</div><div class="p-teacher">No class scheduled</div></div>
        <div class="p-time">${start} – ${end}</div>
      </div>`;
    } else {
      const tag = p.type === "practical" ? `<span class="tag">Practical</span>` : "";
      const isPractical = p.subject.includes("Practical");
      const displaySubject = isPractical ? p.subject : fullSubjectLabel(p.subject);
      html += `<div class="${rowClasses}">
        <div class="p-num"><span class="ord">${ordLabel}</span><span class="lbl">Period</span></div>
        <div class="p-main"><div class="p-subject">${displaySubject} ${tag}</div><div class="p-teacher"><b>Teacher:</b> ${p.teacher}</div></div>
        <div class="p-time">${start} – ${end}</div>
      </div>`;
    }
  });
  html += "</div>";
  return html;
}

function buildAllPages() {
  swipeTrack.innerHTML = "";
  DAY_KEYS.forEach(day => {
    const page = document.createElement("div");
    page.className = "swipe-page";
    page.innerHTML = buildPeriodHTML(day);
    swipeTrack.appendChild(page);
  });
}

function goToDay(idx, animate) {
  if (idx < 0 || idx >= DAY_KEYS.length) return;
  activeDayIdx = idx;
  if (animate === false) {
    swipeTrack.classList.add("no-transition");
    swipeTrack.style.transform = `translateX(-${idx * 100}%)`;
    swipeTrack.offsetHeight; // force reflow
    swipeTrack.classList.remove("no-transition");
  } else {
    swipeTrack.style.transform = `translateX(-${idx * 100}%)`;
  }
  renderTabs();
}

// ---------- RENDER TABS ----------
function renderTabs() {
  tabsEl.innerHTML = "";
  const tk = todayKey();
  DAY_KEYS.forEach((day, idx) => {
    const btn = document.createElement("button");
    btn.className = "tab" + (idx === activeDayIdx ? " active" : "") + (day === tk ? " is-today" : "");
    btn.innerHTML = `<span class="full">${day}</span><span class="short">${DAY_SHORT[day]}</span><span class="today-dot"></span>`;
    btn.addEventListener("click", () => goToDay(idx));
    tabsEl.appendChild(btn);
  });
}

buildAllPages();
goToDay(activeDayIdx, false);

// ---------- SWIPE GESTURE ----------
let touchStartX = 0, touchStartY = 0, touchDeltaX = 0, isDragging = false, lockAxis = null;
const SWIPE_THRESHOLD = 50;
const DIRECTION_LOCK = 10;

swipeOuter.addEventListener("touchstart", (e) => {
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
  touchDeltaX = 0;
  isDragging = false;
  lockAxis = null;
}, { passive: true });

swipeOuter.addEventListener("touchmove", (e) => {
  const dx = e.touches[0].clientX - touchStartX;
  const dy = e.touches[0].clientY - touchStartY;
  if (lockAxis === null) {
    if (Math.abs(dx) > DIRECTION_LOCK || Math.abs(dy) > DIRECTION_LOCK) {
      lockAxis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
  }
  if (lockAxis === "x") {
    e.preventDefault();
    isDragging = true;
    touchDeltaX = dx;
    swipeTrack.classList.add("no-transition");
    swipeTrack.style.transform = `translateX(calc(${-activeDayIdx * 100}% + ${touchDeltaX}px))`;
  }
}, { passive: false });

swipeOuter.addEventListener("touchend", () => {
  swipeTrack.classList.remove("no-transition");
  if (!isDragging) return;
  if (touchDeltaX < -SWIPE_THRESHOLD && activeDayIdx < DAY_KEYS.length - 1) {
    goToDay(activeDayIdx + 1);
  } else if (touchDeltaX > SWIPE_THRESHOLD && activeDayIdx > 0) {
    goToDay(activeDayIdx - 1);
  } else {
    goToDay(activeDayIdx);
  }
  isDragging = false;
  touchDeltaX = 0;
}, { passive: true });

// live update every 30s
setInterval(() => {
  buildAllPages();
  swipeTrack.style.transform = `translateX(-${activeDayIdx * 100}%)`;
}, 30000);

// ---------- WEEK TABLE ----------
const weekBodyEl = document.getElementById("weekBody");
function renderWeekTable() {
  weekBodyEl.innerHTML = "";
  const tk = todayKey();
  DAY_KEYS.forEach(day => {
    const tr = document.createElement("tr");
    if (day === tk) tr.className = "today-row";
    let cells = `<th>${day}</th>`;
    ROUTINE[day].forEach(p => {
      if (p === null) {
        cells += `<td class="off">Off</td>`;
      } else {
        const cls = p.type === "practical" ? "practical" : "";
        cells += `<td class="${cls}"><span class="wk-subj">${p.subject}</span><span class="wk-teach">${p.teacher}</span></td>`;
      }
    });
    tr.innerHTML = cells;
    weekBodyEl.appendChild(tr);
  });
}
renderWeekTable();

// ---------- TEACHER REPORT ----------
// Builds a map: teacherName -> [{day, period(1-based), subject}]
function buildTeacherMap() {
  const map = {};
  DAY_KEYS.forEach(day => {
    ROUTINE[day].forEach((p, i) => {
      if (!p) return;
      // teacher field may contain multiple comma-separated teachers (practicals)
      const teachers = p.teacher.split(",").map(t => t.trim()).filter(Boolean);
      const isPractical = p.subject.includes("Practical");
      const subjLabel = isPractical ? p.subject : fullSubjectLabel(p.subject);
      teachers.forEach(t => {
        if (!map[t]) map[t] = [];
        map[t].push({ day, period: i + 1, subject: subjLabel, type: p.type, time: TIMES[i] });
      });
    });
  });
  return map;
}

const TEACHER_MAP = buildTeacherMap();
const teacherCardsEl = document.getElementById("teacherCards");
const teacherSummaryEl = document.getElementById("teacherSummary");
const teacherSearchEl = document.getElementById("teacherSearch");

function renderTeacherReport(filter) {
  const names = Object.keys(TEACHER_MAP).sort((a, b) => TEACHER_MAP[b].length - TEACHER_MAP[a].length);
  const q = (filter || "").trim().toLowerCase();
  const filtered = q ? names.filter(n => n.toLowerCase().includes(q)) : names;

  teacherSummaryEl.textContent = `${names.length} teacher${names.length === 1 ? "" : "s"} · ${Object.values(TEACHER_MAP).reduce((a, arr) => a + arr.length, 0)} total period-slots across the week`;

  teacherCardsEl.innerHTML = "";
  if (filtered.length === 0) {
    teacherCardsEl.innerHTML = `<p style="color:var(--ink-soft); font-size:13px;">No teacher matches “${filter}”.</p>`;
    return;
  }

  filtered.forEach(name => {
    const entries = TEACHER_MAP[name].slice().sort((a, b) => {
      const di = DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day);
      return di !== 0 ? di : a.period - b.period;
    });
    const card = document.createElement("div");
    card.className = "teacher-card";
    const rows = entries.map(e => {
      const ord = ["1st","2nd","3rd","4th","5th","6th","7th","8th"][e.period - 1];
      const rowCls = "t-row" + (e.type === "practical" ? " is-practical" : "");
      return `<div class="${rowCls}">
        <span class="t-subj">${e.subject}</span>
        <span class="t-when">${DAY_SHORT[e.day]} · ${ord} · ${e.time[0]}–${e.time[1]}</span>
      </div>`;
    }).join("");
    card.innerHTML = `
      <div class="t-head">
        <span class="t-name">${name}</span>
        <span class="t-count">${entries.length} class${entries.length === 1 ? "" : "es"}</span>
      </div>
      <div class="t-list">${rows}</div>
    `;
    teacherCardsEl.appendChild(card);
  });
}

renderTeacherReport("");
teacherSearchEl.addEventListener("input", (e) => renderTeacherReport(e.target.value));

// ---------- VIEW TOGGLE (3-way) ----------
const dayViewBtn = document.getElementById("dayViewBtn");
const weekViewBtn = document.getElementById("weekViewBtn");
const teacherViewBtn = document.getElementById("teacherViewBtn");
const weekGridEl = document.getElementById("weekGrid");
const teacherGridEl = document.getElementById("teacherGrid");

function setMode(mode) {
  document.body.classList.remove("list-mode", "grid-mode", "teacher-mode");
  weekGridEl.classList.remove("show");
  teacherGridEl.classList.remove("show");
  [dayViewBtn, weekViewBtn, teacherViewBtn].forEach(b => b.classList.remove("active-mode"));

  if (mode === "day") {
    document.body.classList.add("list-mode");
    dayViewBtn.classList.add("active-mode");
  } else if (mode === "week") {
    document.body.classList.add("grid-mode");
    weekGridEl.classList.add("show");
    weekViewBtn.classList.add("active-mode");
  } else if (mode === "teacher") {
    document.body.classList.add("teacher-mode");
    teacherGridEl.classList.add("show");
    teacherViewBtn.classList.add("active-mode");
  }
}

dayViewBtn.addEventListener("click", () => setMode("day"));
weekViewBtn.addEventListener("click", () => setMode("week"));
teacherViewBtn.addEventListener("click", () => setMode("teacher"));

setMode("day");

// Remember this section, so the home page can open it directly next time
try { localStorage.setItem("routineClass", ID); } catch (e) {}

// ---------- HAMBURGER MENU ----------
const hamburgerBtn = document.getElementById("hamburgerBtn");
const dropdownMenu = document.getElementById("dropdownMenu");
const forceRefreshBtn = document.getElementById("forceRefreshBtn");
const refreshToast = document.getElementById("refreshToast");

function closeMenu() {
  dropdownMenu.classList.remove("open");
  hamburgerBtn.setAttribute("aria-expanded", "false");
}
function toggleMenu() {
  const isOpen = dropdownMenu.classList.toggle("open");
  hamburgerBtn.setAttribute("aria-expanded", String(isOpen));
}

hamburgerBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleMenu();
});
document.addEventListener("click", (e) => {
  if (!dropdownMenu.contains(e.target) && e.target !== hamburgerBtn) closeMenu();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenu();
});

// ---------- SHARE / QR MODAL ----------
const SHARE_URL = "https://college.unish.info.np/" + C.page;
const shareSiteBtn = document.getElementById("shareSiteBtn");
const shareModalBackdrop = document.getElementById("shareModalBackdrop");
const shareCloseBtn = document.getElementById("shareCloseBtn");
const shareNativeBtn = document.getElementById("shareNativeBtn");
const copyLinkBtn = document.getElementById("copyLinkBtn");
const qrBox = document.getElementById("qrBox");
const downloadQrBtn = document.getElementById("downloadQrBtn");
let qrLoaded = false;

function qrImageUrl(size) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(SHARE_URL)}`;
}

function loadQrCode() {
  if (qrLoaded) return;
  qrLoaded = true;
  const src = qrImageUrl(200);
  const img = new Image();
  img.alt = "QR code that opens the class routine";
  img.onload = () => {
    qrBox.innerHTML = "";
    qrBox.appendChild(img);
  };
  img.onerror = () => {
    qrBox.innerHTML = `<span class="qr-loading">Couldn't load QR — check your connection</span>`;
    qrLoaded = false;
  };
  img.src = src;
}

// Downloads the QR as an actual PNG file (higher-res than the on-screen
// preview). Tries a proper file download first; if the QR service
// doesn't allow cross-origin blob access, falls back to opening the
// image in a new tab so the person can long-press/right-click to save it.
downloadQrBtn.addEventListener("click", async () => {
  downloadQrBtn.classList.add("is-saving");
  downloadQrBtn.disabled = true;
  const hqUrl = qrImageUrl(600);
  try {
    const res = await fetch(hqUrl, { mode: "cors" });
    if (!res.ok) throw new Error("QR fetch failed");
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = `class-${ID}-routine-qr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  } catch (err) {
    // Fallback: open the QR image directly so the person can save it manually
    window.open(hqUrl, "_blank");
  } finally {
    downloadQrBtn.classList.remove("is-saving");
    downloadQrBtn.disabled = false;
  }
});

function openShareModal() {
  closeMenu();
  shareModalBackdrop.classList.add("show");
  requestAnimationFrame(() => shareModalBackdrop.classList.add("in"));
  loadQrCode();
  if (navigator.share) shareNativeBtn.style.display = "block";
}
function closeShareModal() {
  shareModalBackdrop.classList.remove("in");
  setTimeout(() => shareModalBackdrop.classList.remove("show"), 180);
}

shareSiteBtn.addEventListener("click", openShareModal);
const headerShareBtn = document.getElementById("headerShareBtn");
if (headerShareBtn) headerShareBtn.addEventListener("click", openShareModal);
shareCloseBtn.addEventListener("click", closeShareModal);
shareModalBackdrop.addEventListener("click", (e) => {
  if (e.target === shareModalBackdrop) closeShareModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && shareModalBackdrop.classList.contains("show")) closeShareModal();
});

copyLinkBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(SHARE_URL);
    copyLinkBtn.textContent = "Copied!";
    copyLinkBtn.classList.add("copied");
    setTimeout(() => {
      copyLinkBtn.textContent = "Copy";
      copyLinkBtn.classList.remove("copied");
    }, 1600);
  } catch (e) {
    // Clipboard API unavailable — select the text as a fallback
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("shareUrlText"));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
});

shareNativeBtn.addEventListener("click", async () => {
  try {
    await navigator.share({
      title: `Class ${C.grade} '${C.section}' Routine`,
      text: `Here's the Class ${C.grade} '${C.section}' weekly routine:`,
      url: SHARE_URL,
    });
  } catch (e) {
    // user cancelled or share failed silently — no action needed
  }
});

let toastTimer = null;
function showToast(text) {
  refreshToast.textContent = text;
  refreshToast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => refreshToast.classList.remove("show"), 2600);
}

// "Refresh from server": actually asks the network for the latest
// routine.html right now (bypassing any cache) instead of just
// re-showing whatever is already saved locally.
forceRefreshBtn.addEventListener("click", async () => {
  closeMenu();
  forceRefreshBtn.classList.add("is-refreshing");
  showToast("Checking for the latest routine…");

  try {
    // 1. Tell the service worker (if any) to check for a newer version
    //    of itself right away.
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration(PAGE_PATH);
      if (reg) await reg.update().catch(() => {});
    }
    // 2. Directly ask the server for a fresh copy, completely bypassing
    //    the HTTP cache, so we know right now whether anything changed.
    const freshUrl = window.location.pathname + "?refresh=" + Date.now();
    await fetch(freshUrl, { cache: "no-store" });
  } catch (err) {
    console.warn("Refresh check failed, reloading anyway:", err);
  } finally {
    // 3. Reload the page using that same cache-busted URL so the browser
    //    is forced to render the fresh copy rather than a saved one.
    window.location.href = window.location.pathname + "?refresh=" + Date.now();
  }
});

// ---------- PWA: register service worker + auto-update handling ----------
// Scoped to just this page ("/routine.html") so it never intercepts
// requests for index.html, notes.html, or books.html on this site.
//
// IMPORTANT: this logic makes sure that when you update the routine and
// re-upload routine.html + routine-sw.js, visitors get the new version
// automatically within seconds — instead of being stuck on an old cached
// copy until they manually clear their browser data.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/routine-sw.js", { scope: PAGE_PATH, updateViaCache: "none" })
      .then((reg) => {
        // Check the server for a newer service-worker file right away,
        // and again periodically while the page stays open.
        reg.update().catch(() => {});
        setInterval(() => reg.update().catch(() => {}), 60 * 1000); // every 60s

        function activateAndReload(worker) {
          // Ask the waiting worker to take over immediately.
          worker.postMessage({ type: "SKIP_WAITING" });
        }

        // A new worker was found and finished installing while an old
        // one is still controlling the page — activate it right away.
        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              activateAndReload(newWorker);
            }
          });
        });

        // If a worker is already sitting there "waiting" (e.g. this tab
        // was open when the update was found), activate it too.
        if (reg.waiting) activateAndReload(reg.waiting);
      })
      .catch((err) => {
        console.warn("Service worker registration failed:", err);
      });

    // Once the new worker takes control, reload once so the page and
    // all its assets are re-fetched fresh — this is the moment the
    // visitor actually sees the updated routine.
    let hasReloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hasReloaded) return;
      hasReloaded = true;
      window.location.reload();
    });
  });
}

// ---------- PWA: install banner + persistent floating button ----------
const installBanner = document.getElementById("installBanner");
const installBannerBtn = document.getElementById("installBannerBtn");
const installDismissBtn = document.getElementById("installDismissBtn");
const installBannerText = document.getElementById("installBannerText");
const floatingInstallBtn = document.getElementById("floatingInstallBtn");

const DISMISS_KEY = `routine${ID}_install_dismissed`;
let deferredPrompt = null;

// Capture the real install prompt as soon as the browser offers it —
// registered unconditionally (not just while the banner is open) so it's
// ready whether the person clicks the banner button or the floating button.
if (!isIOS()) {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true; // iOS Safari flag
}
function isIOS() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}
function wasDismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch (e) { return false; }
}
function setDismissed() {
  try { localStorage.setItem(DISMISS_KEY, "1"); } catch (e) {}
}

function showBanner() {
  installBanner.classList.add("show");
  floatingInstallBtn.classList.remove("show");

  if (isIOS()) {
    // iOS never fires beforeinstallprompt — show manual instructions instead
    installBannerText.innerHTML = "<b>Save this page:</b> tap the Share icon in Safari, then \"Add to Home Screen\".";
    installBannerBtn.style.display = "none";
  }
}

function showFloatingButton() {
  installBanner.classList.remove("show");
  floatingInstallBtn.classList.add("show");
}

// Animates the banner dismissing (fade + slide up) while the floating
// button flies in from the exact spot the banner's button was sitting,
// then eases into its resting corner with a little bounce.
function dismissBannerWithFlight() {
  const startEl = installBannerBtn.offsetParent ? installBannerBtn : installDismissBtn;
  const startRect = startEl.getBoundingClientRect();

  // Fade/slide the banner out
  installBanner.classList.add("dismissing");
  setTimeout(() => {
    installBanner.classList.remove("show", "dismissing");
  }, 300);

  // Reveal the floating button, but first pin it to the banner's position
  floatingInstallBtn.classList.add("show");
  const endRect = floatingInstallBtn.getBoundingClientRect();
  const dx = (startRect.left + startRect.width / 2) - (endRect.left + endRect.width / 2);
  const dy = (startRect.top + startRect.height / 2) - (endRect.top + endRect.height / 2);

  floatingInstallBtn.style.transition = "none";
  floatingInstallBtn.style.transform = `translate(${dx}px, ${dy}px) scale(0.55)`;
  floatingInstallBtn.style.opacity = "0";

  // force reflow so the browser registers the start state before animating
  floatingInstallBtn.offsetHeight;

  requestAnimationFrame(() => {
    floatingInstallBtn.style.transition = "transform .55s cubic-bezier(.34,1.56,.64,1), opacity .35s ease";
    floatingInstallBtn.style.transform = "translate(0, 0) scale(1)";
    floatingInstallBtn.style.opacity = "1";
  });

  floatingInstallBtn.addEventListener("transitionend", function cleanup() {
    floatingInstallBtn.style.transition = "";
    floatingInstallBtn.removeEventListener("transitionend", cleanup);
  });
}

if (!isStandalone()) {
  if (wasDismissed()) {
    // Previously dismissed — keep just the small persistent button around
    showFloatingButton();
  } else {
    // First time (or not yet dismissed) — show the full banner
    showBanner();
  }
}

installBannerBtn.addEventListener("click", async () => {
  if (deferredPrompt) {
    installBanner.classList.remove("show");
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
  } else {
    // Prompt event hasn't fired yet (or browser doesn't support it) — show manual steps
    installBannerText.innerHTML = "<b>Save this page:</b> open the browser menu (⋮) and choose \"Add to Home Screen\" or \"Install app\".";
    installBannerBtn.style.display = "none";
  }
});

installDismissBtn.addEventListener("click", () => {
  setDismissed();
  dismissBannerWithFlight();
});

floatingInstallBtn.addEventListener("click", async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
  } else {
    // Re-open the banner so the person can see install instructions again
    showBanner();
  }
});

window.addEventListener("appinstalled", () => {
  installBanner.classList.remove("show");
  floatingInstallBtn.classList.remove("show");
});

// ---------- ONE-TIME EXAM ROUTINE POPUP ----------
(function () {
  var KEY = "examRoutineAlertSeen_v2";
  var backdrop = document.getElementById("xrBackdrop");
  var closeBtn = document.getElementById("xrClose");
  var viewLink = document.getElementById("xrView");
  var seen;
  try { seen = localStorage.getItem(KEY) === "1"; } catch (e) { return; } // no storage: never nag
  if (seen) return;

  // Only mark as seen when the person actually dismisses it. The page can
  // auto-reload after a service-worker update, and it must survive that.
  function close() {
    try { localStorage.setItem(KEY, "1"); } catch (e) {}
    backdrop.classList.remove("show");
    document.removeEventListener("keydown", onKey);
  }
  function onKey(e) { if (e.key === "Escape") close(); }

  backdrop.classList.add("show");
  closeBtn.focus();
  closeBtn.addEventListener("click", close);
  viewLink.addEventListener("click", function () {
    try { localStorage.setItem(KEY, "1"); } catch (e) {}
  });
  backdrop.addEventListener("click", function (e) { if (e.target === backdrop) close(); });
  document.addEventListener("keydown", onKey);
})();
