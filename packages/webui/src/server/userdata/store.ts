import { logger } from "@/helpers/logger.js";
import { randomUUID } from "crypto";
import fs from "fs";
import { join } from "path";

/**
 * Per-account data: playlists, loved songs, listening history, recent searches
 * and the "continue playing" point. One JSON file per account in
 * <config>/userdata/<userId>.json, so every account has its own experience.
 */

/** A song as remembered by Deejey (no stream URLs: those are rebuilt when played) */
export interface SavedTrack {
	key: string;
	kind: "library" | "preview";
	title: string;
	artist: string;
	album?: string;
	cover?: string;
	duration?: number;
	libId?: string;
	libAlbumId?: string;
	deezerId?: string;
	deezerArtistId?: string;
	deezerAlbumId?: string;
	lossless?: boolean;
	format?: string;
}

export interface Playlist {
	id: string;
	name: string;
	description: string;
	createdAt: number;
	updatedAt: number;
	tracks: (SavedTrack & { addedAt: number })[];
}

export interface Play {
	track: SavedTrack;
	at: number;
	/** seconds listened before skipping / finishing */
	listened: number;
	completed: boolean;
}

export interface UserData {
	version: 1;
	playlists: Playlist[];
	loved: (SavedTrack & { addedAt: number })[];
	history: Play[];
	searches: { q: string; at: number }[];
	resume: { track: SavedTrack; position: number; at: number } | null;
	/** Deezer track ids hidden from recommendations ("not interested") */
	dismissed: string[];
}

const MAX_HISTORY = 1000;
const MAX_SEARCHES = 15;
const MAX_PLAYLISTS = 500;
const MAX_PLAYLIST_TRACKS = 5000;
const ID_RE = /^[a-zA-Z0-9-]{8,64}$/;

const empty = (): UserData => ({
	version: 1,
	playlists: [],
	loved: [],
	history: [],
	searches: [],
	resume: null,
	dismissed: [],
});

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : undefined);
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : undefined);

/** Accepts only the known fields of a track sent by the browser */
export function cleanTrack(t: any): SavedTrack | null {
	if (!t || typeof t !== "object") return null;
	const libId = str(t.libId, 64);
	const deezerId = str(t.deezerId, 32);
	if (!libId && !deezerId) return null;
	const title = str(t.title) ?? "Unknown";
	return {
		key: libId ? `lib:${libId}` : `dz:${deezerId}`,
		kind: libId ? "library" : "preview",
		title,
		artist: str(t.artist) ?? "",
		album: str(t.album),
		cover: str(t.cover, 1000),
		duration: num(t.duration),
		libId,
		libAlbumId: str(t.libAlbumId, 64),
		deezerId,
		deezerArtistId: str(t.deezerArtistId, 32) || undefined,
		deezerAlbumId: str(t.deezerAlbumId, 32) || undefined,
		lossless: typeof t.lossless === "boolean" ? t.lossless : undefined,
		format: str(t.format, 16),
	};
}

export class UserDataStore {
	private dir: string;
	private cache = new Map<string, UserData>();
	private timers = new Map<string, ReturnType<typeof setTimeout>>();

	constructor(configFolder: string) {
		this.dir = join(configFolder, "userdata");
		fs.mkdirSync(this.dir, { recursive: true });
	}

	private file(userId: string) {
		if (!ID_RE.test(userId)) throw new Error("Bad user id");
		return join(this.dir, `${userId}.json`);
	}

	get(userId: string): UserData {
		let d = this.cache.get(userId);
		if (d) return d;
		try {
			d = { ...empty(), ...JSON.parse(fs.readFileSync(this.file(userId), "utf8")) } as UserData;
		} catch {
			d = empty();
		}
		this.cache.set(userId, d);
		return d;
	}

	/** Writes soon (debounced), so frequent history updates don't hammer the disk */
	save(userId: string, immediate = false) {
		clearTimeout(this.timers.get(userId));
		const write = () => {
			this.timers.delete(userId);
			const d = this.cache.get(userId);
			if (!d) return;
			try {
				const f = this.file(userId);
				fs.writeFileSync(f + ".tmp", JSON.stringify(d));
				fs.renameSync(f + ".tmp", f);
			} catch (e: any) {
				logger.error(`User data: could not save (${e?.message ?? e})`);
			}
		};
		if (immediate) write();
		else this.timers.set(userId, setTimeout(write, 1500));
	}

	flushAll() {
		for (const id of [...this.timers.keys()]) this.save(id, true);
	}

	remove(userId: string) {
		clearTimeout(this.timers.get(userId));
		this.timers.delete(userId);
		this.cache.delete(userId);
		try {
			fs.rmSync(this.file(userId), { force: true });
		} catch {
			/* ignore */
		}
	}

	/* ----- history ----- */

