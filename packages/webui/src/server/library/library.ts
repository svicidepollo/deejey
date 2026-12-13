import { logger } from "@/helpers/logger.js";
import { createHash } from "crypto";
import fs from "fs";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "path";
import {
	cleanTag,
	normAlbum,
	normArtist,
	normIsrc,
	normTitle,
	primaryArtist,
	splitArtists,
} from "./normalize.js";

export const AUDIO_EXTENSIONS = new Set([
	".mp3",
	".flac",
	".m4a",
	".mp4",
	".aac",
	".ogg",
	".oga",
	".opus",
	".wav",
	".aif",
	".aiff",
	".wma",
	".alac",
	".ape",
	".wv",
]);

const COVER_NAMES = [
	"cover.jpg",
	"cover.jpeg",
	"cover.png",
	"folder.jpg",
	"folder.png",
	"front.jpg",
	"front.png",
	"albumart.jpg",
	"album.jpg",
];

export interface LibraryTrack {
	id: string;
	path: string;
	size: number;
	mtime: number;
	addedAt: number;
	title: string;
	artist: string;
	albumArtist: string;
	album: string;
	albumId: string;
	trackNo: number | null;
	discNo: number | null;
	year: number | null;
	genre: string;
	duration: number;
	isrc: string;
	format: string;
	lossless: boolean;
	bitrate: number | null;
	sampleRate: number | null;
	bitsPerSample: number | null;
	hasLrc: boolean;
}

export interface LibraryAlbum {
	id: string;
	title: string;
	artist: string;
	year: number | null;
	genre: string;
	trackCount: number;
	duration: number;
	coverTrackId: string;
	addedAt: number;
	lossless: boolean;
}

export interface LibraryArtist {
	id: string;
	name: string;
	albumCount: number;
	trackCount: number;
	coverTrackId: string;
}

export interface LibraryConfig {
	folders: string[];
	lrclib: boolean;
	autoScanMinutes: number;
	matchByTitle: boolean;
}

export interface ScanStatus {
	scanning: boolean;
	phase: "idle" | "listing" | "reading" | "done";
	processed: number;
	total: number;
	lastScan: number | null;
	lastDuration: number | null;
	error: string | null;
}

export interface MatchQuery {
	key: string;
	isrc?: string;
	title?: string;
	artist?: string;
	duration?: number;
}

export interface AlbumMatchQuery {
	key: string;
	title: string;
	artist: string;
}

type Emit = (key: string, data?: any) => void;

export const hashId = (s: string) =>
	createHash("sha1").update(s).digest("hex").slice(0, 16);

const DEFAULT_CONFIG = (musicDir: string): LibraryConfig => ({
	folders: musicDir ? [musicDir] : [],
	lrclib: true,
	autoScanMinutes: 30,
	matchByTitle: true,
});

export class Library {
	tracks = new Map<string, LibraryTrack>();
	byIsrc = new Map<string, string[]>();
	byTitleArtist = new Map<string, string[]>();
	byAlbum = new Map<string, string>();
	albums = new Map<string, LibraryAlbum>();
	artists = new Map<string, LibraryArtist>();
	config: LibraryConfig;
	status: ScanStatus = {
		scanning: false,
		phase: "idle",
		processed: 0,
		total: 0,
		lastScan: null,
		lastDuration: null,
		error: null,
	};

	private indexFile: string;
	private configFile: string;
	private emit: Emit;
	private rescanRequested = false;
	private autoTimer: NodeJS.Timeout | null = null;

	constructor(configFolder: string, defaultMusicDir: string, emit: Emit) {
		this.indexFile = join(configFolder, "library.json");
		this.configFile = join(configFolder, "deejey.json");
		this.emit = emit;
		this.config = this.loadConfig(defaultMusicDir);
		this.loadIndex();
		this.scheduleAutoScan();
	}

	/* ---------- persistence ---------- */

	private loadConfig(defaultMusicDir: string): LibraryConfig {
		const defaults = DEFAULT_CONFIG(defaultMusicDir);
		try {
			const raw = JSON.parse(fs.readFileSync(this.configFile, "utf-8"));
			return { ...defaults, ...raw };
		} catch {
			fs.writeFileSync(this.configFile, JSON.stringify(defaults, null, 2));
			return defaults;
		}
	}

