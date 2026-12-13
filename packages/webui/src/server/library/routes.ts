import { canDeleteFiles, currentUser } from "@/auth/index.js";
import { sessionDZ } from "@/deemixApp.js";
import { logger } from "@/helpers/logger.js";
import type { Application, Request, Response } from "express";
import fs from "fs";
import got from "got";
import type { Library } from "./library.js";
import { getLyrics } from "./lyrics.js";

const api = (path: string) => `*/api${path}`;

const coverCache = new Map<string, { type: string; data: Buffer } | null>();
const COVER_CACHE_MAX = 300;

const PREVIEW_HOSTS = [/(^|\.)dzcdn\.net$/i, /(^|\.)deezer\.com$/i, /^p\.scdn\.co$/i];

/** Streams a Deezer preview through this server (same origin, so the equalizer can process it) */
export function proxyAudio(rawUrl: string, req: Request, res: Response) {
	let url: URL;
	try {
		url = new URL(rawUrl);
	} catch {
		return res.status(400).end();
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") return res.status(400).end();
	if (!PREVIEW_HOSTS.some((re) => re.test(url.hostname))) return res.status(403).end();

	const headers: Record<string, string> = {};
	if (req.headers.range) headers.range = String(req.headers.range);
	const upstream = got.stream(url.toString(), { headers, throwHttpErrors: false, retry: { limit: 1 } });
	upstream.on("response", (r) => {
		res.status(r.statusCode ?? 200);
		for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
			if (r.headers[h]) res.setHeader(h, r.headers[h] as string);
		}
		// Safari needs to know it can seek (it asks for byte ranges)
		if (!r.headers["accept-ranges"]) res.setHeader("accept-ranges", "bytes");
		res.setHeader("Cache-Control", "private, max-age=600");
	});
	upstream.on("error", (e) => {
		logger.warn(`Preview proxy error: ${e.message}`);
		if (!res.headersSent) res.status(502);
		res.end();
	});
	req.on("close", () => upstream.destroy());
	upstream.pipe(res);
}

