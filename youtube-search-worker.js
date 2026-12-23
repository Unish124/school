/**
 * youtube-search-worker.js: a tiny Cloudflare Worker that does the YouTube search for your player.
 *
 * Why use it instead of putting the API key in routine-audio.js?
 *   - the key stays secret (it lives in Cloudflare, not in a file anyone can read)
 *   - every student shares ONE cache: if 30 students search "lofi", Google is asked once, not 30 times
 *     (this matters because the free YouTube quota is only about 100 searches a day)
 *   - only your website is allowed to use it
 *
 * Setup: see YOUTUBE_SEARCH_SETUP.md. You need one secret named YT_API_KEY.
 */

// Websites that may use this Worker. Add your other addresses here if you have any.
const ALLOWED_ORIGINS = ["https://college.unish.info.np"];

const CACHE_SECONDS = 24 * 60 * 60;   // keep each search for one day

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const originOk = ALLOWED_ORIGINS.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": originOk ? origin : ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const json = (body, status = 200, extra = {}) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, "content-type": "application/json; charset=utf-8", ...extra },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "method" }, 405);
    if (origin && !originOk) return json({ error: "forbidden" }, 403);   // another website: refuse

    const q = (new URL(request.url).searchParams.get("q") || "").trim().replace(/\s+/g, " ").slice(0, 100);
    if (!q) return json([]);

    // 1) shared cache
    const cache = caches.default;
    const cacheKey = new Request("https://yt-search-cache.invalid/?q=" + encodeURIComponent(q.toLowerCase()));
    const hit = await cache.match(cacheKey);
    if (hit) return json(await hit.json(), 200, { "x-cache": "HIT" });

    if (!env.YT_API_KEY) return json({ error: "no key set" }, 500);

    // 2) ask YouTube
    const base = "https://www.googleapis.com/youtube/v3/";
    const sp = new URLSearchParams({
      part: "snippet", type: "video", videoEmbeddable: "true", safeSearch: "strict",
      maxResults: "12", q, key: env.YT_API_KEY,
    });
    const r = await fetch(base + "search?" + sp);
    if (!r.ok) {
      let reason = "";
      try { reason = (await r.json()).error.errors[0].reason || ""; } catch (e) {}
      if (/quota|limit/i.test(reason)) return json({ error: "quota" }, 429);
      if (r.status === 403 || r.status === 400) return json({ error: "config", reason }, 403);
      return json({ error: "upstream" }, 502);
    }
    const items = ((await r.json()).items || []).filter(x => x.id && x.id.videoId);

    // 3) one cheap extra call for the lengths of the videos
    const secs = {};
    if (items.length) {
      const r2 = await fetch(base + "videos?" + new URLSearchParams({
        part: "contentDetails", id: items.map(x => x.id.videoId).join(","), key: env.YT_API_KEY,
      }));
      if (r2.ok) {
        for (const v of (await r2.json()).items || []) {
          const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec((v.contentDetails || {}).duration || "");
          if (m) secs[v.id] = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
        }
      }
    }

    const decode = t => String(t || "")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const out = items.map(x => ({
      id: x.id.videoId,
      title: decode(x.snippet.title),
      channel: decode(x.snippet.channelTitle),
      secs: secs[x.id.videoId] || 0,
    }));

    // 4) remember it for everyone
    ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(out), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=" + CACHE_SECONDS },
    })));
    return json(out, 200, { "x-cache": "MISS" });
  },
};
