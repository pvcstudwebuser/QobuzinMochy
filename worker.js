/*
 * Qobuz in Mochy (FLAC) — Cloudflare Worker adapter
 *
 * Endpoints:
 *   GET /manifest.json
 *   GET /search?q=...
 *   GET /stream/{trackId}
 *   GET /audio/{trackId}
 *
 * Hires Taco API:
 *   /api/get-music?q=...&offset=0&limit=...
 *   /api/download-music?track_id=...&quality=6|7|27
 */

const HIRES = "https://hires-taco.onrender.com";
const MODULE_ID = "qobuz-in-mochy-flac";
const MODULE_NAME = "QobuzinMochy";

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
      ...extraHeaders
    }
  });
}

function str(v, fallback = "") {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return fallback;
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function unwrap(v) {
  return v && v.data !== undefined ? v.data : v;
}


async function getJson(url) {
  const r = await fetch(url, {
    headers: { accept: "application/json" },
    redirect: "follow"
  });

  const text = await r.text();
  let body;

  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(
      "Hires Taco returned invalid JSON (HTTP " +
        r.status +
        "): " +
        text.slice(0, 200)
    );
  }

  if (!r.ok) {
    throw new Error(
      "Hires Taco API returned HTTP " + r.status
    );
  }

  if (body && body.success === false) {
    throw new Error(
      str(
        body.error || body.message,
        "Hires Taco request failed"
      )
    );
  }

  return unwrap(body);
}



function extractRows(data) {
  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.tracks?.items))
    return data.tracks.items;

  if (Array.isArray(data?.tracks))
    return data.tracks;

  if (Array.isArray(data?.albums?.items))
    return data.albums.items;

  if (Array.isArray(data?.albums))
    return data.albums;

  if (Array.isArray(data?.items))
    return data.items;

  if (Array.isArray(data?.results))
    return data.results;

  return [];
}


function qualityId(requested, raw = {}) {
  const q = str(requested, "LOSSLESS").toUpperCase();

  if (q === "HI_RES_LOSSLESS") return 27;

  // Lossless-only source; do not silently downgrade to MP3.
  return 6;
}

function mapTrack(t) {
  const album =
    t?.album && typeof t.album === "object" ? t.album : {};

  const performer =
    t?.performer && typeof t.performer === "object"
      ? t.performer
      : {};

  const image =
    album.image && typeof album.image === "object"
      ? album.image
      : {};

  const bits = num(
    t?.maximum_bit_depth ?? album.maximum_bit_depth,
    16
  );

  const rate = num(
    t?.maximum_sampling_rate ?? album.maximum_sampling_rate,
    44.1
  );

  return {
    id: String(t.id),
    title: str(t.title, "Unknown title"),
    artist: str(
      performer.name,
      str(t.artist, "Unknown artist")
    ),
    album: str(
      album.title,
      str(t.albumTitle, "")
    ),
    duration: num(t.duration, 0),
    isrc: str(t.isrc, "") || undefined,
    codec: "FLAC",
    quality: bits >= 24 ? "HI_RES_LOSSLESS" : "LOSSLESS",
    sampleRate: Math.round(rate * 1000),
    bitDepth: bits,
    artwork:
      str(
        image.large,
        str(image.thumbnail, str(t.cover, ""))
      ) || undefined
  };
}

async function search(q, limit) {
  const url =
    HIRES +
    "/api/get-music?q=" +
    encodeURIComponent(q) +
    "&offset=0&limit=" +
    encodeURIComponent(String(limit));

  const data = await getJson(url);

  return extractRows(data)
    .filter(
      t =>
        t &&
        t.id !== undefined &&
        t.id !== null &&
        t.title &&
        t.streamable !== false
    )
    .slice(0, limit)
    .map(mapTrack);
}

async function resolveDownload(trackId, quality) {
  const choices =
    Number(quality) === 27
      ? [27, 7, 6]
      : [Number(quality) || 6];

  let lastError;

  for (const qid of choices) {
    try {
      const url =
        HIRES +
        "/api/download-music?track_id=" +
        encodeURIComponent(trackId) +
        "&quality=" +
        encodeURIComponent(String(qid));

      const data = await getJson(url);

      const mediaUrl = str(
        data?.url ||
          data?.download_url ||
          data?.downloadUrl ||
          data?.streamUrl
      );

      if (/^https:\/\//i.test(mediaUrl)) {
        return { mediaUrl, quality: qid };
      }

      lastError = new Error(
        "Hires Taco did not return a direct HTTPS audio URL for quality " +
          qid
      );
    } catch (e) {
      lastError = e;
    }
  }

  throw lastError || new Error("No FLAC quality was available");
}