export function registerLibraryApis(
	app: Application,
	library: Library,
	hooks: { onTracksDeleted?: (ids: string[]) => void } = {}
) {
	const deemix = () => app.get("deemix");

	/* ----- library overview / config ----- */

	app.get(api("/library/stats"), (_req, res) => {
		res.send({ ...library.getStats(), skipOwnedTracks: deemix().settings.skipOwnedTracks !== false });
	});

	app.get(api("/library/settings"), (_req, res) => {
		res.send({ ...library.config, skipOwnedTracks: deemix().settings.skipOwnedTracks !== false });
	});

	app.post(api("/library/settings"), (req, res) => {
		// Library folders decide what can be streamed and deleted, so only the master edits them
		if (currentUser(req)?.role !== "master")
			return res.status(403).send({ error: "Only the master account can change library settings" });
		const { folders, lrclib, autoScanMinutes, matchByTitle, skipOwnedTracks } = req.body ?? {};
		const partial: Record<string, unknown> = {};
		if (Array.isArray(folders)) partial.folders = folders;
		if (typeof lrclib === "boolean") partial.lrclib = lrclib;
		if (typeof matchByTitle === "boolean") partial.matchByTitle = matchByTitle;
		if (autoScanMinutes !== undefined) partial.autoScanMinutes = autoScanMinutes;
		const foldersChanged =
			Array.isArray(folders) && JSON.stringify(folders) !== JSON.stringify(library.config.folders);
		const config = library.saveConfig(partial);

		if (typeof skipOwnedTracks === "boolean") {
			const d = deemix();
			d.saveSettings({ ...d.settings, skipOwnedTracks }, d.plugins.spotify.getSettings());
		}
		if (foldersChanged) library.scan().catch(() => {});
		res.send({ ...config, skipOwnedTracks: deemix().settings.skipOwnedTracks !== false });
	});

	app.post(api("/library/scan"), (_req, res) => {
		library.scan().catch(() => {});
		res.send(library.status);
	});

	/* ----- browsing ----- */

	app.get(api("/library/tracks"), (_req, res) => res.send(library.listTracks()));

	app.get(api("/library/albums"), (_req, res) => res.send([...library.albums.values()]));

	app.get(api("/library/artists"), (_req, res) =>
		res.send([...library.artists.values()].sort((a, b) => a.name.localeCompare(b.name)))
	);

	app.get(api("/library/album/:id"), (req, res) => {
		const album = library.getAlbum(req.params.id);
		if (!album) return res.status(404).send({ error: "Album not found" });
		res.send(album);
	});

	app.get(api("/library/artist/:id"), (req, res) => {
		const artist = library.getArtist(req.params.id);
		if (!artist) return res.status(404).send({ error: "Artist not found" });
		res.send(artist);
	});

	app.get(api("/library/duplicates"), (_req, res) => res.send(library.findDuplicates()));

	app.get(api("/library/track/:id"), (req, res) => {
		const info = library.getTrackInfo(String(req.params.id));
		if (!info) return res.status(404).send({ error: "Track not found" });
		res.send(info);
	});

	/* ----- deleting files (master, or accounts the master allowed) ----- */

	app.post(api("/library/delete"), async (req, res) => {
		const user = currentUser(req);
		if (!canDeleteFiles(user))
			return res.status(403).send({ error: "Your account isn't allowed to delete files" });
		const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 5000) : [];
		if (!ids.length) return res.status(400).send({ error: "Nothing to delete" });
		logger.info(`Library: ${user!.username} is deleting ${ids.length} file(s)`);
		const result = await library.deleteTracks(ids);
		if (result.deleted.length) hooks.onTracksDeleted?.(result.deleted);
		res.send(result);
	});

	/* ----- ownership matching ----- */

	app.post(api("/library/match"), (req, res) => {
		const { tracks, albums } = req.body ?? {};
		res.send(library.match(Array.isArray(tracks) ? tracks : [], Array.isArray(albums) ? albums : []));
	});

	/* ----- audio streaming ----- */

	app.get(api("/library/stream/:id"), (req, res) => {
		const track = library.tracks.get(req.params.id);
		if (!track || !fs.existsSync(track.path)) return res.status(404).end();
		res.sendFile(track.path, { dotfiles: "allow", acceptRanges: true, maxAge: "1h" });
	});

	app.get(api("/library/cover/:id"), async (req: Request, res: Response) => {
		const id = String(req.params.id);
		const track = library.tracks.get(id) ?? library.tracks.get(library.albums.get(id)?.coverTrackId ?? "");
		if (!track) return res.status(404).end();

		const folderCover = library.coverFileFor(track.id);
		if (folderCover) return res.sendFile(folderCover, { dotfiles: "allow", maxAge: "1d" });

		if (!coverCache.has(track.id)) {
			let entry: { type: string; data: Buffer } | null = null;
			try {
				const { parseFile } = await import("music-metadata");
				const meta = await parseFile(track.path, { duration: false });
				const pic = meta.common.picture?.[0];
				if (pic) entry = { type: pic.format || "image/jpeg", data: Buffer.from(pic.data) };
			} catch {
				/* ignore */
			}
			if (coverCache.size >= COVER_CACHE_MAX) coverCache.delete(coverCache.keys().next().value!);
			coverCache.set(track.id, entry);
		}
		const cover = coverCache.get(track.id);
		if (!cover) return res.status(404).end();
		res.setHeader("Content-Type", cover.type.includes("/") ? cover.type : `image/${cover.type}`);
		res.setHeader("Cache-Control", "public, max-age=86400");
		res.end(cover.data);
	});

	/* ----- Deezer preview proxy (same-origin so the equalizer can process it) ----- */

	app.get(api("/preview"), (req, res) => proxyAudio(String(req.query.url), req, res));

	/* ----- lyrics ----- */

	app.get(api("/lyrics"), async (req, res) => {
		const q = req.query as Record<string, string>;
		const track = q.libId ? library.tracks.get(q.libId) ?? null : null;
		try {
			const result = await getLyrics({
				track,
				deezerId: q.deezerId,
				artist: q.artist,
				title: q.title,
				album: q.album,
				duration: q.duration ? Number(q.duration) : undefined,
				dz: sessionDZ[req.session.id],
				useLrclib: library.config.lrclib,
			});
			res.send(result);
		} catch (e: any) {
			logger.error(e);
			res.send({ source: "none", synced: null, plain: null });
		}
	});
}