	saveConfig(partial: Partial<LibraryConfig>) {
		const next = { ...this.config, ...partial };
		next.folders = (next.folders || [])
			.map((f) => String(f).trim())
			.filter(Boolean)
			.filter((f, i, arr) => arr.indexOf(f) === i);
		next.autoScanMinutes = Math.max(0, Number(next.autoScanMinutes) || 0);
		this.config = next;
		fs.writeFileSync(this.configFile, JSON.stringify(next, null, 2));
		this.scheduleAutoScan();
		return this.config;
	}

	private loadIndex() {
		try {
			const raw = JSON.parse(fs.readFileSync(this.indexFile, "utf-8"));
			for (const t of raw.tracks as LibraryTrack[]) {
				// Indexes written before v2 may hold NUL-separated / mis-decoded tag text
				if ((raw.version ?? 1) < 2) {
					t.title = cleanTag(t.title);
					t.artist = cleanTag(t.artist) || "Unknown Artist";
					t.albumArtist = albumArtistFrom(t.albumArtist) || primaryArtist(t.artist);
					t.album = cleanTag(t.album);
					t.genre = cleanTag(t.genre);
					t.albumId = hashId(`${normArtist(t.albumArtist)}|${normAlbum(t.album)}|${dirname(t.path)}`);
				}
				this.tracks.set(t.id, t);
			}
			this.status.lastScan = raw.lastScan ?? null;
			this.rebuildIndexes();
			logger.info(`Library: loaded ${this.tracks.size} tracks from index`);
		} catch {
			/* first run */
		}
	}

	private saveIndex() {
		const data = {
			version: 2,
			lastScan: this.status.lastScan,
			tracks: [...this.tracks.values()],
		};
		const tmp = this.indexFile + ".tmp";
		fs.writeFileSync(tmp, JSON.stringify(data));
		fs.renameSync(tmp, this.indexFile);
	}

	private scheduleAutoScan() {
		if (this.autoTimer) clearInterval(this.autoTimer);
		this.autoTimer = null;
		if (this.config.autoScanMinutes > 0) {
			this.autoTimer = setInterval(
				() => this.scan().catch(() => {}),
				this.config.autoScanMinutes * 60_000
			);
			this.autoTimer.unref?.();
		}
	}

	/* ---------- indexing ---------- */

	private rebuildIndexes() {
		this.byIsrc.clear();
		this.byTitleArtist.clear();
		this.byAlbum.clear();
		this.albums.clear();
		this.artists.clear();

		const push = (map: Map<string, string[]>, key: string, id: string) => {
			if (!key) return;
			const arr = map.get(key);
			if (arr) arr.push(id);
			else map.set(key, [id]);
		};

		for (const t of this.tracks.values()) {
			push(this.byIsrc, normIsrc(t.isrc), t.id);

			const title = normTitle(t.title);
			const artistNames = new Set([
				...splitArtists(t.artist),
				...splitArtists(t.albumArtist),
			]);
			for (const a of artistNames) push(this.byTitleArtist, `${normArtist(a)}|${title}`, t.id);

			// Albums
			const albumArtist = t.albumArtist || primaryArtist(t.artist) || "Unknown Artist";
			let album = this.albums.get(t.albumId);
			if (!album) {
				album = {
					id: t.albumId,
					title: t.album || "Unknown Album",
					artist: albumArtist,
					year: t.year,
					genre: t.genre,
					trackCount: 0,
					duration: 0,
					coverTrackId: t.id,
					addedAt: t.addedAt,
					lossless: t.lossless,
				};
				this.albums.set(t.albumId, album);
				this.byAlbum.set(`${normArtist(primaryArtist(albumArtist))}|${normAlbum(t.album)}`, t.albumId);
			}
			album.trackCount++;
			album.duration += t.duration || 0;
			album.addedAt = Math.max(album.addedAt, t.addedAt);
			album.lossless = album.lossless && t.lossless;
			if (!album.year && t.year) album.year = t.year;
			if ((t.trackNo ?? 99) < (this.tracks.get(album.coverTrackId)?.trackNo ?? 99))
				album.coverTrackId = t.id;

			// Artists
			const artistId = hashId(normArtist(albumArtist));
			let artist = this.artists.get(artistId);
			if (!artist) {
				artist = {
					id: artistId,
					name: albumArtist,
					albumCount: 0,
					trackCount: 0,
					coverTrackId: t.id,
				};
				this.artists.set(artistId, artist);
			}
			artist.trackCount++;
		}

		for (const album of this.albums.values()) {
			const artist = this.artists.get(hashId(normArtist(album.artist)));
			if (artist) artist.albumCount++;
		}
	}