function corsHeaders(extra = {}) {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, HEAD, OPTIONS",
    "access-control-allow-headers": "Range, Content-Type",
    ...extra
  };
}

export default {
  async fetch(request) {
    const u = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    try {
      if (u.pathname === "/manifest.json") {
        return json({
          {
  id: "qobuz-in-mochy-flac",
  id: "qobuz-in-mochy-flac",
  name: "QobuzinMochy",
  version: "1.0.1",
  description: "Stream Qobuz on Mochy (without any account🤑✌️)",
  author: "baconhd",
  category: "sources",
  subcategory: "stream",
  flairs: [
    "qobuz",
    "lossless",
    "flac"
  ],
  icon: "https://raw.githubusercontent.com/pvcstudwebuser/QobuzinMochy/main/icon.png",
  banner: "https://raw.githubusercontent.com/pvcstudwebuser/QobuzinMochy/main/banner.jpg",
  url: "https://qobuz-mochy-adapter.anywayisbaconispro7.workers.dev/",
  resources: [
    "search",
    "stream"
  ],
  domains: [
    "qobuz-mochy-adapter.anywayisbaconispro7.workers.dev"
  ],
  allowDownloads: true,
  checkValidLossless: false
});

      if (u.pathname === "/search") {
        const q = str(u.searchParams.get("q")).trim();

        if (!q) {
          return json({ tracks: [] });
        }

        const requestedLimit = Number.parseInt(
          u.searchParams.get("limit") || "10",
          10
        );

        const limit = Number.isFinite(requestedLimit)
          ? Math.max(5, Math.min(10, requestedLimit))
          : 10;

        const tracks = await search(q, limit);

        return json({ tracks });
      }

      const streamMatch = u.pathname.match(
        /^\/stream\/([^/]+)\/?$/
      );

      if (streamMatch) {
        const trackId = decodeURIComponent(streamMatch[1]);
        const q = u.searchParams.get("quality") || "LOSSLESS";
        const qid = qualityId(q);

        return json({
          url:
            u.origin +
            "/audio/" +
            encodeURIComponent(trackId) +
            "?quality=" +
            encodeURIComponent(q),
          format: "flac",
          codec: "flac",
          quality:
            qid === 6 ? "LOSSLESS" : "HI_RES_LOSSLESS",
          sampleRate: qid === 27 ? 192000 : 44100,
          bitDepth: qid === 6 ? 16 : 24
        });
      }

      const audioMatch = u.pathname.match(
        /^\/audio\/([^/]+)\/?$/
      );

      if (audioMatch) {
        const trackId = decodeURIComponent(audioMatch[1]);
        const q = u.searchParams.get("quality") || "LOSSLESS";
        const qid = qualityId(q);

        const resolved = await resolveDownload(trackId, qid);
        const mediaUrl = resolved.mediaUrl;

        const headers = new Headers();
        const range = request.headers.get("range");

        if (range) {
          headers.set("range", range);
        }

        const media = await fetch(mediaUrl, {
          method: request.method === "HEAD" ? "HEAD" : "GET",
          headers,
          redirect: "follow"
        });

        const responseHeaders = new Headers(corsHeaders());

        for (const key of [
          "content-type",
          "content-length",
          "content-range",
          "accept-ranges",
          "etag",
          "last-modified"
        ]) {
          const value = media.headers.get(key);

          if (value) {
            responseHeaders.set(key, value);
          }
        }

        if (!responseHeaders.get("content-type")) {
          responseHeaders.set("content-type", "audio/flac");
        }

        return new Response(
          request.method === "HEAD" ? null : media.body,
          {
            status: media.status,
            headers: responseHeaders
          }
        );
      }

      return json(
        {
          error:
            "Not found. Use /manifest.json, /search, /stream/{id}."
        },
        404
      );
    } catch (e) {
      return json(
        { error: str(e?.message, "Adapter error") },
        502
      );
    }
  }
};