	addPlay(userId: string, track: SavedTrack, listened: number, completed: boolean) {
		const d = this.get(userId);
		const last = d.history[0];
		// The same song reported again within a few minutes is one play (update it)
		if (last && last.track.key === track.key && Date.now() - last.at < 10 * 60_000) {
			last.listened = Math.max(last.listened, listened);
			last.completed ||= completed;
			last.track = track;
		} else {
			d.history.unshift({ track, at: Date.now(), listened, completed });
			if (d.history.length > MAX_HISTORY) d.history.length = MAX_HISTORY;
		}
		this.save(userId);
	}

	clearHistory(userId: string) {
		const d = this.get(userId);
		d.history = [];
		d.resume = null;
		this.save(userId, true);
	}

	/* ----- searches ----- */

	addSearch(userId: string, q: string) {
		const d = this.get(userId);
		const term = q.trim().slice(0, 120);
		if (!term) return;
		d.searches = [{ q: term, at: Date.now() }, ...d.searches.filter((s) => s.q.toLowerCase() !== term.toLowerCase())];
		d.searches.length = Math.min(d.searches.length, MAX_SEARCHES);
		this.save(userId);
	}

	/* ----- loved ----- */

	setLoved(userId: string, track: SavedTrack, loved: boolean) {
		const d = this.get(userId);
		d.loved = d.loved.filter((t) => t.key !== track.key);
		if (loved) d.loved.unshift({ ...track, addedAt: Date.now() });
		this.save(userId);
	}

	/* ----- playlists ----- */

	createPlaylist(userId: string, name: string, description = "") {
		const d = this.get(userId);
		if (d.playlists.length >= MAX_PLAYLISTS) throw new Error("Too many playlists");
		const p: Playlist = {
			id: randomUUID(),
			name: name.trim().slice(0, 100) || "New Playlist",
			description: description.slice(0, 500),
			createdAt: Date.now(),
			updatedAt: Date.now(),
			tracks: [],
		};
		d.playlists.unshift(p);
		this.save(userId);
		return p;
	}

	playlist(userId: string, id: string) {
		return this.get(userId).playlists.find((p) => p.id === id) ?? null;
	}

	addToPlaylist(userId: string, id: string, tracks: SavedTrack[]) {
		const p = this.playlist(userId, id);
		if (!p) return null;
		const have = new Set(p.tracks.map((t) => t.key));
		const now = Date.now();
		let added = 0;
		for (const t of tracks) {
			if (have.has(t.key) || p.tracks.length >= MAX_PLAYLIST_TRACKS) continue;
			p.tracks.push({ ...t, addedAt: now });
			have.add(t.key);
			added++;
		}
		p.updatedAt = now;
		this.save(userId);
		return { playlist: p, added, skipped: tracks.length - added };
	}

	/** Changes name/description and/or replaces the track order (keys must already be in the playlist) */
	updatePlaylist(userId: string, id: string, patch: { name?: string; description?: string; order?: string[] }) {
		const p = this.playlist(userId, id);
		if (!p) return null;
		if (typeof patch.name === "string") p.name = patch.name.trim().slice(0, 100) || p.name;
		if (typeof patch.description === "string") p.description = patch.description.slice(0, 500);
		if (Array.isArray(patch.order)) {
			const byKey = new Map(p.tracks.map((t) => [t.key, t]));
			p.tracks = patch.order.map((k) => byKey.get(String(k))).filter(Boolean) as Playlist["tracks"];
		}
		p.updatedAt = Date.now();
		this.save(userId);
		return p;
	}

	deletePlaylist(userId: string, id: string) {
		const d = this.get(userId);
		const before = d.playlists.length;
		d.playlists = d.playlists.filter((p) => p.id !== id);
		this.save(userId);
		return d.playlists.length !== before;
	}

	/** Library files were deleted: drop them from every account's playlists, loved songs and resume */
	forgetLibraryTracks(ids: Set<string>) {
		if (!ids.size) return;
		for (const f of fs.readdirSync(this.dir)) {
			if (!f.endsWith(".json")) continue;
			const userId = f.slice(0, -5);
			if (!ID_RE.test(userId)) continue;
			const d = this.get(userId);
			const keep = (t: SavedTrack) => !(t.libId && ids.has(t.libId) && !t.deezerId);
			// Tracks that also exist on Deezer stay, as previews
			const demote = <T extends SavedTrack>(t: T): T =>
				t.libId && ids.has(t.libId) && t.deezerId
					? { ...t, libId: undefined, libAlbumId: undefined, kind: "preview", key: `dz:${t.deezerId}` }
					: t;
			d.playlists.forEach((p) => (p.tracks = p.tracks.filter(keep).map(demote)));
			d.loved = d.loved.filter(keep).map(demote);
			if (d.resume && !keep(d.resume.track)) d.resume = null;
			this.save(userId);
		}
	}
}
