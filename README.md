# Command

A private, slash-command media and tools site. Static frontend (`public/`, no build step) plus small Vercel serverless functions (`api/`). No dependencies.

## Deployy
1. Push this folder to GitHub, import the repo in Vercel (framework preset: Other). `vercel.json` already sets `public/` as the output directory.
2. Add environment variables (Project Settings > Environment Variables, see `.env.example`): `APP_PASSWORD` (use a long passphrase; without it the site is open to anyone with the URL), and the three `MS_*` values below for OneDrive.
3. Local run: `npm i -g vercel && vercel dev`.

## OneDrive setup (one time)
1. Azure portal > App registrations > New registration. Account type: personal accounts (or "any directory and personal accounts"). No redirect URI.
2. Authentication > Advanced settings > **Allow public client flows = Yes**.
3. API permissions > Microsoft Graph > Delegated: `Files.Read` (and `offline_access`). No client secret is used.
4. `node scripts/get-refresh-token.mjs <CLIENT_ID> consumers` (use `organizations` or your tenant id for work/school accounts). Sign in at the URL it prints.
5. Set `MS_CLIENT_ID`, `MS_REFRESH_TOKEN`, `MS_TENANT` in Vercel, then redeploy.

Use sharing links to **single files** from the account you signed in with. Folder links cannot be played. If a refresh token goes unused for 90 days, rerun step 4.

## Cloudinary setup (alternative to OneDrive)
1. Upload your audio/video in the Cloudinary console (Media Library). Set the upload **Access mode / delivery type to "Authenticated"** (e.g. via an upload preset) so files are not public. Audio and video are both Cloudinary's "video" resource type.
2. In Vercel set `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_API_SECRET` (and `CLOUDINARY_SIG_ALGO=sha256` only if your account uses SHA-256 signatures), then redeploy.
3. In `library.json` use `"src":"cloudinary:folder/file.mp4"` (public ID + extension). To list what you uploaded: `node scripts/cloudinary-list.mjs [folder]` (needs `CLOUDINARY_API_KEY` locally) and paste the output.

The cloud name, public IDs and API secret stay on the server. `/api/stream` signs the URL on demand and redirects, so playback goes browser to Cloudinary with Range seeking. Note the signed URL is visible in the browser's network tab while it plays, and Cloudinary's free plan caps video size (check your plan). If you set `CLOUDINARY_DELIVERY=upload`, files are public to anyone who learns the URL.

## Uploading from the site (`/upload`)
Type `/upload` (or `/upload movie`), pick a file, add a title/artist, press Upload. The file goes **straight from your browser to Cloudinary** (chunked for big files, with a progress bar), is stored as *Authenticated* (private) and tagged `command-app`. The library lists everything with that tag next to `library.json`, so uploads survive redeploys and show up on every device.

