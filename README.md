# Qobuz in Mochy (FLAC) — adapter fix

## Why HTTP 200 was failing
Mochy requests `/search` and expects JSON shaped like `{ "tracks": [...] }`. The Hires Taco website is not a Mochy-compatible source server, so its homepage can return HTTP 200 while still returning the wrong response.

## What this package includes
- `manifest.json` — Mochy web module metadata
- `icon.jpg` and `banner.jpg` — your two original images, unchanged
- `worker.js` — Cloudflare Worker adapter that translates Mochy `/search` and `/stream/{id}` requests into Hires Taco API requests and proxies audio through `/audio/{id}`.
- `README.md` — these deployment steps

## Important: one deployment step is required
A Mochy web module needs a reachable HTTPS server. I cannot deploy to your Cloudflare account from here, so the adapter is included as source code; this ZIP is not a magically hosted server.

1. Open Cloudflare Dashboard → Workers & Pages → Create → Worker.
2. Replace the sample Worker code with `worker.js`, then Deploy.
3. Copy the deployed `https://<your-worker>.<your-subdomain>.workers.dev` URL.
4. Edit `manifest.json`: replace `https://YOUR-WORKER-URL.workers.dev` in `url` with your deployed Worker URL.
5. Re-zip the module files with `manifest.json` at the ZIP root, then import the ZIP into Mochy.
6. Test `/manifest.json` and `/search?q=espresso` in a browser. `/search` must return JSON with a `tracks` array. Then test a song in Mochy.

The module's manifest `url` is deliberately a placeholder until the Worker has been deployed. Do not install it before replacing the placeholder.

## Quality
Qobuz-DL API quality IDs: 6 = 16-bit/44.1 kHz FLAC, 7 = 24-bit/96 kHz FLAC, 27 = 24-bit/192 kHz FLAC. The adapter proxies the media stream and forwards byte-range requests for seeking.

## Verification
The package structure, JSON, ZIP integrity, and JavaScript syntax are checked. I have not live-tested the Hires Taco endpoints or deployed this Worker; upstream service behavior, authorization, and returned media URLs still need to be confirmed.