	/* ---------- scanning ---------- */

	async scan(): Promise<ScanStatus> {
		if (this.status.scanning) {
			this.rescanRequested = true;
			return this.status;
		}
		const started = Date.now();
		this.status = {
			...this.status,
			scanning: true,
			phase: "listing",
			processed: 0,
			total: 0,
			error: null,
		};
		this.emit("libraryScan", this.status);

		try {
			const files: { path: string; size: number; mtime: number }[] = [];
			for (const folder of this.config.folders) {
				const root = resolve(folder);
				if (!fs.existsSync(root)) {
					logger.warn(`Library: folder not found: ${root}`);
					continue;
				}
				await walk(root, files);
			}

			this.status.phase = "reading";
			this.status.total = files.length;
			this.emit("libraryScan", this.status);

			const { parseFile } = await import("music-metadata");
			const seen = new Set<string>();
			const toParse: typeof files = [];

			for (const f of files) {
				const id = hashId(f.path);
				seen.add(id);
				const existing = this.tracks.get(id);
				if (existing && existing.mtime === f.mtime && existing.size === f.size) {
					existing.hasLrc = fs.existsSync(lrcPathFor(f.path));
					this.status.processed++;
				} else {
					toParse.push(f);
				}
			}

			let lastEmit = 0;
			const CONCURRENCY = 8;
			let cursor = 0;
			const worker = async () => {
				while (cursor < toParse.length) {
					const f = toParse[cursor++];
					try {
						const meta = await parseFile(f.path, {
							skipCovers: true,
							duration: false,
						});
						const prev = this.tracks.get(hashId(f.path));
						this.tracks.set(hashId(f.path), buildTrack(f, meta, prev));
					} catch (e: any) {
						logger.warn(`Library: could not read ${f.path}: ${e?.message}`);
						this.tracks.set(hashId(f.path), buildTrack(f, null, undefined));
					}
					this.status.processed++;
					if (Date.now() - lastEmit > 400) {
						lastEmit = Date.now();
						this.emit("libraryScan", this.status);
					}
				}
			};
			await Promise.all(Array.from({ length: CONCURRENCY }, worker));

			// Drop files that disappeared
			for (const id of [...this.tracks.keys()]) if (!seen.has(id)) this.tracks.delete(id);

			this.rebuildIndexes();
			this.status.lastScan = Date.now();
			this.status.lastDuration = Date.now() - started;
			this.status.phase = "done";
			this.saveIndex();
			logger.info(
				`Library: scan done - ${this.tracks.size} tracks, ${this.albums.size} albums (${toParse.length} read) in ${this.status.lastDuration}ms`
			);
		} catch (e: any) {
			logger.error(e);
			this.status.error = e?.message ?? String(e);
		} finally {
			this.status.scanning = false;
			this.emit("libraryScan", this.status);
			this.emit("libraryUpdated", this.getStats());
		}

		if (this.rescanRequested) {
			this.rescanRequested = false;
			return this.scan();
		}
		return this.status;
	}

	/* ---------- matching ---------- */

