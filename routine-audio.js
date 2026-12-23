/*
 * routine-audio.js: the floating music player for routine.html
 *
 * What it does
 *   - plays YouTube links and music files uploaded from the person's device
 *   - keeps the playlist on the device (localStorage) and the uploaded files in IndexedDB
 *   - adds a "Background play" switch to the page's menu (off by default)
 *   - lets people search YouTube from the player (turn it on in YT_SEARCH below)
 *
 * It is self-contained: it injects its own styles, markup and menu item, so routine.html
 * only needs   <script src="routine-audio.js" defer></script>
 */
(() => {
  if (window.__routineAudioLoaded) return;
  window.__routineAudioLoaded = true;

  // ---------------------------------------------------------------------------------------------
  // YouTube search settings. Leave both empty to keep search switched off (people can still paste links).
  //   proxy:  RECOMMENDED. The address of your Cloudflare Worker (see YOUTUBE_SEARCH_SETUP.md).
  //           The API key stays secret there and every student shares one cache.
  //   apiKey: Simple option: a Google "YouTube Data API v3" key, restricted to your website.
  //           It is visible to anyone who views this file, so always restrict it in Google Cloud.
  // ---------------------------------------------------------------------------------------------
  const YT_SEARCH = {
    proxy: "https://yt-search.unishbaskota.workers.dev",
    apiKey: ""
  };

  const CSS = `
  #island{--w:min(92vw,372px);--ease:cubic-bezier(.2,.9,.25,1.03);--ease-close:cubic-bezier(.45,0,.25,1);position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));
    width:0;height:0;z-index:55;color:#fff;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
    font-family:-apple-system,"SF Pro Display",system-ui,sans-serif}

  /* The three surfaces (pill, player card, songs sheet) are drawn once and then only moved with
     transform + opacity. Opening and closing never redo layout or repaint, so it runs on the GPU. */
  #island .pill,#island .card,#island .sheet{position:absolute;background:#000;overflow:hidden;contain:layout style;
    box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),0 8px 22px rgba(0,0,0,.4);will-change:transform,opacity}
  #island.audible .pill,#island.audible .card{
    box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),0 8px 28px rgba(52,211,153,.38),0 8px 22px rgba(0,0,0,.4)}
  @keyframes isRise{from{transform:translateY(80px) scale(.6);opacity:0}}

  /* closed: the small pill */
  #island .pill{left:-108px;bottom:0;width:216px;height:50px;border-radius:25px;cursor:pointer;transform-origin:50% 100%;
    animation:isRise .5s var(--ease) backwards;
    transition:opacity .22s .17s,transform .38s .1s var(--ease),visibility 0s}
  #island .pill:active{transform:scale(.96)}
  #island .pill:focus-visible{outline:3px solid #4ade80;outline-offset:3px}
  #island.open .pill{opacity:0;transform:scale(.7);visibility:hidden;pointer-events:none;
    transition:opacity .18s,transform .34s var(--ease),visibility 0s .34s}

  /* open: the player card grows out of the pill */
  #island .card{left:calc(var(--w) / -2);bottom:0;width:var(--w);height:206px;border-radius:40px;transform-origin:50% 100%;
    opacity:0;transform:scale(.6);visibility:hidden;pointer-events:none;
    transition:transform .38s var(--ease-close),opacity .2s .18s linear,visibility 0s .38s}
  #island.open .card{opacity:1;transform:none;visibility:visible;pointer-events:auto;
    transition:transform .46s var(--ease),opacity .26s,visibility 0s}

  #island .art{position:absolute;overflow:hidden;background:linear-gradient(135deg,#34d399,#16a34a 60%,#0f766e);display:grid;place-items:center}
  #island .art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.35)}
  #island .pill .art{left:10px;top:10px;width:30px;height:30px;border-radius:9px;font-size:14px}
  #island .card .art{left:20px;top:20px;width:58px;height:58px;border-radius:16px;font-size:24px;transition:transform .25s var(--ease)}
  #island:not(.audible) .card .art{transform:scale(.86)}
  #island .label{position:absolute;left:50px;top:0;line-height:50px;font-size:13px;font-weight:600;color:#d1d1d6}

  /* real visualizer: one canvas behind the content, drawn only while uploaded music is playing */
  #island canvas.viz{position:absolute;left:0;bottom:0;width:100%;height:100%;pointer-events:none;opacity:.55}
  #island .card canvas.viz{height:min(100%,130px)}

  #island .info{position:absolute;left:92px;right:24px;top:30px}
  #island .info b{display:block;font-size:17px;font-weight:600;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #island .info span{display:block;font-size:14px;color:#8e8e93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #island .prog{position:absolute;left:22px;right:22px;top:100px}

  /* seek bar: tall touch area, draggable, with a handle */
  #island .seek{position:relative;height:32px;margin:-13px 0 -13px;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
  #island .rail{position:absolute;left:0;right:0;top:13px;height:6px;border-radius:3px;background:rgba(255,255,255,.22);overflow:hidden}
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
    touch-action:manipulation;transition:transform .15s,opacity .15s}
  #island button:active{transform:scale(.85);opacity:.7}
  #island button:focus-visible{outline:2px solid #4ade80;outline-offset:3px;border-radius:12px}
  #island .skip svg{width:30px;height:30px}
  #island .pp{width:48px;height:48px;position:relative}
  #island .pp svg{position:absolute;width:44px;height:44px;transition:opacity .15s,transform .2s}
  #island .pp .pa{opacity:0;transform:scale(.4) rotate(-45deg)}
  #island.playing .pp .pl{opacity:0;transform:scale(.4) rotate(45deg)}
  #island.playing .pp .pa{opacity:1;transform:none}

  /* "Add music" button (centre of the time row) and previous / next song */
  #island .listbtn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 13px 0 8px;border-radius:14px;
    background:rgba(255,255,255,.14);font-size:12.5px;font-weight:600;color:#fff}
  #island .listbtn svg{width:18px;height:18px;transition:transform .2s}
  #island.editing .listbtn{background:#22a566;color:#04210f}
  #island.editing .listbtn svg{transform:rotate(45deg)}
  #island .mini{position:absolute;top:145px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.12)}
  #island .mini svg{width:16px;height:16px}
  #island #isPrev{left:22px}
  #island #isNext{right:22px}
  #island #isNext svg{transform:scaleX(-1)}
  #island:not(.multi) .mini{display:none}

  /* the songs sheet: its own panel that slides up above the player */
  #island .sheet{left:calc(var(--w) / -2);bottom:214px;width:var(--w);padding:16px 18px 18px;border-radius:28px;
    display:flex;flex-direction:column;transform-origin:50% 100%;
    max-height:min(440px,calc(100vh - 270px));max-height:min(440px,calc(100dvh - 270px));
    opacity:0;transform:translateY(14px) scale(.96);visibility:hidden;pointer-events:none;
    transition:opacity .18s,transform .28s var(--ease-close),visibility 0s .28s}
  #island.open.editing .sheet{opacity:1;transform:none;visibility:visible;pointer-events:auto;
    transition:opacity .24s .05s,transform .4s var(--ease),visibility 0s}
  #island .row{display:flex;gap:8px;flex:none}
  #island .field{position:relative;flex:1;min-width:0}
  #island .field .mag{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;color:#8e8e93;pointer-events:none}
  #island #isInput{display:block;width:100%;height:40px;border:0;border-radius:12px;padding:0 12px 0 38px;background:rgba(255,255,255,.12);
    color:#fff;font:inherit;font-size:16px;-webkit-user-select:text;user-select:text}
  #island #isInput::placeholder{color:#8e8e93}
  #island #isInput:focus-visible{outline:2px solid #4ade80;outline-offset:1px}
  #island .upload{width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.12);flex:none}
  #island .upload svg{width:19px;height:19px}
  #island .upload[disabled]{opacity:.4;pointer-events:none}
  #island .save{height:40px;padding:0 16px;border-radius:12px;background:#22a566;color:#04210f;font-size:15px;font-weight:700}
  #island .msg{flex:none;margin-top:7px;font-size:12px;line-height:16px;color:#8e8e93}
  #island .msg.bad{color:#fbbf24}
  #island .msg:empty{display:none}
  #island .list{flex:1 1 auto;min-height:0;margin-top:8px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;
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
  #island .rhead{flex:none;margin-top:8px}
  #island .rhead[hidden]{display:none}
  #island .rhead button{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 16px 0 10px;border-radius:18px;
    background:rgba(255,255,255,.16);color:#fff;font-size:14px;font-weight:600}
  #island .rhead button svg{width:18px;height:18px}
  #island .act{width:36px;height:36px;margin-right:4px;border-radius:50%;flex:none;background:rgba(255,255,255,.1)}
  #island .act svg{width:17px;height:17px}
  #island .act[disabled]{opacity:.55;pointer-events:none;color:#7ff0b4}

  #island iframe{position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0}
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
<div id="island">
  <div class="pill" id="isPill" role="button" tabindex="0" aria-label="Open music player" aria-expanded="false">
    <canvas class="viz" id="isVizP" aria-hidden="true"></canvas>
    <div class="art" id="isArtP">♪</div>
    <div class="label">Tap to open</div>
  </div>

  <div class="card" id="isCard" role="group" aria-label="Music player">
    <canvas class="viz" id="isVizC" aria-hidden="true"></canvas>
    <div class="art" id="isArt">♪</div>
    <div class="info"><b id="isTitle">Loading…</b><span id="isSub">Paused</span></div>
    <div class="prog">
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
    <div class="ctrls">
      <button class="skip" id="isBack" type="button" aria-label="Back 10 seconds"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16" font-size="7" font-weight="700" text-anchor="middle">10</text></svg></button>
      <button class="pp" id="isPP" type="button" aria-label="Play">
        <svg class="pl" viewBox="0 0 24 24" fill="#fff"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.5-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z"/></svg>
        <svg class="pa" viewBox="0 0 24 24" fill="#fff"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>
      </button>
      <button class="skip" id="isFwd" type="button" aria-label="Forward 10 seconds"><svg viewBox="0 0 24 24" fill="#fff"><path transform="translate(24 0) scale(-1 1)" d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16" font-size="7" font-weight="700" text-anchor="middle">10</text></svg></button>
    </div>
    <button class="mini" id="isPrev" type="button" aria-label="Previous song"><svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="5" width="2.6" height="14" rx="1.1"/><path d="M19 6.2v11.6a.9.9 0 0 1-1.4.8l-8.1-5.8a.9.9 0 0 1 0-1.6l8.1-5.8a.9.9 0 0 1 1.4.8z"/></svg></button>
    <button class="mini" id="isNext" type="button" aria-label="Next song"><svg viewBox="0 0 24 24" fill="#fff"><rect x="5" y="5" width="2.6" height="14" rx="1.1"/><path d="M19 6.2v11.6a.9.9 0 0 1-1.4.8l-8.1-5.8a.9.9 0 0 1 0-1.6l8.1-5.8a.9.9 0 0 1 1.4.8z"/></svg></button>
  </div>

  <div class="sheet" id="isSheet" role="dialog" aria-label="Add music">
    <div class="row">
      <div class="field">
        <svg class="mag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
        <input id="isInput" type="text" inputmode="search" enterkeyhint="search" placeholder="Paste a YouTube link" aria-label="Search YouTube or paste a link" autocomplete="off" autocapitalize="off" spellcheck="false">
      </div>
      <button class="upload" id="isUpload" type="button" aria-label="Upload music from this device" title="Upload music from this device"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg></button>
      <button class="save" id="isSave" type="button">Add</button>
    </div>
    <div class="msg" id="isMsg" role="status"></div>
    <div class="rhead" id="isRHead" hidden><button type="button" id="isBackBtn" aria-label="Back to my songs"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>My songs</button></div>
    <div class="list" id="isItems" role="list"></div>
    <input id="isFile" type="file" multiple accept="audio/*,video/mp4,video/webm,video/quicktime,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.weba,.webm,.mp4,.m4v,.mov,.mkv,.3gp" tabindex="-1" aria-hidden="true">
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
    const searchOn = !!(YT_SEARCH.proxy || YT_SEARCH.apiKey);
    const HINT = "";                      // no default help line: the message area only shows real messages
    const ID_RE = /^[\w-]{11}$/, FILE_RE = /^f_[a-z0-9]{6,40}$/;
    const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba)$/i;
    const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|3gp)$/i;   // videos are played as audio only

    const $ = id => document.getElementById(id);
    const island = $("island"), pill = $("isPill"), card = $("isCard");
    const frame = $("isFrame"), titleEl = $("isTitle"), subEl = $("isSub");
    const msgEl = $("isMsg"), input = $("isInput"), listEl = $("isItems");
    const seek = $("isTrack"), fillEl = $("isFill"), knob = $("isKnob"), fileInput = $("isFile");
    const cvC = $("isVizC"), cvP = $("isVizP");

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
          ? { k: "file", id: x.id, title: String(x.title || ""), size: +x.size || 0, video: !!x.video }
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

    const fmt = s => {                                   // 4:13, or 1:02:03 for long songs
      s = isFinite(s) && s > 0 ? s : 0;
      const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = Math.floor(s % 60);
      return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
    };
    const mb = n => (n / 1048576 >= 10 ? Math.round(n / 1048576) : Math.round(n / 104857.6) / 10) + " MB";

    // ---- cover art + "now" display ----
    const artBoxes = [$("isArt"), $("isArtP")];
    const artImgs = artBoxes.map(box => {
      const im = new Image();
      im.alt = "";
      im.onload = () => { box.textContent = ""; box.appendChild(im); };
      im.onerror = () => { if (im.parentNode) { im.remove(); box.textContent = "♪"; } };
      return im;
    });
    function setArt() {
      const s = current();
      artBoxes.forEach((box, i) => {
        const im = artImgs[i];
        if (!s || s.k === "file") { if (im.parentNode) im.remove(); box.textContent = "♪"; return; }
        im.src = "https://i.ytimg.com/vi/" + s.id + "/hqdefault.jpg";
      });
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
      if (v) startViz();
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
      fileUrl = URL.createObjectURL(playableBlob(rec));
      fileActive = true;
      audio.src = fileUrl; audio.load();
      fileReady = true;
      if (wantPlay) startKick();
    }
    function ensureFile() {
      if (isFile() && !fileReady && !fileLoading) loadFileSong(current(), ++fileToken);
    }
    const alive = () => fileActive && isFile();
    audio.addEventListener("playing", () => { if (alive()) { onState(1); connectAnalyser(); } });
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

    function addSong(id, title) {
      if (songs.some(s => s.k === "yt" && s.id === id)) { setMsg("That song is already in your list.", true); return false; }
      if (songs.length >= MAX_SONGS) { setMsg("Your list is full (" + MAX_SONGS + " songs). Remove one first.", true); return false; }
      songs.push({ k: "yt", id, title: title || "" });
      persist(); renderNow(); refreshList();
      if (!title) fillTitle(id);
      if (songs.length === 1) playTrack(0, true);      // first song starts playing
      return true;
    }

    // ---- uploading music from the device ----
    const isVideoFile = f => /^video\//.test(f.type) || (!f.type && VIDEO_EXT.test(f.name));
    const isAudioFile = f => /^audio\//.test(f.type) || AUDIO_EXT.test(f.name) || isVideoFile(f) || VIDEO_EXT.test(f.name);
    // A video file (mp4, mov, webm...) is played as audio only. Give the player an audio type so it
    // ignores the picture and treats the file like an mp3.
    function playableBlob(rec) {
      const t = rec.type || (rec.blob && rec.blob.type) || "", n = (rec.name || "").toLowerCase();
      if (/^audio\//.test(t)) return rec.blob;
      let type = "";
      if (/\.(mp4|m4v|mov|3gp)$/.test(n) || /^video\/(mp4|quicktime|x-m4v|3gpp)/.test(t)) type = "audio/mp4";
      else if (/\.webm$/.test(n) || /^video\/webm/.test(t)) type = "audio/webm";
      return type ? new Blob([rec.blob], { type }) : rec.blob;
    }
    // Check that this device can really play the sound of a video before saving it.
    function probePlayable(file) {
      return new Promise(res => {
        const a = new Audio();
        const url = URL.createObjectURL(playableBlob({ blob: file, type: file.type, name: file.name }));
        let done = false;
        const end = ok => {
          if (done) return; done = true; clearTimeout(timer);
          a.removeAttribute("src"); a.load(); URL.revokeObjectURL(url); res(ok);
        };
        const timer = setTimeout(() => end(true), 8000);       // very slow device: assume it is fine
        a.preload = "metadata";
        a.addEventListener("loadedmetadata", () => end(true));
        a.addEventListener("error", () => end(false));
        a.src = url;
      });
    }
    const cleanName = n => n.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || "Your music";
    const newId = () => "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let uploading = false;
    async function addFiles(files) {
      if (uploading || !files.length) return;
      uploading = true; $("isUpload").disabled = true;
      let added = 0, notAudio = 0, dupes = 0, full = false, failed = "";
      const cantPlay = [];
      for (const f of files) {
        if (songs.length >= MAX_SONGS) { full = true; break; }
        if (!isAudioFile(f)) { notAudio++; continue; }
        const title = cleanName(f.name);
        if (songs.some(s => s.k === "file" && s.title === title && s.size === f.size)) { dupes++; continue; }
        setMsg("Saving " + f.name + "…");
        const video = isVideoFile(f) || (!/^audio\//.test(f.type) && VIDEO_EXT.test(f.name));
        if (video && !(await probePlayable(f))) { cantPlay.push(f.name); continue; }
        const id = newId();
        try {
          await idbPut({ id, blob: f, name: f.name, type: f.type, size: f.size, added: Date.now() });
        } catch (e) {
          failed = e && e.name === "QuotaExceededError"
            ? "Not enough free storage on this device for " + f.name + "."
            : "This browser could not save the music here.";
          break;
        }
        songs.push({ k: "file", id, title, size: f.size, video });
        added++;
        persist(); renderNow(); refreshList();
        if (songs.length === 1) playTrack(0, true);
      }
      if (added) { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }
      const bits = [];
      if (added) bits.push("Added " + added + (added === 1 ? " song." : " songs.") + " Saved on this device.");
      if (dupes) bits.push(dupes + " already in your list.");
      if (cantPlay.length) bits.push((cantPlay.length === 1 ? cantPlay[0] : cantPlay.length + " videos") + " can't be played as audio on this device.");
      if (notAudio) bits.push(notAudio + (notAudio === 1 ? " file is" : " files are") + " not music.");
      if (full) bits.push("List is full (" + MAX_SONGS + " songs).");
      if (failed) bits.push(failed);
      setMsg(bits.join(" ") || "Nothing was added.", !!(failed || full || (notAudio && !added) || (dupes && !added) || (cantPlay.length && !added)));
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
      $("isRHead").hidden = true;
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
          sub.textContent = gone ? "File missing. Upload it again." : (s.video ? "Audio from video" : "On this device") + (s.size ? ", " + mb(s.size) : "");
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
    }
    function refreshList() { if (!editing) return; if (searchView) renderResults(); else renderList(); }

    // ---- YouTube search ----
    const SEARCH_CACHE = "routineIslandSearch_v1";
    let searchView = false, results = [], lastQuery = "", searching = false;
    const decodeHtml = t => { const a = document.createElement("textarea"); a.innerHTML = t; return a.value; };
    const isoSecs = iso => {
      const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || "");
      return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
    };
    const cacheRead = q => {            // the same search within a day costs nothing
      try { const e = JSON.parse(localStorage.getItem(SEARCH_CACHE) || "{}")[q]; if (e && Date.now() - e.t < 864e5) return e.r; } catch (x) {}
      return null;
    };
    const cacheWrite = (q, r) => {
      try {
        const c = JSON.parse(localStorage.getItem(SEARCH_CACHE) || "{}");
        c[q] = { t: Date.now(), r };
        Object.keys(c).sort((a, b) => c[b].t - c[a].t).slice(30).forEach(k => delete c[k]);
        localStorage.setItem(SEARCH_CACHE, JSON.stringify(c));
      } catch (x) {}
    };
    const cleanResults = list => (Array.isArray(list) ? list : []).filter(r => r && ID_RE.test(r.id)).slice(0, 15)
      .map(r => ({ id: r.id, title: String(r.title || "").slice(0, 150), channel: String(r.channel || "").slice(0, 60), secs: +r.secs || 0 }));
    const failKind = reason => /quota|limit/i.test(reason) ? "quota"
      : /key|referer|access|forbidden|disabled/i.test(reason) ? "config" : "fail";

    async function apiSearch(q) {
      if (YT_SEARCH.proxy) {
        const r = await fetch(YT_SEARCH.proxy.replace(/\/+$/, "") + "/?q=" + encodeURIComponent(q));
        if (r.status === 429) throw new Error("quota");
        if (r.status === 403) throw new Error("config");
        if (!r.ok) throw new Error("fail");
        return cleanResults(await r.json());
      }
      const base = "https://www.googleapis.com/youtube/v3/";
      const sp = new URLSearchParams({ part: "snippet", type: "video", videoEmbeddable: "true", safeSearch: "strict",
        maxResults: "12", q, key: YT_SEARCH.apiKey });
      const r = await fetch(base + "search?" + sp);
      if (!r.ok) {
        let reason = "";
        try { const j = await r.json(); reason = j.error.errors[0].reason; } catch (x) {}
        throw new Error(failKind(reason));
      }
      const items = ((await r.json()).items || []).filter(x => x.id && x.id.videoId);
      const secs = {};
      if (items.length) {                               // one cheap extra call gives every video's length
        try {
          const r2 = await fetch(base + "videos?" + new URLSearchParams({
            part: "contentDetails", id: items.map(x => x.id.videoId).join(","), key: YT_SEARCH.apiKey }));
          if (r2.ok) ((await r2.json()).items || []).forEach(v => { secs[v.id] = isoSecs(v.contentDetails && v.contentDetails.duration); });
        } catch (x) {}
      }
      return cleanResults(items.map(x => ({ id: x.id.videoId, title: decodeHtml(x.snippet.title),
        channel: decodeHtml(x.snippet.channelTitle), secs: secs[x.id.videoId] || 0 })));
    }

    async function doSearch(q) {
      if (searching) return;
      const key = q.toLowerCase().replace(/\s+/g, " ");
      lastQuery = q; searchView = true; results = []; searching = true;
      $("isSave").disabled = true;
      setMsg("Searching…"); renderResults();
      try {
        let r = cacheRead(key);
        if (!r) { r = await apiSearch(q); cacheWrite(key, r); }
        results = r;
        setMsg(r.length ? "Tap a song to play it, or tap + to add it." : "No results. Try different words.", !r.length);
      } catch (e) {
        results = [];
        const kind = e && e.message;
        setMsg(kind === "quota" ? "Search has reached its limit for today. Paste a link, or try again tomorrow."
          : kind === "config" ? "Search is not set up correctly yet. Ask the site owner."
          : navigator.onLine === false ? "You are offline. Search needs the internet."
          : "Search did not work. Check your internet and try again.", true);
      }
      searching = false; $("isSave").disabled = false;
      if (searchView) renderResults();
    }

    function renderResults() {
      const top = listEl.scrollTop;
      listEl.textContent = "";
      $("isRHead").hidden = false;
      if (searching || !results.length) {
        const p = document.createElement("p");
        p.className = "none";
        p.textContent = searching ? "Searching…" : "Nothing to show.";
        listEl.appendChild(p);
        return;
      }
      results.forEach(r => {
        const inList = songs.some(x => x.k === "yt" && x.id === r.id);
        const item = document.createElement("div");
        item.className = "item" + (current() && current().id === r.id ? " cur" : "");
        item.setAttribute("role", "listitem");

        const pick = document.createElement("button");
        pick.type = "button"; pick.className = "pick";
        pick.setAttribute("aria-label", "Play " + r.title);
        const im = new Image();
        im.alt = ""; im.loading = "lazy"; im.src = "https://i.ytimg.com/vi/" + r.id + "/default.jpg";
        const nm = document.createElement("span");
        nm.className = "nm";
        const t = document.createElement("span"); t.className = "t"; t.textContent = r.title;
        const sub = document.createElement("span"); sub.className = "s";
        sub.textContent = r.channel + (r.secs ? ", " + fmt(r.secs) : "");
        nm.append(t, sub);
        pick.append(im, nm);
        pick.onclick = () => playResult(r);

        const add = document.createElement("button");
        add.type = "button"; add.className = "act";
        add.disabled = inList;
        add.setAttribute("aria-label", (inList ? "Already in your list: " : "Add ") + r.title);
        add.innerHTML = inList
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
        add.onclick = () => { if (addSong(r.id, r.title)) setMsg("Added \u201C" + (r.title.length > 40 ? r.title.slice(0, 40) + "…" : r.title) + "\u201D."); };

        item.append(pick, add);
        listEl.appendChild(item);
      });
      listEl.scrollTop = top;
    }
    $("isBackBtn").onclick = () => { searchView = false; setMsg(); renderList(); };
    function playResult(r) {
      let i = songs.findIndex(x => x.k === "yt" && x.id === r.id);
      if (i < 0) { if (!addSong(r.id, r.title)) return; i = songs.findIndex(x => x.k === "yt" && x.id === r.id); }
      errorSkips = 0;
      if (i !== index) playTrack(i, true); else pickSong(i);
    }

    // ---- songs panel ----
    function setMsg(text, bad) {
      msgEl.textContent = text || HINT;
      msgEl.classList.toggle("bad", !!bad);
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
      } else { input.value = ""; searchView = false; $("isRHead").hidden = true; syncSaveLabel(); }
    }
    const saveBtn = $("isSave");
    input.placeholder = searchOn ? "Enter song name" : "Paste a YouTube link";
    function syncSaveLabel() {
      const t = input.value.trim();
      saveBtn.textContent = searchOn && t && !parseYouTube(t) ? "Search" : "Add";
    }
    function submit() {
      const text = input.value.trim();
      if (!text) { setMsg(searchOn ? "Type a song name to search, or paste a YouTube link." : "Paste a YouTube link first.", true); input.focus(); return; }
      const id = parseYouTube(text);
      if (id) {
        searchView = false; if (editing) renderList();
        if (addSong(id)) { input.value = ""; syncSaveLabel(); setMsg("Added. Tap a song to play it."); }
        return;
      }
      if (!searchOn) { setMsg("That is not a YouTube video link. Try again.", true); input.focus(); return; }
      doSearch(text);
    }
    $("isList").onclick = () => setEditing(!editing);
    $("isSave").onclick = submit;
    input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    input.addEventListener("input", () => { if (!searching) setMsg(); syncSaveLabel(); });

    // ---- open / close (keyboard accessible) ----
    let loadTimer = null;
    function setOpen(o) {
      island.classList.toggle("open", o);
      pill.setAttribute("aria-expanded", String(o));
      clearTimeout(loadTimer);
      if (o) {
        // Start the YouTube player after the open animation has finished, so it never competes with it.
        loadTimer = setTimeout(() => { if (island.classList.contains("open")) loadFrame(); }, 450);
      } else setEditing(false);
    }
    pill.addEventListener("click", () => setOpen(true));
    pill.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); $("isPP").focus({ preventScroll: true }); }
    });
    card.addEventListener("click", e => {                 // tap on an empty part of the card closes it
      if (e.target.closest("button,.seek,input")) return;
      setOpen(false);
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !island.classList.contains("open")) return;
      if (editing) { setEditing(false); $("isList").focus({ preventScroll: true }); }
      else { setOpen(false); pill.focus({ preventScroll: true }); }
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

    // ---- real visualizer ----
    // It reads the actual sound of uploaded music. (YouTube plays inside YouTube's own frame, which no
    // website is allowed to listen to, so YouTube songs get the glow but no bars.)
    let actx = null, analyser = null, freqData = null, srcNode = null, elemSrc = null, linkedUrl = null;
    function ensureAudioContext() {
      if (!songs.some(x => x.k === "file")) return;
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { actx = new AC(); } catch (e) { return; }
      }
      if (actx.state === "suspended") actx.resume().catch(() => {});
    }
    ["click", "touchend", "keydown"].forEach(ev => island.addEventListener(ev, ensureAudioContext, true));
    function connectAnalyser() {
      if (!actx || actx.state !== "running" || !fileUrl || linkedUrl === fileUrl) return;
      try {
        if (!analyser) {
          analyser = actx.createAnalyser();
          analyser.fftSize = 256; analyser.smoothingTimeConstant = .7;
          freqData = new Uint8Array(analyser.frequencyBinCount);
        }
        const cap = audio.captureStream || audio.mozCaptureStream;
        if (cap) {                                   // listen to a copy: the sound itself is never rerouted
          const st = cap.call(audio);
          if (!st.getAudioTracks().length) return;
          if (srcNode) { try { srcNode.disconnect(); } catch (e) {} }
          srcNode = actx.createMediaStreamSource(st);
          srcNode.connect(analyser);
        } else if (!elemSrc && !bgPlay) {            // Safari: has to sit in the sound path
          elemSrc = actx.createMediaElementSource(audio);
          elemSrc.connect(analyser); analyser.connect(actx.destination);
        } else if (!elemSrc) return;
        linkedUrl = fileUrl;
      } catch (e) {}
      startViz();
    }

    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const NB = 28, lv = new Float32Array(NB);
    // bars are spaced on a log scale (low notes get more room, as in real music), from bin 1 to bin 96 of 128
    const binLo = [], binHi = [];
    for (let k = 0; k < NB; k++) {
      const lo = Math.round(Math.pow(96, k / NB)), next = Math.round(Math.pow(96, (k + 1) / NB));
      binLo.push(Math.min(127, lo)); binHi.push(Math.min(127, Math.max(lo, next - 1)));
    }
    let vizRaf = 0, lastDraw = 0, lastOpen = null;
    function fitCanvas(cv) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5), w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return 0;
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv._g = null; }
      return dpr;
    }
    function paintBars(cv, strength) {
      const dpr = fitCanvas(cv);
      if (!dpr) return;
      const g = cv.getContext("2d"), W = cv.width, H = cv.height;
      if (!cv._g) {
        cv._g = g.createLinearGradient(0, H, 0, 0);
        cv._g.addColorStop(0, "rgba(52,211,153,.85)"); cv._g.addColorStop(1, "rgba(52,211,153,.1)");
      }
      g.clearRect(0, 0, W, H);
      g.fillStyle = cv._g;
      const pad = 12 * dpr, gap = 3 * dpr, bw = (W - pad * 2 - gap * (NB - 1)) / NB;
      for (let k = 0; k < NB; k++) {
        if (lv[k] < .012) continue;
        const h = Math.max(2 * dpr, lv[k] * H * strength);
        g.fillRect(pad + k * (bw + gap), H - h, bw, h);
      }
    }
    function clearBars(cv) { const g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height); }
    function vizTick(ts) {
      vizRaf = requestAnimationFrame(vizTick);
      if (ts - lastDraw < 30) return;                 // about 30 frames a second: smooth and easy on old phones
      lastDraw = ts;
      const live = audible && analyser && isFile() && !reduce;
      if (live) analyser.getByteFrequencyData(freqData);
      let any = false;
      for (let k = 0; k < NB; k++) {
        let target = 0;
        if (live) {                                     // each bar = the loudest frequency in its band
          let m = 0;
          for (let b = binLo[k]; b <= binHi[k]; b++) if (freqData[b] > m) m = freqData[b];
          target = Math.min(1, Math.pow(m / 255, 1.5) * (1 + .9 * k / NB));
        }
        lv[k] += (target - lv[k]) * (target > lv[k] ? .7 : .22);
        if (lv[k] > .012) any = true;
      }
      const open = island.classList.contains("open");
      if (open !== lastOpen) { clearBars(open ? cvP : cvC); lastOpen = open; }
      paintBars(open ? cvC : cvP, open ? .8 : .95);
      if (!live && !any) stopViz();
    }
    function startViz() { if (!vizRaf && !reduce && audible) vizRaf = requestAnimationFrame(vizTick); }
    function stopViz() { cancelAnimationFrame(vizRaf); vizRaf = 0; clearBars(cvC); clearBars(cvP); }

    // ---- initial state ----
    paintProgress(0, 0);
    renderNow();
    checkSavedFiles();
    if (isFile()) loadFileSong(current(), ++fileToken);     // have the file ready so Play responds instantly

  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
