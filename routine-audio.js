/*
 * routine-audio.js: the floating music player for routine.html
 *
 * What it does
 *   - plays YouTube links and music files uploaded from the person's device
 *   - keeps the playlist on the device (localStorage) and the uploaded files in IndexedDB
 *   - adds a "Background play" switch to the page's menu (off by default)
 *
 * It is self-contained: it injects its own styles, markup and menu item, so routine.html
 * only needs   <script src="routine-audio.js" defer></script>
 */
(() => {
  if (window.__routineAudioLoaded) return;
  window.__routineAudioLoaded = true;

  const CSS = `
  #island{--ease:cubic-bezier(.2,.9,.25,1.03);position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));
    width:216px;height:50px;transform:translateX(-50%);border-radius:25px;background:#000;color:#fff;overflow:hidden;
    cursor:pointer;z-index:55;contain:layout style;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
    font-family:-apple-system,"SF Pro Display",system-ui,sans-serif;
    box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),0 14px 34px rgba(0,0,0,.45);
    transition:width .3s var(--ease),height .3s var(--ease),border-radius .3s var(--ease),box-shadow .4s,transform .2s;
    animation:isRise .6s var(--ease) backwards}
  @keyframes isRise{from{transform:translateX(-50%) translateY(90px) scale(.5);opacity:0}}
  #island:active{transform:translateX(-50%) scale(.965)}
  #island:focus-visible{outline:3px solid #4ade80;outline-offset:3px}
  #island.open{width:min(92vw,372px);height:206px;border-radius:40px;cursor:default}
  #island.open.editing{height:min(var(--edit-h,472px),calc(100vh - 40px));height:min(var(--edit-h,472px),calc(100dvh - 40px))}
  #island.audible{box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),0 10px 44px rgba(52,211,153,.45),0 14px 34px rgba(0,0,0,.4)}

  /* visualizer: a soft background layer behind everything (only moves while sound is really playing) */
  #island .viz{position:absolute;left:0;right:0;bottom:0;height:min(100%,170px);display:flex;align-items:flex-end;gap:3px;
    padding:0 12px;pointer-events:none;opacity:.5;transition:opacity .4s}
  #island .viz i{flex:1;height:100%;border-radius:3px 3px 0 0;transform-origin:50% 100%;transform:scaleY(.03);will-change:transform;
    background:linear-gradient(to top,rgba(52,211,153,.8),rgba(52,211,153,.08))}
  #island.editing .viz{opacity:.12}

  #island .art{position:absolute;left:10px;top:10px;width:30px;height:30px;border-radius:9px;overflow:hidden;
    background:linear-gradient(135deg,#34d399,#16a34a 60%,#0f766e);display:grid;place-items:center;font-size:14px;
    transition:left .3s var(--ease),top .3s var(--ease),width .3s var(--ease),height .3s var(--ease),border-radius .3s var(--ease),transform .3s var(--ease)}
  #island .art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.35)}
  #island.open .art{left:20px;top:20px;width:58px;height:58px;border-radius:16px;font-size:24px}
  #island.open:not(.audible) .art{transform:scale(.86)}

  #island .label{position:absolute;left:50px;top:0;line-height:50px;font-size:13px;font-weight:600;color:#d1d1d6;transition:opacity .12s}
  #island.open .label{opacity:0}

  /* expanded-only content: hidden and unfocusable while collapsed */
  #island .h{opacity:0;transform:scale(.92);pointer-events:none;visibility:hidden;
    transition:opacity .12s,transform .18s,visibility 0s .18s}
  #island.open .h{opacity:1;transform:none;pointer-events:auto;visibility:visible;
    transition:opacity .2s .05s,transform .3s .05s var(--ease),visibility 0s}
  #island .info{position:absolute;left:92px;right:24px;top:30px}
  #island .info b{display:block;font-size:17px;font-weight:600;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #island .info span{display:block;font-size:14px;color:#8e8e93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #island .prog{position:absolute;left:22px;right:22px;top:100px}

  /* seek bar: tall touch area, draggable, with a handle */
  #island .seek{position:relative;height:32px;margin:-13px 0 -13px;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
  #island .rail{position:absolute;left:0;right:0;top:13px;height:6px;border-radius:3px;background:rgba(255,255,255,.22);overflow:hidden;
    transition:height .18s,top .18s}
  #island .fill{height:100%;width:0;background:#fff;border-radius:3px}
  #island .knob{position:absolute;top:16px;left:0;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#fff;
    box-shadow:0 1px 5px rgba(0,0,0,.55);transition:transform .15s}
  #island .seek.drag .rail{top:11px;height:10px}
  #island .seek.drag .knob{transform:scale(1.4)}
  #island .seek:focus-visible{outline:none}
  #island .seek:focus-visible .rail{outline:2px solid #4ade80;outline-offset:3px}
  #island .times{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;margin-top:3px;
    font-size:11px;font-weight:500;color:#8e8e93;font-variant-numeric:tabular-nums}

  #island .ctrls{position:absolute;left:0;right:0;top:138px;height:48px;display:flex;justify-content:center;align-items:center;gap:32px}
  #island button{background:none;border:0;color:#fff;padding:0;font:inherit;cursor:pointer;display:grid;place-items:center;
    touch-action:manipulation;transition:transform .2s var(--ease),opacity .2s}
  #island button:active{transform:scale(.82);opacity:.7}
  #island button:focus-visible{outline:2px solid #4ade80;outline-offset:3px;border-radius:12px}
  #island .skip svg{width:30px;height:30px}
  #island .pp{width:48px;height:48px;position:relative}
  #island .pp svg{position:absolute;width:44px;height:44px;transition:opacity .15s,transform .25s var(--ease)}
  #island .pp .pa{opacity:0;transform:scale(.4) rotate(-45deg)}
  #island.playing .pp .pl{opacity:0;transform:scale(.4) rotate(45deg)}
  #island.playing .pp .pa{opacity:1;transform:none}

  /* songs button (centre of the time row) and previous / next song */
  #island .listbtn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 13px 0 8px;border-radius:14px;
    background:rgba(255,255,255,.14);font-size:12.5px;font-weight:600;color:#fff}
  #island .listbtn svg{width:18px;height:18px;transition:transform .25s var(--ease)}
  #island.editing .listbtn{background:#22a566;color:#04210f}
  #island.editing .listbtn svg{transform:rotate(45deg)}
  #island .mini{position:absolute;top:145px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.12)}
  #island .mini svg{width:16px;height:16px}
  #island #isPrev{left:22px}
  #island #isNext{right:22px}
  #island #isNext svg{transform:scaleX(-1)}
  #island:not(.multi) .mini{display:none}

  /* songs panel */
  #island .editor{position:absolute;left:22px;right:22px;top:204px;bottom:16px;display:flex;flex-direction:column;
    opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s,visibility 0s .12s}
  #island.open.editing .editor{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .2s .1s,visibility 0s}
  #island .row{display:flex;gap:8px;flex:none}
  #island #isInput{flex:1;min-width:0;height:40px;border:0;border-radius:12px;padding:0 12px;background:rgba(255,255,255,.12);
    color:#fff;font:inherit;font-size:16px;-webkit-user-select:text;user-select:text}
  #island #isInput::placeholder{color:#8e8e93}
  #island #isInput:focus-visible{outline:2px solid #4ade80;outline-offset:1px}
  #island .upload{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.12);flex:none}
  #island .upload svg{width:19px;height:19px}
  #island .upload[disabled]{opacity:.4;pointer-events:none}
  #island .save{height:40px;padding:0 16px;border-radius:12px;background:#22a566;color:#04210f;font-size:15px;font-weight:700}
  #island .msg{flex:none;margin-top:7px;font-size:12px;line-height:16px;color:#8e8e93}
  #island .msg.bad{color:#fbbf24}
  #island .list{flex:1;min-height:0;margin-top:8px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;
    display:flex;flex-direction:column;gap:6px;scrollbar-width:none}
  #island .list::-webkit-scrollbar{display:none}
  #island .item{flex:none;display:flex;align-items:center;border-radius:12px;background:rgba(255,255,255,.07)}
  #island .item.cur{background:rgba(52,211,153,.16)}
  #island .item.gone .nm .t{color:#8e8e93;text-decoration:line-through}
  #island .pick{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:6px 4px 6px 6px;text-align:left;border-radius:12px}
  #island .pick img,#island .pick .thumb{width:38px;height:38px;border-radius:8px;object-fit:cover;background:#222;flex:none}
  #island .pick .thumb{display:grid;place-items:center;font-size:17px;background:linear-gradient(135deg,#34d399,#16a34a 60%,#0f766e)}
  #island .pick .nm{flex:1;min-width:0}
  #island .pick .t{display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #island .pick .s{display:block;font-size:11px;color:#8e8e93;margin-top:1px}
  #island .item.cur .t{color:#7ff0b4}
  #island .rm{width:36px;height:36px;margin-right:4px;border-radius:50%;flex:none;color:#8e8e93}
  #island .rm svg{width:16px;height:16px}
  #island .none{margin:4px 2px;font-size:13px;color:#8e8e93}

  #island iframe{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0}
  #island #isFile{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}

  /* keep page content and the existing toast clear of the player */
  .isl-spacer{height:calc(84px + env(safe-area-inset-bottom,0px))}
  .refresh-toast{bottom:calc(82px + env(safe-area-inset-bottom,0px))}

  /* Background play switch (in the page menu) */
  .bg-switch{margin-left:auto;flex-shrink:0;width:34px;height:20px;border-radius:10px;position:relative;
    background:var(--rule,#D9CFB8);transition:background .2s}
  .bg-switch::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;
    background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .2s}
  #bgPlayBtn[aria-checked="true"] .bg-switch{background:var(--green,#2F6F4E)}
  #bgPlayBtn[aria-checked="true"] .bg-switch::after{transform:translateX(14px)}

  @media (prefers-reduced-motion:reduce){
    .bg-switch, .bg-switch::after{transition-duration:.01s !important}
    #island, #island *{transition-duration:.01s !important;transition-delay:0s !important;animation:none !important}
  }
  @media print{ #island, .isl-spacer{display:none !important} }
`;

  const MARKUP = `
<div class="isl-spacer" aria-hidden="true"></div>
<div id="island" role="button" tabindex="0" aria-label="Open music player" aria-expanded="false">
  <div class="viz" id="isViz" aria-hidden="true"></div>
  <div class="art" id="isArt">♪</div>
  <div class="label">Tap to open</div>
  <div class="info h"><b id="isTitle">Loading…</b><span id="isSub">Paused</span></div>
  <div class="prog h">
    <div class="seek" id="isTrack" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="0:00">
      <div class="rail"><div class="fill" id="isFill"></div></div>
      <div class="knob" id="isKnob"></div>
    </div>
    <div class="times">
      <span id="isCur">0:00</span>
      <button class="listbtn" id="isList" type="button" aria-label="Add music or manage songs" aria-expanded="false">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 7.5v9M7.5 12h9"/></svg>
        <span id="isCount">Add music</span>
      </button>
      <span id="isDur">0:00</span>
    </div>
  </div>
  <div class="ctrls h">
    <button class="skip" id="isBack" type="button" aria-label="Back 10 seconds"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16" font-size="7" font-weight="700" text-anchor="middle">10</text></svg></button>
    <button class="pp" id="isPP" type="button" aria-label="Play">
      <svg class="pl" viewBox="0 0 24 24" fill="#fff"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.5-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z"/></svg>
      <svg class="pa" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>
    </button>
    <button class="skip" id="isFwd" type="button" aria-label="Forward 10 seconds"><svg viewBox="0 0 24 24" fill="#fff"><path transform="translate(24 0) scale(-1 1)" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16" font-size="7" font-weight="700" text-anchor="middle">10</text></svg></button>
  </div>
  <button class="mini h" id="isPrev" type="button" aria-label="Previous song"><svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="5" width="2.6" height="14" rx="1.1"/><path d="M19 6.2v11.6a.9.9 0 0 1-1.4.8l-8.1-5.8a.9.9 0 0 1 0-1.6l8.1-5.8a.9.9 0 0 1 1.4.8z"/></svg></button>
  <button class="mini h" id="isNext" type="button" aria-label="Next song"><svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="5" width="2.6" height="14" rx="1.1"/><path d="M19 6.2v11.6a.9.9 0 0 1-1.4.8l-8.1-5.8a.9.9 0 0 1 0-1.6l8.1-5.8a.9.9 0 0 1 1.4.8z"/></svg></button>
  <div class="editor" id="isEditor">
    <div class="row">
      <input id="isInput" type="url" inputmode="url" placeholder="Paste a YouTube link" aria-label="YouTube link" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="upload" id="isUpload" type="button" aria-label="Upload music from this device" title="Upload music from this device"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg></button>
      <button class="save" id="isSave" type="button">Add</button>
    </div>
    <div class="msg" id="isMsg" role="status"></div>
    <div class="list" id="isItems" role="list"></div>
    <input id="isFile" type="file" multiple accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.weba,.webm,.mp4" tabindex="-1" aria-hidden="true">
  </div>
  <iframe id="isFrame" allow="autoplay; encrypted-media" title="Music player" tabindex="-1" aria-hidden="true"></iframe>
</div>
`;

  const MENU_ITEM = `
        <button class="menu-item" id="bgPlayBtn" type="button" role="switch" aria-checked="false">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1v-5h1a2 2 0 0 1 2 2z"/><path d="M3 15a2 2 0 0 0 2 2h1v-5H5a2 2 0 0 0-2 2z"/></svg>
          <span class="menu-item-text">
            Background play
            <span class="menu-item-sub" id="bgPlaySub">Off: stops when you leave</span>
          </span>
          <span class="bg-switch" aria-hidden="true"></span>
        </button>
`;

  function mount() {
    const style = document.createElement("style");
    style.id = "routineAudioStyle";
    style.textContent = CSS;
    document.head.appendChild(style);

    document.body.insertAdjacentHTML("beforeend", MARKUP);

    const menu = document.getElementById("dropdownMenu");
    if (menu && !document.getElementById("bgPlayBtn")) menu.insertAdjacentHTML("beforeend", MENU_ITEM);

    start();
  }

  function start() {

    const DEFAULT_ID = "qHYuPp2gGLQ";           // the built-in first song
    const MAX_SONGS = 15;
    const STORE = "routineIslandPlaylist_v1";
    const OLD_STORE = "routineIslandSong_v1";   // earlier single-song version
    const BG_KEY = "routineIslandBg_v1";
    const HINT = "Paste a YouTube link or upload music from your device. Up to " + MAX_SONGS + " songs.";
    const ID_RE = /^[\w-]{11}$/, FILE_RE = /^f_[a-z0-9]{6,40}$/;
    const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|webm|mp4)$/i;

    const $ = id => document.getElementById(id);
    const island = $("island"), frame = $("isFrame"), titleEl = $("isTitle"), subEl = $("isSub");
    const msgEl = $("isMsg"), input = $("isInput"), art = $("isArt"), listEl = $("isItems");
    const seek = $("isTrack"), fillEl = $("isFill"), knob = $("isKnob"), fileInput = $("isFile");
    const vizEl = $("isViz");
    for (let k = 0; k < 32; k++) vizEl.appendChild(document.createElement("i"));
    const bars = [...vizEl.children];

    // ---- state ----
    let playing = false;      // the button shows "pause" (the person asked for play)
    let audible = false;      // sound is really coming out right now
    let wantPlay = false, confirmed = false, editing = false;
    let dur = 0, cur = 0, scrubbing = false, scrubT = 0;
    let loaded = false, ready = false;                   // YouTube player
    let handshake = null, kick = null, watchdog = null, lastEnd = 0, errorSkips = 0;
    let note = "";                                       // one-off status text, e.g. an error
    const audio = new Audio();                           // player for uploaded files
    audio.preload = "auto";
    let fileActive = false, fileReady = false, fileLoading = false, fileUrl = null, fileToken = 0;
    const missingIds = new Set();

    // ---- saved playlist (stored on this device) ----
    let songs = [], index = 0;
    const validSong = x => x && (x.k === "file" ? FILE_RE.test(x.id) : ID_RE.test(x.id));
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || "null");
      if (s && Array.isArray(s.songs)) {
        songs = s.songs.filter(validSong).slice(0, MAX_SONGS).map(x => x.k === "file"
          ? { k: "file", id: x.id, title: String(x.title || ""), size: +x.size || 0 }
          : { k: "yt", id: x.id, title: String(x.title || "") });
        index = Math.min(Math.max(parseInt(s.index, 10) || 0, 0), Math.max(songs.length - 1, 0));
      } else {
        const o = JSON.parse(localStorage.getItem(OLD_STORE) || "null");
        songs = [{ k: "yt", id: o && ID_RE.test(o.id) ? o.id : DEFAULT_ID, title: o ? String(o.title || "") : "" }];
      }
    } catch (e) { songs = [{ k: "yt", id: DEFAULT_ID, title: "" }]; }
    const persist = () => { try { localStorage.setItem(STORE, JSON.stringify({ songs, index })); } catch (e) {} };
    const current = () => songs[index];
    const isFile = () => !!current() && current().k === "file";

    // ---- saved music files (IndexedDB keeps them after the app is closed) ----
    let dbp = null;
    function db() {
      if (dbp) return dbp;
      dbp = new Promise((res, rej) => {
        if (!("indexedDB" in window)) { rej(new Error("no indexedDB")); return; }
        const r = indexedDB.open("routineIslandMusic", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      dbp.catch(() => { dbp = null; });
      return dbp;
    }
    const tx = (mode, fn) => db().then(d => new Promise((res, rej) => {
      const t = d.transaction("files", mode), rq = fn(t.objectStore("files"));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
    const idbPut = rec => tx("readwrite", s => s.put(rec));
    const idbGet = id => tx("readonly", s => s.get(id));
    const idbDel = id => tx("readwrite", s => s.delete(id));
    const idbKeys = () => tx("readonly", s => s.getAllKeys());

    // Accepts youtu.be, youtube.com/watch, /shorts, /embed, /live, music.youtube.com, or a bare 11-character id.
    function parseYouTube(raw) {
      const t = (raw || "").trim();
      if (ID_RE.test(t)) return t;
      let u;
      try { u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t); } catch (e) { return null; }
      const host = u.hostname.replace(/^(www|m|music)\./, "");
      let id = null;
      if (host === "youtu.be") id = u.pathname.split("/")[1];
      else if (host === "youtube.com" || host === "youtube-nocookie.com") {
        if (u.pathname === "/watch") id = u.searchParams.get("v");
        else { const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/); if (m) id = m[1]; }
      }
      return id && ID_RE.test(id) ? id : null;
    }

    const fmt = s => { s = isFinite(s) && s > 0 ? s : 0; return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); };
    const mb = n => (n / 1048576 >= 10 ? Math.round(n / 1048576) : Math.round(n / 104857.6) / 10) + " MB";

    // ---- cover art + "now" display ----
    const img = new Image();
    img.alt = "";
    img.onload = () => { art.textContent = ""; art.appendChild(img); };
    img.onerror = () => { if (img.parentNode) { img.remove(); art.textContent = "♪"; } };
    function setArt() {
      const s = current();
      if (!s || s.k === "file") { if (img.parentNode) img.remove(); art.textContent = "♪"; return; }
      img.src = "https://i.ytimg.com/vi/" + s.id + "/hqdefault.jpg";
    }
    function subText() {
      const base = playing ? (audible ? "Now playing" : "Loading…") : "Paused";
      return base + (songs.length > 1 ? " (" + (index + 1) + " of " + songs.length + ")" : "");
    }
    function updateSub() {
      subEl.textContent = !current() ? "Add a YouTube link or upload music" : (note || subText());
    }
    function renderNow() {
      const s = current();
      island.classList.toggle("empty", !s);
      island.classList.toggle("multi", songs.length > 1);
      titleEl.textContent = s ? (s.title || (s.k === "file" ? "Your music" : "YouTube video")) : "No song yet";
      updateSub(); setArt(); updateMediaMeta();
    }

    function setPlaying(p) {
      playing = p;
      island.classList.toggle("playing", p);
      $("isPP").setAttribute("aria-label", p ? "Pause" : "Play");
      updateSub(); updateMediaState();
    }
    function setAudible(v) {
      if (audible === v) return;
      audible = v;
      island.classList.toggle("audible", v);
      updateSub(); updateMediaState();
    }
    function setConfirmed(v) { confirmed = v; if (!v) setAudible(false); }

    // ---- progress / seek bar ----
    function paintProgress(c, d) {
      const pct = d > 0 ? Math.min(100, Math.max(0, c / d * 100)) : 0;
      fillEl.style.width = pct + "%";
      knob.style.left = pct + "%";
      $("isCur").textContent = fmt(c); $("isDur").textContent = fmt(d);
      seek.setAttribute("aria-valuenow", String(Math.round(pct)));
      seek.setAttribute("aria-valuetext", fmt(c) + " of " + fmt(d));
    }
    function setProgress(c, d) { cur = c; dur = d; if (!scrubbing) paintProgress(c, d); }

    const timeAt = e => {
      const r = seek.getBoundingClientRect();
      return Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * dur;
    };
    seek.addEventListener("pointerdown", e => {
      if (!dur) return;
      scrubbing = true; scrubT = timeAt(e);
      seek.classList.add("drag");
      try { seek.setPointerCapture(e.pointerId); } catch (err) {}
      paintProgress(scrubT, dur);
      e.preventDefault();
    });
    seek.addEventListener("pointermove", e => { if (scrubbing) { scrubT = timeAt(e); paintProgress(scrubT, dur); } });
    const endScrub = e => {
      if (!scrubbing) return;
      scrubbing = false; seek.classList.remove("drag");
      if (e.type !== "pointercancel") { engSeek(scrubT); cur = scrubT; }
      paintProgress(cur, dur);
    };
    seek.addEventListener("pointerup", endScrub);
    seek.addEventListener("pointercancel", endScrub);
    seek.addEventListener("keydown", e => {
      if (!dur) return;
      const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key];
      let t = null;
      if (step) t = cur + step; else if (e.key === "Home") t = 0; else if (e.key === "End") t = dur - 1;
      if (t === null) return;
      e.preventDefault();
      t = Math.min(Math.max(t, 0), dur);
      engSeek(t); setProgress(t, dur);
    });

    // ---- YouTube player ----
    const embedUrl = () => "https://www.youtube.com/embed/" + current().id + "?enablejsapi=1&playsinline=1&origin=" +
      encodeURIComponent(location.origin);
    function loadFrame(force) {
      if (!current() || isFile()) return;
      if (loaded && !force) return;
      loaded = true; ready = false;
      clearInterval(handshake); clearInterval(kick);
      frame.src = embedUrl();
    }
    const post = obj => { try { frame.contentWindow.postMessage(JSON.stringify(obj), "*"); } catch (e) {} };
    const send = (func, args) => post({ event: "command", func, args: args || "" });

    // The player may not be listening the moment the frame loads, so keep repeating
    // the handshake until it answers.
    frame.addEventListener("load", () => {
      clearInterval(handshake);
      let tries = 0;
      post({ event: "listening", id: 1 });
      handshake = setInterval(() => {
        if (ready) { clearInterval(handshake); return; }
        if (++tries > 40) { clearInterval(handshake); markReady(); return; }
        post({ event: "listening", id: 1 });
      }, 250);
    });
    function markReady() {
      if (ready) return;
      ready = true;
      if (wantPlay && !isFile()) startKick();
    }

    // ---- uploaded-file player ----
    function filePlay() {
      const pr = audio.play();
      if (pr && pr.catch) pr.catch(err => {
        if (!err || err.name === "AbortError") return;
        if (err.name === "NotAllowedError") {          // the browser wants a fresh tap
          wantPlay = false; setConfirmed(false); setPlaying(false);
          note = "Tap play to start"; updateSub();
        } else handleError("Can't play this file");
      });
    }
    function quietFile() { fileActive = false; fileReady = false; audio.pause(); }
    function stopFile() {                                // fully release the current file
      fileToken++; fileLoading = false; quietFile();
      audio.removeAttribute("src"); audio.load();
      if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; }
    }
    async function loadFileSong(s, token) {
      fileReady = false; fileLoading = true;
      let rec = null;
      try { rec = await idbGet(s.id); } catch (e) {}
      if (token !== fileToken) return;
      fileLoading = false;
      if (!rec || !rec.blob) {
        missingIds.add(s.id); refreshList();
        handleError("This file is no longer saved. Remove it and upload it again.");
        return;
      }
      missingIds.delete(s.id);
      if (fileUrl) URL.revokeObjectURL(fileUrl);
      fileUrl = URL.createObjectURL(rec.blob);
      fileActive = true;
      audio.src = fileUrl; audio.load();
      fileReady = true;
      if (wantPlay) startKick();
    }
    function ensureFile() {
      if (isFile() && !fileReady && !fileLoading) loadFileSong(current(), ++fileToken);
    }
    const alive = () => fileActive && isFile();
    audio.addEventListener("playing", () => { if (alive()) onState(1); });
    audio.addEventListener("pause", () => { if (alive() && !audio.ended) onState(2); });
    audio.addEventListener("waiting", () => { if (alive()) onState(3); });
    audio.addEventListener("ended", () => { if (alive()) onState(0); });
    const fileTime = () => { if (alive()) setProgress(audio.currentTime, isFinite(audio.duration) ? audio.duration : 0); };
    audio.addEventListener("timeupdate", fileTime);
    audio.addEventListener("durationchange", fileTime);
    audio.addEventListener("error", () => { if (alive()) handleError("Can't play this file"); });

    // ---- engine-neutral controls ----
    const engReady = () => (isFile() ? fileReady : ready);
    function engPause() {
      if (isFile()) { if (fileActive) audio.pause(); }
      else if (loaded && ready) send("pauseVideo");
    }
    function engSeek(t) {
      if (isFile()) { if (fileActive && isFinite(t)) audio.currentTime = Math.max(0, t); }
      else send("seekTo", [t, true]);
    }
    // Ask the player to play and keep nudging it until it confirms.
    function startKick() {
      clearInterval(kick);
      if (!wantPlay || !engReady()) return;
      if (isFile()) { filePlay(); return; }
      let n = 0;
      send("playVideo");
      kick = setInterval(() => {
        if (confirmed || !wantPlay || ++n > 8) { clearInterval(kick); return; }
        send("playVideo");
      }, 900);
    }
    function want(on) {
      wantPlay = on;
      clearTimeout(watchdog); clearInterval(kick);
      if (!on) return;
      note = "";
      setPlaying(true);
      watchdog = setTimeout(() => {          // give up if it never starts
        if (!confirmed && wantPlay) {
          wantPlay = false; clearInterval(kick); setPlaying(false);
          note = "Could not start. Tap play to retry."; updateSub();
        }
      }, 12000);
      startKick();
    }
    function handleError(msg) {
      const was = wantPlay;
      wantPlay = false; setConfirmed(false);
      clearTimeout(watchdog); clearInterval(kick);
      setPlaying(false);
      note = msg; updateSub();
      if (was && songs.length > 1 && errorSkips < songs.length - 1) {   // skip songs that cannot be played
        errorSkips++;
        setTimeout(() => playTrack(index + 1, true), 1200);
      }
    }
    function onState(st) {
      if (st === 1) {
        setConfirmed(true); setAudible(true);
        wantPlay = true; errorSkips = 0; note = "";
        clearTimeout(watchdog); clearInterval(kick);
        setPlaying(true);
      } else if (st === 3) {                 // buffering: no sound right now
        setAudible(false);
      } else if (st === 0) {                 // song ended: next song, or repeat when there is only one
        const now = Date.now();
        if (now - lastEnd < 1500) return;
        lastEnd = now;
        setConfirmed(false);
        if (songs.length > 1) playTrack(index + 1, true);
        else { engSeek(0); if (isFile()) filePlay(); else send("playVideo"); }
      } else if (st === 2) {
        setAudible(false);
        if (confirmed || !wantPlay) { setConfirmed(false); wantPlay = false; setPlaying(false); }
      }
    }

    window.addEventListener("message", e => {
      if (e.source !== frame.contentWindow) return;
      let d; try { d = JSON.parse(e.data); } catch { return; }
      if (d.event === "onReady") markReady();
      if (isFile()) { if (d.event === "infoDelivery") markReady(); return; }   // a file is the active song
      if (d.event === "onError") handleError("Can't play this video");
      if (d.event === "onStateChange") onState(d.info);
      const i = d.info;
      if (d.event === "infoDelivery" && i && typeof i === "object") {
        markReady();
        if ("playerState" in i) onState(i.playerState);
        if (i.duration || "currentTime" in i) setProgress("currentTime" in i ? i.currentTime : cur, i.duration || dur);
        const vd = i.videoData, s = current();
        if (vd && vd.title && s && (!vd.video_id || vd.video_id === s.id)) {
          if (s.title !== vd.title) { s.title = vd.title; persist(); refreshList(); }
          titleEl.textContent = vd.title;
        }
      }
    });

    // ---- playback buttons ----
    $("isPP").onclick = () => {
      if (!current()) { setEditing(true); input.focus({ preventScroll: true }); return; }
      errorSkips = 0; note = "";
      if (playing || wantPlay) {
        want(false); setConfirmed(false); setPlaying(false); engPause();
      } else {
        if (isFile()) ensureFile(); else loadFrame();
        want(true);
      }
    };
    $("isBack").onclick = () => { const t = Math.max(0, cur - 10); engSeek(t); setProgress(t, dur); };
    $("isFwd").onclick = () => { const t = dur ? Math.min(dur, cur + 10) : cur + 10; engSeek(t); setProgress(t, dur); };
    $("isNext").onclick = () => { errorSkips = 0; playTrack(index + 1, true); };
    $("isPrev").onclick = () => {
      errorSkips = 0;
      if (cur > 3) { engSeek(0); setProgress(0, dur); } else playTrack(index - 1, true);
    };

    // ---- playlist ----
    // Switch to song i. autoplay=false just cues it.
    function playTrack(i, autoplay) {
      if (!songs.length) return;
      index = ((i % songs.length) + songs.length) % songs.length;
      const s = current();
      note = ""; dur = 0; cur = 0; paintProgress(0, 0);
      setConfirmed(false); wantPlay = false;
      clearTimeout(watchdog); clearInterval(kick);
      setPlaying(false);
      persist(); renderNow(); refreshList();
      if (s.k === "file") {
        if (loaded && ready) send("pauseVideo");
        quietFile();
        loadFileSong(s, ++fileToken);
      } else {
        stopFile();
        if (loaded && ready) send(autoplay ? "loadVideoById" : "cueVideoById", [s.id, 0]);
        else if (loaded) loadFrame(true);          // player not ready yet: restart it with this song
        else if (autoplay) loadFrame();
      }
      if (autoplay) want(true);
    }
    function stopAll() {
      want(false); setConfirmed(false); setPlaying(false);
      stopFile();
      if (loaded && ready) send("pauseVideo");
    }

    async function fetchTitle(id) {
      try {
        const r = await fetch("https://www.youtube.com/oembed?format=json&url=" +
          encodeURIComponent("https://www.youtube.com/watch?v=" + id));
        if (!r.ok) return "";
        const j = await r.json();
        return typeof j.title === "string" ? j.title : "";
      } catch (e) { return ""; }
    }
    function fillTitle(id) {
      fetchTitle(id).then(t => {
        const s = songs.find(x => x.k === "yt" && x.id === id);
        if (t && s && !s.title) { s.title = t; persist(); renderNow(); refreshList(); }
      });
    }

    function addSong(id) {
      if (songs.some(s => s.k === "yt" && s.id === id)) { setMsg("That song is already in your list.", true); return false; }
      if (songs.length >= MAX_SONGS) { setMsg("Your list is full (" + MAX_SONGS + " songs). Remove one first.", true); return false; }
      songs.push({ k: "yt", id, title: "" });
      persist(); renderNow(); refreshList();
      fillTitle(id);
      if (songs.length === 1) playTrack(0, true);      // first song starts playing
      return true;
    }

    // ---- uploading music from the device ----
    const isAudioFile = f => /^audio\//.test(f.type) || AUDIO_EXT.test(f.name);
    const cleanName = n => n.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || "Your music";
    const newId = () => "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let uploading = false;
    async function addFiles(files) {
      if (uploading || !files.length) return;
      uploading = true; $("isUpload").disabled = true;
      let added = 0, notAudio = 0, dupes = 0, full = false, failed = "";
      for (const f of files) {
        if (songs.length >= MAX_SONGS) { full = true; break; }
        if (!isAudioFile(f)) { notAudio++; continue; }
        const title = cleanName(f.name);
        if (songs.some(s => s.k === "file" && s.title === title && s.size === f.size)) { dupes++; continue; }
        setMsg("Saving " + f.name + "…");
        const id = newId();
        try {
          await idbPut({ id, blob: f, name: f.name, type: f.type, size: f.size, added: Date.now() });
        } catch (e) {
          failed = e && e.name === "QuotaExceededError"
            ? "Not enough free storage on this device for " + f.name + "."
            : "This browser could not save the music here.";
          break;
        }
        songs.push({ k: "file", id, title, size: f.size });
        added++;
        persist(); renderNow(); refreshList();
        if (songs.length === 1) playTrack(0, true);
      }
      if (added) { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }
      const bits = [];
      if (added) bits.push("Added " + added + (added === 1 ? " song." : " songs.") + " Saved on this device.");
      if (dupes) bits.push(dupes + " already in your list.");
      if (notAudio) bits.push(notAudio + (notAudio === 1 ? " file is" : " files are") + " not music.");
      if (full) bits.push("List is full (" + MAX_SONGS + " songs).");
      if (failed) bits.push(failed);
      setMsg(bits.join(" ") || "Nothing was added.", !!(failed || full || (notAudio && !added) || (dupes && !added)));
      uploading = false; $("isUpload").disabled = false;
    }
    $("isUpload").onclick = () => { if (!uploading) fileInput.click(); };
    fileInput.addEventListener("change", () => {
      const files = [...fileInput.files];
      fileInput.value = "";
      addFiles(files);
    });

    function removeSong(i) {
      const s = songs[i], wasCurrent = i === index, wasPlaying = playing || wantPlay;
      if (s.k === "file") { idbDel(s.id).catch(() => {}); missingIds.delete(s.id); }
      songs.splice(i, 1);
      if (!songs.length) { index = 0; stopAll(); persist(); renderNow(); refreshList(); return; }
      if (i < index) index--;
      if (wasCurrent) { if (index >= songs.length) index = 0; playTrack(index, wasPlaying); }
      else { persist(); renderNow(); refreshList(); }
    }
    function pickSong(i) {
      errorSkips = 0;
      if (i !== index) { playTrack(i, true); return; }
      if (!playing && !wantPlay) { note = ""; if (isFile()) ensureFile(); else loadFrame(); want(true); }
    }

    function renderList() {
      const top = listEl.scrollTop;
      listEl.textContent = "";
      if (!songs.length) {
        const p = document.createElement("p");
        p.className = "none";
        p.textContent = "No songs yet. Paste a YouTube link or upload music above.";
        listEl.appendChild(p);
        return;
      }
      songs.forEach((s, i) => {
        const gone = s.k === "file" && missingIds.has(s.id);
        const name = s.title || (s.k === "file" ? "Your music" : "YouTube video");
        const item = document.createElement("div");
        item.className = "item" + (i === index ? " cur" : "") + (gone ? " gone" : "");
        item.setAttribute("role", "listitem");

        const pick = document.createElement("button");
        pick.type = "button"; pick.className = "pick";
        pick.setAttribute("aria-label", "Play " + name);
        let thumb;
        if (s.k === "file") { thumb = document.createElement("div"); thumb.className = "thumb"; thumb.textContent = "♪"; }
        else { thumb = new Image(); thumb.alt = ""; thumb.loading = "lazy"; thumb.src = "https://i.ytimg.com/vi/" + s.id + "/default.jpg"; }
        const nm = document.createElement("span");
        nm.className = "nm";
        const t = document.createElement("span"); t.className = "t"; t.textContent = name;
        nm.appendChild(t);
        if (s.k === "file") {
          const sub = document.createElement("span"); sub.className = "s";
          sub.textContent = gone ? "File missing. Upload it again." : "On this device" + (s.size ? ", " + mb(s.size) : "");
          nm.appendChild(sub);
        }
        pick.append(thumb, nm);
        pick.onclick = () => pickSong(i);

        const rm = document.createElement("button");
        rm.type = "button"; rm.className = "rm";
        rm.setAttribute("aria-label", "Remove " + name);
        rm.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        rm.onclick = () => removeSong(i);

        item.append(pick, rm);
        listEl.appendChild(item);
      });
      listEl.scrollTop = top;
      fitPanel();
    }
    // Make the open panel just tall enough for its list (capped by the screen height).
    function fitPanel() {
      if (!editing) return;
      const h = 204 + 40 + 7 + msgEl.offsetHeight + 8 + listEl.scrollHeight + 18;
      island.style.setProperty("--edit-h", Math.ceil(h) + "px");
    }
    function refreshList() { if (editing) renderList(); }

    // ---- songs panel ----
    function setMsg(text, bad) {
      msgEl.textContent = text || HINT;
      msgEl.classList.toggle("bad", !!bad);
      fitPanel();
    }
    function checkSavedFiles() {                 // mark uploaded songs whose file is no longer stored
      if (!songs.some(s => s.k === "file")) return;
      idbKeys().then(keys => {
        songs.forEach(s => { if (s.k === "file") { if (keys.includes(s.id)) missingIds.delete(s.id); else missingIds.add(s.id); } });
        refreshList();
      }).catch(() => {});
    }
    function setEditing(on) {
      editing = on;
      island.classList.toggle("editing", on);
      $("isList").setAttribute("aria-expanded", String(on));
      $("isList").setAttribute("aria-label", on ? "Done adding music" : "Add music or manage songs");
      $("isCount").textContent = on ? "Done" : "Add music";
      if (on) {
        setMsg(); renderList(); checkSavedFiles();
        const c = listEl.querySelector(".cur");
        if (c) setTimeout(() => { if (editing) c.scrollIntoView({ block: "nearest" }); }, 400);
        songs.filter(s => s.k === "yt" && !s.title).forEach(s => fillTitle(s.id));
        if (!songs.length) setTimeout(() => { if (editing) input.focus({ preventScroll: true }); }, 380);
      } else input.value = "";
    }
    function submit() {
      const id = parseYouTube(input.value);
      if (!id) { setMsg("That is not a YouTube video link. Try again.", true); input.focus(); return; }
      if (addSong(id)) { input.value = ""; setMsg("Added. Tap a song to play it."); }
    }
    $("isList").onclick = () => setEditing(!editing);
    $("isSave").onclick = submit;
    input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    input.addEventListener("input", () => setMsg());

    // ---- open / close (keyboard accessible) ----
    function setOpen(o) {
      island.classList.toggle("open", o);
      island.setAttribute("aria-expanded", String(o));
      if (o) {
        loadFrame();
        island.setAttribute("role", "group");
        island.removeAttribute("tabindex");
        island.setAttribute("aria-label", "Music player");
      } else {
        setEditing(false);
        island.setAttribute("role", "button");
        island.setAttribute("tabindex", "0");
        island.setAttribute("aria-label", "Open music player");
      }
    }
    island.addEventListener("click", e => {
      if (e.target.closest("button,.seek,.editor,input")) return;
      setOpen(!island.classList.contains("open"));
    });
    island.addEventListener("keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && e.target === island && !island.classList.contains("open")) {
        e.preventDefault(); setOpen(true); $("isPP").focus({ preventScroll: true });
      }
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !island.classList.contains("open")) return;
      if (editing) { setEditing(false); $("isList").focus({ preventScroll: true }); }
      else { setOpen(false); island.focus({ preventScroll: true }); }
    });
    // composedPath is taken when the click happens, so it still works when the tapped
    // button was removed from the list while handling the click.
    document.addEventListener("click", e => { if (!e.composedPath().includes(island)) setOpen(false); });

    // ---- background play (menu switch, off by default) ----
    let bgPlay = false;
    try { bgPlay = localStorage.getItem(BG_KEY) === "1"; } catch (e) {}
    const bgBtn = $("bgPlayBtn"), bgSub = $("bgPlaySub");
    function renderBg() {
      bgBtn.setAttribute("aria-checked", String(bgPlay));
      bgSub.textContent = bgPlay ? "On: plays when you leave" : "Off: stops when you leave";
    }
    bgBtn.addEventListener("click", () => {
      bgPlay = !bgPlay;
      try { localStorage.setItem(BG_KEY, bgPlay ? "1" : "0"); } catch (e) {}
      renderBg();
    });
    renderBg();
    // When the app is closed, minimised, the screen locks or the tab is switched,
    // stop the music unless Background play is on.
    function pauseForLeave() {
      if (bgPlay || !(playing || wantPlay)) return;
      want(false); setConfirmed(false); setPlaying(false); engPause();
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) pauseForLeave(); });
    window.addEventListener("pagehide", pauseForLeave);

    // ---- lock-screen / notification controls ----
    const ms = "mediaSession" in navigator ? navigator.mediaSession : null;
    function updateMediaMeta() {
      const s = current();
      if (!ms || !s || typeof MediaMetadata === "undefined") return;
      try {
        ms.metadata = new MediaMetadata({
          title: s.title || "Your music", artist: "Class routine",
          artwork: s.k === "yt" ? [{ src: "https://i.ytimg.com/vi/" + s.id + "/hqdefault.jpg", sizes: "480x360", type: "image/jpeg" }] : []
        });
      } catch (e) {}
    }
    function updateMediaState() { if (ms) { try { ms.playbackState = audible ? "playing" : (playing ? "none" : "paused"); } catch (e) {} } }
    if (ms) {
      const act = (n, fn) => { try { ms.setActionHandler(n, fn); } catch (e) {} };
      act("play", () => { if (!playing && !wantPlay) $("isPP").onclick(); });
      act("pause", () => { if (playing || wantPlay) $("isPP").onclick(); });
      act("previoustrack", () => { if (songs.length > 1) $("isPrev").onclick(); });
      act("nexttrack", () => { if (songs.length > 1) $("isNext").onclick(); });
      act("seekto", d => { if (d && d.seekTime != null && dur) { engSeek(d.seekTime); setProgress(d.seekTime, dur); } });
    }

    // ---- initial state ----
    paintProgress(0, 0);
    renderNow();
    checkSavedFiles();
    if (isFile()) loadFileSong(current(), ++fileToken);     // have the file ready so Play responds instantly

    // Warm up the YouTube player shortly after the page settles, so Play responds right away
    // and loading it never competes with the open animation.
    const saveData = navigator.connection && navigator.connection.saveData;
    if (!saveData && current() && !isFile()) {
      const warm = () => setTimeout(() => {
        if ("requestIdleCallback" in window) requestIdleCallback(() => loadFrame(), { timeout: 4000 });
        else loadFrame();
      }, 800);
      if (document.readyState === "complete") warm(); else window.addEventListener("load", warm, { once: true });
    }

    // visualizer: soft waves in the background, only while sound is really playing
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lv = bars.map(() => 0);
    (function loop() {
      if ((!audible || reduce) && lv.every(v => v < 0.004)) { requestAnimationFrame(loop); return; }
      const t = performance.now() / 1000, open = island.classList.contains("open"), cap = open ? .8 : .95;
      const beat = Math.pow((Math.sin(t * Math.PI * 4) + 1) / 2, 3) * .25;
      bars.forEach((b, k) => {
        const w = (Math.sin(t * 5 + k * .55) + .6 * Math.sin(t * 8.3 + k * 1.1) + .8 * Math.sin(t * 2.7 + k * .31)) / 2.4 * .5 + .5;
        const target = audible && !reduce ? Math.min(1, .12 + w * .6 + beat) * cap : 0;
        lv[k] += (target - lv[k]) * .2;
        b.style.transform = "scaleY(" + (.03 + lv[k] * .97).toFixed(3) + ")";
      });
      requestAnimationFrame(loop);
    })();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