	findTrack(q: Omit<MatchQuery, "key">): LibraryTrack | null {
		const isrc = normIsrc(q.isrc);
		if (isrc) {
			const ids = this.byIsrc.get(isrc);
			if (ids?.length) return this.tracks.get(ids[0]) ?? null;
		}
		if (!this.config.matchByTitle || !q.title || !q.artist) return null;

		const title = normTitle(q.title);
		for (const artist of splitArtists(q.artist)) {
			const ids = this.byTitleArtist.get(`${normArtist(artist)}|${title}`);
			if (!ids?.length) continue;
			if (!q.duration) return this.tracks.get(ids[0]) ?? null;
			// Prefer a file whose length is close to the Deezer duration
			let best: LibraryTrack | null = null;
			let bestDiff = Infinity;
			for (const id of ids) {
				const t = this.tracks.get(id);
				if (!t) continue;
				const diff = t.duration ? Math.abs(t.duration - q.duration) : 0;
				if (diff < bestDiff) {
					best = t;
					bestDiff = diff;
				}
			}
			const tolerance = Math.max(7, q.duration * 0.04);
			if (best && bestDiff <= tolerance) return best;
		}
		return null;
	}

	match(tracks: MatchQuery[] = [], albums: AlbumMatchQuery[] = []) {
		const ownedTracks: Record<string, string> = {};
		for (const q of tracks.slice(0, 5000)) {
			const t = this.findTrack(q);
			if (t) ownedTracks[q.key] = t.id;
		}
		const ownedAlbums: Record<string, { id: string; trackCount: number }> = {};
		for (const q of albums.slice(0, 2000)) {
			const id =
				this.byAlbum.get(`${normArtist(primaryArtist(q.artist))}|${normAlbum(q.title)}`);
			const album = id ? this.albums.get(id) : undefined;
			if (album) ownedAlbums[q.key] = { id: album.id, trackCount: album.trackCount };
		}
		return { tracks: ownedTracks, albums: ownedAlbums };
	}

	/* ---------- queries ---------- */

	getStats() {
		let size = 0;
		let duration = 0;
		let lossless = 0;
		const formats: Record<string, number> = {};
		for (const t of this.tracks.values()) {
			size += t.size;
			duration += t.duration || 0;
			if (t.lossless) lossless++;
			formats[t.format] = (formats[t.format] ?? 0) + 1;
		}
		return {
			tracks: this.tracks.size,
			albums: this.albums.size,
			artists: this.artists.size,
			size,
			duration,
			lossless,
			formats,
			status: this.status,
			config: this.config,
		};
	}

	listTracks() {
		return [...this.tracks.values()].map(slimTrack);
	}

	getAlbum(id: string) {
		const album = this.albums.get(id);
		if (!album) return null;
		const tracks = [...this.tracks.values()]
			.filter((t) => t.albumId === id)
			.sort(
				(a, b) =>
					(a.discNo ?? 1) - (b.discNo ?? 1) ||
					(a.trackNo ?? 999) - (b.trackNo ?? 999) ||
					a.title.localeCompare(b.title)
			)
			.map(slimTrack);
		return { ...album, artistId: hashId(normArtist(album.artist)), tracks };
	}

	getArtist(id: string) {
		const artist = this.artists.get(id);
		if (!artist) return null;
		const albums = [...this.albums.values()]
			.filter((a) => hashId(normArtist(a.artist)) === id)
			.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
		const albumIds = new Set(albums.map((a) => a.id));
		const appearsOn = [...this.tracks.values()]
			.filter((t) => !albumIds.has(t.albumId))
			.filter((t) =>
				splitArtists(t.artist).some((a) => hashId(normArtist(a)) === id)
			)
			.map(slimTrack);
		return { ...artist, albums, appearsOn };
	}

	findDuplicates() {
		const groups: ReturnType<typeof slimTrack>[][] = [];
		const seen = new Set<string>();
		for (const t of this.tracks.values()) {
			if (seen.has(t.id)) continue;
			const key = `${normArtist(primaryArtist(t.artist))}|${normTitle(t.title)}`;
			const ids = (this.byTitleArtist.get(key) ?? []).filter((id) => {
				const o = this.tracks.get(id);
				return o && Math.abs((o.duration || 0) - (t.duration || 0)) <= 3;
			});
			if (ids.length > 1) {
				ids.forEach((id) => seen.add(id));
				groups.push(ids.map((id) => slimTrack(this.tracks.get(id)!)));
			}
		}
		return groups;
	}

