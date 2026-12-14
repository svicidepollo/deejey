<p align="center">
  <img src="packages/webui/public/favicon.svg" alt="Deejey icon" width="128" height="128" />
</p>

<h1 align="center">Deejey</h1>

<p align="center">
  A self-hosted music downloader, library manager and player with an Apple Music–style interface.<br />
  Deejey is built on <a href="https://github.com/bambanah/deemix">deemix</a>, and adds a library manager and a full player.
</p>

## What Deejey adds to deemix

**Your library, recognised**
- Scans your existing music folders (MP3, FLAC, M4A/AAC, OGG/Opus, WAV, AIFF, WMA) and indexes them by tags. Rescans only read files that changed.
- Matches Deezer search results, albums, artists, charts and favourites against what you already own, first by **ISRC** and then by artist, title and duration.
- Marks songs you own with **In Library** badges. Album pages show how much of the album you have ("7 of 12 songs already in your library") and a **Download Missing** button.
- **Skips songs you already own when downloading.** This is on by default and you can turn it off in Library Settings.
- Rescans automatically after downloads finish, and on a schedule you set.
- Album art loads fast while scrolling: covers (the `cover.jpg` deemix saves, or the art embedded in the file) are resized once to small thumbnails and kept in `<config>/cache/covers`. You can delete that folder at any time; thumbnails are simply made again when needed.
- Has a Duplicates view for songs that are in your library more than once. It marks the best-quality copy and has **Keep Only This**.
- **Get Info** on any song (its button, or right-click the row) shows its file path, format, bitrate and other copies.
- **Delete from Drive** works on any song, duplicate or whole album. It always asks first, and it permanently deletes the file (plus its `.lrc`, and any folder left with only artwork).

**Your own music, per account**
- Every account has its own **playlists**, **Loved Songs**, **Recently Played**, recent searches and play queue. Nobody else can see them, not even the master.
- Playlists can mix library songs and Deezer songs. You can rename and reorder them, and **Download Missing** grabs the songs you don't own yet.
- **Home** greets you with **Continue Playing** (it picks up where you stopped), quick picks, Recently Played, your playlists, your top artists, picks for you and what was recently added to the library.
- Deleting an account deletes its playlists and history.

**Discover new music**
- **Search** shows results as you type: a top result, songs you can play with one tap, artists, albums, playlists, and matches from your own library. Paste a Deezer or Spotify link to download it straight away.
- **Artist pages** have the artist's top songs, their whole discography (filter by albums, singles or compilations, with an "In Library" badge on what you own), similar artists and playlists they're in.
- **Made for You:** a **Discovery Mix** of songs you haven't heard yet, built from what you play, finish, skip, love and save. Recent listening counts more than old listening. It explains each pick ("Because you like …"), **Not Interested** hides a song for good, and **Save** turns the mix into a playlist.
- "Because you like …" similar artists, and new releases from artists you play.
- **Genres & Moods** pages (top songs, albums, artists and playlists per genre), new releases, top songs, popular artists and playlists, and charts by country.

**Works on phones**
- Bottom tab bar, a mini-player with a full-screen Now Playing, one tap to play, and a **⋯** menu on every song (Play Next, Add to Queue, Love, Add to Playlist, Go to Album/Artist, Download, Get Info, Delete).
- On phones and tablets, the lyrics button in Now Playing swaps the artwork for full-screen, time-synced lyrics while the controls stay in place (tap the small cover to get the artwork back).
- Album, playlist, artist and search pages are laid out for small screens: tap a song to play it, or the **⋯** button for everything else.
- Playback works in mobile browsers (iOS Safari included). The first tap anywhere in the app unlocks audio, so later songs (next in queue, Continue Playing, playlists) start reliably. If a song can't play, a message says why instead of failing silently. Previews are streamed through Deejey with seeking support, and on phones the equalizer only takes over the audio while it's turned on, so the phone's silent switch and lock screen behave normally.

**Accounts & security**
- Every visitor has to sign in. Nothing is reachable without an account, including the API, music streams and the live connection.
- **The first person to open Deejey creates the master account.** The master adds and deletes accounts, resets passwords, chooses who may delete files, and is the only one who can change library folders.
- Passwords are stored as salted scrypt hashes. Sign-ins last 30 days and survive restarts. Too many wrong passwords locks out that username from that IP for 15 minutes.
- Lost the master password? Stop Deejey, delete `users.json` from the config folder, and start it again. The next visitor sets up a new master.