Settings needed in Vercel (see `.env.example`), then redeploy:
1. `APP_PASSWORD` is **required** for uploads. Without it the endpoint refuses, since anyone with the URL could otherwise fill your Cloudinary account.
2. `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (Cloudinary Dashboard > Settings > API Keys). The key and secret are used only on the server: to sign each upload and to list the uploaded files.
3. Nothing to configure in Cloudinary itself: no upload preset is needed because uploads are signed.

Limits and formats: Cloudinary's free plan caps video file size (about 100 MB per file; check your plan). Use MP3/M4A for music and MP4 (H.264/AAC) for video so every browser can play it; the page warns before uploading a format your browser cannot play. Files are not deleted by the site: remove them in the Cloudinary Media Library.

## Adding media
Edit `library.json` only (`music`, `video`, `movie`): `{"id":"unique","title":"…","artist":"…","cover":"https://…","duration":215,"src":"direct URL or OneDrive link"}`. `src` can be a direct URL, a OneDrive link or `cloudinary:public_id.ext`. Only `id`, `title`, `src` are required. Source URLs stay on the server; the browser gets only the id.

## Commands
`/music /video /movie [search]`, `/upload [music|video|movie]`, `/w <site>` (open a site full screen; × or Esc closes), `/play [name]`, `/pause /stop /next /previous /shuffle /repeat /volume n`, `/playlist [new|add|play] name`, `/tools`, `/help`. Tab completes, arrows choose. Playlists and video resume positions are stored in this browser's localStorage.
Video keys: space/k, ←/→ 5s, j/l 10s, ↑/↓ volume, f fullscreen, m mute, `<` `>` speed, Esc close.

**Add a tool:** create `public/js/tools/yours.js` exporting `{name, aliases, description, run(args, ctx)}`, import it in `tools/index.js`. It is then `/yours`, with suggestions and `/help` entry. Input is never evaluated; only registered commands run.

## How OneDrive playback works (and its limits)
- A OneDrive sharing link is a web page, not a media file, so `<audio>`/`<video>` cannot play it. The documented route is Microsoft Graph: `GET /shares/{encoded link}/driveItem` with a delegated token returns `@microsoft.graph.downloadUrl`, a short-lived (about an hour), pre-authenticated file URL that supports HTTP Range.
- `/api/stream?id=…` resolves that URL on demand and answers with a 302. The browser then streams from Microsoft directly: progressive playback, seeking via Range, no full download, and no file bytes through Vercel (so no function size/time limits). Media elements need no CORS for this.
- Tokens and secrets exist only in Vercel env vars and function memory. Expired/revoked links, folder links, auth failures and unconfigured credentials return a specific message in the UI.
- Browser formats: MP4 (H.264/AAC), WebM, MP3, M4A/AAC, OGG. MKV, HEVC and most FLAC/ALAC will not play in all browsers; convert them.
- Personal OneDrive does not support app-only (client-credentials) access, hence the delegated refresh token.

## Privacy, honestly
- Microsoft sees your IP, browser and which file is fetched (it is their file host). Vercel sees every API call. Your network, and any managed-device or organisation tooling, can still see the domains and traffic volume. Nothing here hides or evades monitoring, and Cloudinary does not change that: your network still sees traffic to `res.cloudinary.com`.
- The page loads no third-party scripts, fonts or analytics. Cover images are fetched from whatever host you list.
- Anyone who can open the player can see the redirect target in their network tab. The password gate is what keeps strangers out; there is no rate limiting on it, so choose a long passphrase (Vercel Firewall can add limits). Preview deployments may additionally sit behind Vercel's Deployment Protection.

## `/w` (embedded site view)
`/w youtube.com` opens that site full screen inside the page, in a sandboxed `<iframe>`, with a close button top-right (also Esc, or the back gesture/button). It's a thin, styled frame around an ordinary browser-loaded page — not a separate browser engine — so:
- **What it does and doesn't do with data:** this app never sees the embedded page's traffic, cookies, or content — the browser loads the site directly, the same as any other iframe. The app stores no browsing history, no visited URLs, and sends none of it to any analytics; the only client-side storage anywhere in the app is `localStorage` for volume, playlists, and video resume position, none of which touches `/w`.
- **What it cannot do:** it does not hide activity from the operating system, the browser, the local network, or any monitoring installed on the device — DNS, firewall/proxy logs, and endpoint tools see this traffic exactly as they would for a normal tab, because it *is* a normal tab's network request. Treat a rented or managed PC as a PC its owner can see; nothing here changes that, and no configuration of this app can.
- **Sites that block embedding:** some sites (YouTube among them, depending on the page) send `X-Frame-Options`/CSP headers that refuse to render inside anyone else's page. A cross-origin iframe can't detect *why* it's blank, so after a few seconds `/w` shows a small "Open in new tab" hint rather than leaving a dead screen.

## Test status
Verified here: syntax of all files; command parsing, aliases, autocomplete, unknown commands and the calculator; the stream/library/login handlers against a **mocked** Microsoft Graph (request shape, token caching, redirects, error mapping, password cookie, no source URLs in the catalog).
**Not verified here:** real OneDrive playback (needs your credentials), and rendering in real browsers (desktop, iOS, Android: layout, fullscreen, autoplay, Range seeking). Sample MDN media are only for checking the interface and do not prove the OneDrive path. Check those on your deployment first.