	coverFileFor(trackId: string): string | null {
		const t = this.tracks.get(trackId);
		if (!t) return null;
		const dir = dirname(t.path);
		try {
			const entries = fs.readdirSync(dir);
			const lower = new Map(entries.map((e) => [e.toLowerCase(), e]));
			for (const name of COVER_NAMES) {
				const hit = lower.get(name);
				if (hit) return join(dir, hit);
			}
		} catch {
			/* ignore */
		}
		return null;
	}

	/** Full details for the "Get Info" panel */
	getTrackInfo(id: string) {
		const t = this.tracks.get(id);
		if (!t) return null;
		const root = this.rootFor(t.path);
		const album = this.albums.get(t.albumId);
		return {
			...slimTrack(t),
			path: t.path,
			folder: dirname(t.path),
			relativePath: root ? relative(root, t.path) : t.path,
			libraryFolder: root,
			modifiedAt: t.mtime,
			artistId: hashId(normArtist(t.albumArtist || primaryArtist(t.artist))),
			albumTrackCount: album?.trackCount ?? null,
			hasFolderCover: !!this.coverFileFor(t.id),
			duplicates: this.duplicatesOf(t).map((d) => d.id),
		};
	}

	private duplicatesOf(t: LibraryTrack) {
		const key = `${normArtist(primaryArtist(t.artist))}|${normTitle(t.title)}`;
		return (this.byTitleArtist.get(key) ?? [])
			.filter((id) => id !== t.id)
			.map((id) => this.tracks.get(id)!)
			.filter((o) => o && Math.abs((o.duration || 0) - (t.duration || 0)) <= 3);
	}

	/** The configured library folder that contains `path`, or null if it is outside all of them */
	private rootFor(path: string): string | null {
		const full = resolve(path);
		for (const folder of this.config.folders) {
			const root = resolve(folder);
			const rel = relative(root, full);
			if (rel && !rel.startsWith("..") && !isAbsolute(rel)) return root;
		}
		return null;
	}

	/**
	 * Permanently deletes audio files from disk (plus their .lrc sidecar). When a
	 * folder is left with nothing but artwork it is removed too, up to — never
	 * including — the library folder itself.
	 */
	async deleteTracks(ids: string[]) {
		const deleted: string[] = [];
		const failed: { id: string; error: string }[] = [];

		for (const id of ids) {
			const t = this.tracks.get(id);
			if (!t) {
				failed.push({ id, error: "Not in library" });
				continue;
			}
			const root = this.rootFor(t.path);
			if (!root) {
				failed.push({ id, error: "File is outside your library folders" });
				continue;
			}
			try {
				await fs.promises.unlink(t.path).catch((e) => {
					if (e?.code !== "ENOENT") throw e; // already gone: just drop it from the index
				});
				await fs.promises.unlink(lrcPathFor(t.path)).catch(() => {});
				coverPruneDirs(dirname(t.path), root);
				this.tracks.delete(id);
				deleted.push(id);
				logger.info(`Library: deleted ${t.path}`);
			} catch (e: any) {
				logger.error(`Library: could not delete ${t.path}: ${e?.message}`);
				failed.push({ id, error: e?.code === "EACCES" || e?.code === "EPERM" ? "Permission denied" : e?.message ?? "Failed" });
			}
		}

		if (deleted.length) {
			this.rebuildIndexes();
			this.saveIndex();
			this.emit("libraryUpdated", this.getStats());
		}
		return { deleted, failed };
	}
}

/* ---------- helpers ---------- */

const ARTWORK_FILE = /\.(jpe?g|png|webp|gif|bmp)$|^(desktop\.ini|thumbs\.db|\.ds_store)$/i;