**Built-in player**
- Plays your local files at full quality and Deezer previews (30 s), all in one queue.
- Shuffle, repeat, a Playing Next queue, and a full-screen Now Playing view.
- Media keys and OS media controls work through the Media Session API.
- **Lyrics:** time-synced, karaoke-style lyrics. Click a line to jump to it. Deejey looks for lyrics in this order: a `.lrc` file next to the song, lyrics embedded in the file's tags, Deezer (when you're logged in), then [LRCLIB](https://lrclib.net). You can turn off LRCLIB.
- **18-band graphic equalizer** from 55 Hz to 20 kHz with ±12 dB per band, a preamp, a live response curve, 24 built-in presets and your own saved presets.

**Apple Music–style UI**
- Sidebar navigation, a "now playing" bar with an LCD display, album grids and artist pages.
- Dark, light and purple themes.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| Ctrl + ← / → | Previous / next track |
| Shift + ← / → | Seek 10 s |
| Ctrl + ↑ / ↓ | Volume |
| L | Toggle lyrics |
| Q | Toggle Playing Next |
| E | Equalizer |
| F | Full-screen Now Playing |
| Esc | Close overlay |

## Running it

### With Docker (recommended for a home server)

```bash
DEEJEY_CONFIG_PATH=./config DEEJEY_MUSIC_PATH=/path/to/your/music docker compose up -d --build
```

Then open `http://<server>:6595`.

- Mount your **existing music library** as `/downloads`. Deejey indexes it and saves new downloads there.
- You can mount more folders (read-only is fine) and add them under **Library → Settings**.

A GitHub Actions workflow (`.github/workflows/docker.yml`) builds a multi-arch image and publishes it to `ghcr.io/<you>/<repo>` on every push to `main`.

### From source

Requires Node.js 24+ and pnpm (`corepack enable`).

```bash
pnpm install
pnpm turbo run build --filter=deemix-webui...
cd packages/webui
NODE_ENV=production node dist/main.js
```

Then open `http://localhost:6595`.

### Environment variables

Every `DEEJEY_*` variable also accepts the old `DEEMIX_*` name.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEEJEY_DATA_DIR` | OS config dir / `deejey` | Settings, accounts, library index (`library.json`, `deejey.json`) and each account's playlists and history (`userdata/`) |
| `DEEJEY_MUSIC_DIR` | `~/Music/Deejey Music` | Download folder; it is also indexed as part of your library |
| `DEEJEY_SERVER_PORT` | `6595` | HTTP port |
| `DEEJEY_HOST` | `127.0.0.1` | Bind address (use `0.0.0.0` to expose it on your network) |
| `DEEJEY_SINGLE_USER` | `false` | Single-user mode: one shared login for every client |
| `DEEJEY_GITHUB_REPO` | `svicidepollo/deejey` | Repo the update check reads (`owner/name`) |
| `DEEJEY_UPDATE_URL` | unset | Check this `package.json` URL instead of GitHub |
| `DEEJEY_TRUST_PROXY` | `loopback, linklocal, uniquelocal` | Which reverse proxies to trust for `X-Forwarded-*` (Express `trust proxy`) |

## Updates

Deejey checks GitHub on startup (Settings → Other → "Check for updates on startup"), and you can check by hand on the **About** page. It uses the newest GitHub Release if there is one. Otherwise it uses the `version` in `packages/webui/package.json` on `main`. To ship an update, bump that version and push, or publish a release tagged `vX.Y.Z`. Every install on an older version then shows an update badge.

## Deezer login

Downloading needs a Deezer ARL cookie, the same as deemix. Previews, the library and the player all work without one. This is separate from your Deejey account.

## Credits & license

Deejey is a fork of [bambanah/deemix](https://github.com/bambanah/deemix), which descends from the original deemix project. Synced lyrics fallback by [LRCLIB](https://lrclib.net).

Licensed under the **GNU GPL v3.0**; see [LICENSE.txt](LICENSE.txt). As a derivative of deemix, Deejey must stay under the GPL, and its source must stay available.