/** Removes `dir` (and then its parents) while they only hold artwork/junk files. Stops at `root`. */
function coverPruneDirs(dir: string, root: string) {
	let current = resolve(dir);
	const stop = resolve(root);
	const inside = (p: string) => {
		const rel = relative(stop, p);
		return !!rel && !rel.startsWith("..") && !isAbsolute(rel);
	};
	while (inside(current)) {
		let entries: string[];
		try {
			entries = fs.readdirSync(current);
		} catch {
			return;
		}
		if (!entries.every((e) => ARTWORK_FILE.test(e))) return;
		try {
			for (const e of entries) fs.unlinkSync(join(current, e));
			fs.rmdirSync(current);
		} catch {
			return;
		}
		current = dirname(current);
	}
}

export function lrcPathFor(path: string) {
	return path.slice(0, path.length - extname(path).length) + ".lrc";
}

async function walk(dir: string, out: { path: string; size: number; mtime: number }[]) {
	let entries: fs.Dirent[];
	try {
		entries = await fs.promises.readdir(dir, { withFileTypes: true });
	} catch {
		return;
	}
	for (const entry of entries) {
		if (entry.name.startsWith(".")) continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) {
			await walk(full, out);
		} else if (entry.isFile() && AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
			try {
				const st = await fs.promises.stat(full);
				out.push({ path: full, size: st.size, mtime: Math.floor(st.mtimeMs) });
			} catch {
				/* ignore */
			}
		}
	}
}

function first<T>(v: T | T[] | undefined): T | undefined {
	return Array.isArray(v) ? v[0] : v;
}

/** A multi-value album-artist tag ("T-Pain\0Lil Wayne") files the album under its first artist. */
function albumArtistFrom(v: unknown): string {
	if (v === undefined || v === null) return "";
	const s = String(v);
	return cleanTag(s.includes("\u0000") ? s.split("\u0000").find((x) => x.trim()) : s);
}

function buildTrack(
	f: { path: string; size: number; mtime: number },
	meta: any,
	prev: LibraryTrack | undefined
): LibraryTrack {
	const c = meta?.common ?? {};
	const fmt = meta?.format ?? {};
	const fileName = basename(f.path, extname(f.path));
	// Fallback "Artist - Title" parsing from the filename
	const [fnArtist, fnTitle] = fileName.includes(" - ")
		? [fileName.split(" - ")[0], fileName.split(" - ").slice(1).join(" - ")]
		: ["", fileName];

	// Prefer the multi-value `artists` list when the single `artist` field is just
	// those values glued together with NULs (ID3v2.4 / deemix style).
	const rawArtist = String(c.artist ?? "");
	const artist =
		(rawArtist.includes("\u0000") && Array.isArray(c.artists) && c.artists.length
			? cleanTag(c.artists)
			: cleanTag(rawArtist)) ||
		cleanTag(c.artists) ||
		cleanTag(fnArtist) ||
		"Unknown Artist";
	const albumArtist = albumArtistFrom(c.albumartist) || primaryArtist(artist);
	const album = cleanTag(c.album) || basename(dirname(f.path));

	return {
		id: hashId(f.path),
		path: f.path,
		size: f.size,
		mtime: f.mtime,
		addedAt: prev?.addedAt ?? f.mtime,
		title: cleanTag(c.title) || fnTitle.replace(/^\d+[\s.-]+/, ""),
		artist,
		albumArtist,
		album,
		albumId: hashId(`${normArtist(albumArtist)}|${normAlbum(album)}|${dirname(f.path)}`),
		trackNo: c.track?.no ?? null,
		discNo: c.disk?.no ?? null,
		year: c.year ?? null,
		genre: cleanTag(first(c.genre)),
		duration: Math.round((fmt.duration ?? 0) * 10) / 10,
		isrc: first(c.isrc) ?? "",
		format: (extname(f.path).slice(1) || fmt.container || "").toLowerCase(),
		lossless: !!fmt.lossless,
		bitrate: fmt.bitrate ? Math.round(fmt.bitrate / 1000) : null,
		sampleRate: fmt.sampleRate ?? null,
		bitsPerSample: fmt.bitsPerSample ?? null,
		hasLrc: fs.existsSync(lrcPathFor(f.path)),
	};
}

export function slimTrack(t: LibraryTrack) {
	const { path: _path, mtime: _mtime, ...rest } = t;
	return rest;
}
