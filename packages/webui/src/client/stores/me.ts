import { pinia } from "@/stores";
import type { PlayerTrack } from "@/stores/player";
import { apiUrl, deezerCoverSize, isLibraryCoverUrl, libraryCoverUrl, libraryStreamUrl } from "@/utils/media-urls";
import { toast } from "@/utils/toasts";
import { defineStore } from "pinia";

/**
 * Everything that belongs to the signed-in account only: playlists, loved
 * songs, listening history, recent searches, "continue playing" and the
 * personal recommendations. Stored on the server per account.
 */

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
	addedAt?: number;
	playedAt?: number;
}

export interface PlaylistSummary {
	id: string;
	name: string;
	description: string;
	createdAt: number;
	updatedAt: number;
	count: number;
	duration: number;
	covers: string[];
}

export interface PlaylistDetail extends PlaylistSummary {
	tracks: SavedTrack[];
}

/** Compact Deezer track from /api/discover and /api/me/recommendations */
export interface DzTrack {
	id: string;
	title: string;
	duration: number;
	preview: boolean;
	link?: string;
	artist: { id: string; name: string; picture?: string };
	album: { id: string; title: string; cover?: string; coverBig?: string };
	reason?: string;
}
export interface DzArtist {
	id: string;
	name: string;
	picture?: string;
	fans?: number;
}
export interface DzAlbum {
	id: string;
	title: string;
	cover?: string;
	releaseDate?: string;
	type?: string;
	link?: string;
	artist: { id: string; name: string };
}

export interface Recommendations {
	generatedAt: number;
	personalized: boolean;
	seeds: DzArtist[];
	mix: DzTrack[];
	similar: { because: { id: string; name: string }; artists: DzArtist[] }[];
	newReleases: DzAlbum[];
}

export interface MeOverview {
	playlists: PlaylistSummary[];
	loved: { count: number; covers: string[] };
	lovedKeys: string[];
	recent: SavedTrack[];
	topArtists: { name: string; plays: number; cover?: string; deezerArtistId?: string }[];
	searches: { q: string; at: number }[];
	resume: { track: SavedTrack; position: number; at: number } | null;
	stats: { plays: number; minutes: number };
}

async function call<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
	const res = await fetch(apiUrl(path), {
		method,
		headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
		body: body !== undefined ? JSON.stringify(body) : undefined,
		credentials: "same-origin",
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data?.error || `${res.status} ${res.statusText}`);
	return data as T;
}

/* ---------- conversions ---------- */

/** What gets stored for a song (never the stream URL) */
export function toSaved(t: PlayerTrack | SavedTrack): SavedTrack {
	return {
		key: t.key,
		kind: t.kind,
		title: t.title,
		artist: t.artist,
		album: t.album,
		cover: t.cover && !t.cover.startsWith("blob:") ? t.cover : undefined,
		// a preview's own length (30 s) says nothing about the song
		duration: t.kind === "library" || !("src" in t) ? t.duration : undefined,
		libId: t.libId,
		libAlbumId: t.libAlbumId,
		deezerId: t.deezerId,
		deezerArtistId: t.deezerArtistId,
		deezerAlbumId: t.deezerAlbumId,
		lossless: t.lossless,
		format: t.format,
	};
}

/** A stored song -> something the player can play */
export function savedToPlayer(t: SavedTrack): PlayerTrack {
	if (t.libId) {
		// a Deezer cover is kept; a library cover is rebuilt with a thumbnail size
		const dzCover = t.cover && !isLibraryCoverUrl(t.cover) ? t.cover : undefined;
		const libCover = t.libAlbumId ?? t.libId;
		return {
			...t,
			key: `lib:${t.libId}`,
			kind: "library",
			src: libraryStreamUrl(t.libId),
			cover: dzCover ?? libraryCoverUrl(libCover, 160),
			coverLarge: dzCover ? deezerCoverSize(dzCover, 1000) : libraryCoverUrl(libCover, "full"),
		};
	}
	return {
		...t,
		key: `dz:${t.deezerId}`,
		kind: "preview",
		src: apiUrl(`preview/track/${t.deezerId}`),
		coverLarge: deezerCoverSize(t.cover, 1000),
		duration: 30,
	};
}

/** A Deezer catalogue track -> player track (plays the owned file if the library has it) */
export function dzToPlayer(t: DzTrack, ownedLibId?: string): PlayerTrack {
	const base = {
		title: t.title,
		artist: t.artist.name,
		album: t.album.title,
		cover: t.album.cover,
		coverLarge: t.album.coverBig ?? deezerCoverSize(t.album.cover, 1000),
		deezerId: t.id,
		deezerArtistId: t.artist.id,
		deezerAlbumId: t.album.id,
	};
	if (ownedLibId)
		return { ...base, key: `lib:${ownedLibId}`, kind: "library", src: libraryStreamUrl(ownedLibId), libId: ownedLibId, duration: t.duration };
	return { ...base, key: `dz:${t.id}`, kind: "preview", src: apiUrl(`preview/track/${t.id}`), duration: 30 };
}

/* ---------- store ---------- */

interface MenuState {
	track: PlayerTrack;
	/** extra actions for the place the menu was opened from */
	playlistId?: string;
	recommended?: boolean;
	onRemove?: () => void;
}

export const useMeStore = defineStore("me", {
	state: () => ({
		loaded: false,
		overview: null as MeOverview | null,
		lovedKeys: {} as Record<string, true>,
		recs: null as Recommendations | null,
		recsLoading: false,
		recsError: "",
		/** songs waiting for the "Add to Playlist" sheet */
		pickerTracks: null as SavedTrack[] | null,
		/** the track action sheet */
		menu: null as MenuState | null,
	}),
	getters: {
		playlists: (s) => s.overview?.playlists ?? [],
		searches: (s) => s.overview?.searches ?? [],
	},
	actions: {
		async load() {
			try {
				this.overview = await call<MeOverview>("me");
				this.lovedKeys = Object.fromEntries(this.overview.lovedKeys.map((k) => [k, true]));
				this.loaded = true;
			} catch {
				/* offline / signed out */
			}
		},

		/* ----- loved ----- */
		isLoved(key?: string) {
			return !!key && !!this.lovedKeys[key];
		},
		async toggleLove(t: PlayerTrack | SavedTrack) {
			const saved = toSaved(t);
			const loved = !this.isLoved(saved.key);
			if (loved) this.lovedKeys[saved.key] = true;
			else delete this.lovedKeys[saved.key];
			try {
				await call("me/loved", "POST", { track: saved, loved });
				toast(loved ? `Added “${saved.title}” to Loved Songs` : "Removed from Loved Songs", loved ? "favorite" : "heart_broken");
				this.load();
			} catch (e: any) {
				toast(e.message, "error");
			}
		},
		getLoved: () => call<SavedTrack[]>("me/loved"),

		/* ----- playlists ----- */
		getPlaylist: (id: string) => call<PlaylistDetail>(`me/playlists/${id}`),
		async createPlaylist(name: string, tracks: SavedTrack[] = []) {
			const p = await call<PlaylistSummary>("me/playlists", "POST", { name, tracks });
			await this.load();
			toast(tracks.length ? `Created “${p.name}” with ${tracks.length} song${tracks.length === 1 ? "" : "s"}` : `Created “${p.name}”`, "queue_music");
			return p;
		},
		async addToPlaylist(id: string, tracks: SavedTrack[]) {
			const r = await call<{ playlist: PlaylistSummary; added: number; skipped: number }>(
				`me/playlists/${id}/tracks`,
				"POST",
				{ tracks }
			);
			await this.load();
			if (r.added) toast(`Added ${r.added === 1 ? "1 song" : `${r.added} songs`} to “${r.playlist.name}”`, "playlist_add");
			else toast(`Already in “${r.playlist.name}”`, "playlist_add_check");
			return r;
		},
		async removeFromPlaylist(id: string, keys: string[]) {
			const p = await call<PlaylistDetail>(`me/playlists/${id}/remove`, "POST", { keys });
			this.load();
			return p;
		},
		async updatePlaylist(id: string, patch: { name?: string; description?: string; order?: string[] }) {
			const p = await call<PlaylistDetail>(`me/playlists/${id}`, "PATCH", patch);
			this.load();
			return p;
		},
		async deletePlaylist(id: string) {
			await call(`me/playlists/${id}`, "DELETE");
			await this.load();
		},
		openPicker(tracks: (PlayerTrack | SavedTrack)[]) {
			this.menu = null;
			this.pickerTracks = tracks.map(toSaved);
		},

		/* ----- action sheet ----- */
		openMenu(track: PlayerTrack, extra: Omit<MenuState, "track"> = {}) {
			this.menu = { track, ...extra };
		},

		/* ----- history / resume / searches ----- */
		recordPlay(t: PlayerTrack, listened: number, completed: boolean) {
			call("me/history", "POST", { track: toSaved(t), listened: Math.round(listened), completed }).catch(() => {});
		},
		saveResume(t: PlayerTrack | null, position: number, beacon = false) {
			const body = JSON.stringify({ track: t ? toSaved(t) : null, position: Math.round(position) });
			if (beacon && navigator.sendBeacon) {
				navigator.sendBeacon(apiUrl("me/resume"), new Blob([body], { type: "application/json" }));
				return;
			}
			fetch(apiUrl("me/resume"), { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(
				() => {}
			);
		},
		getHistory: (limit = 200) => call<{ track: SavedTrack; at: number; listened: number; completed: boolean }[]>(`me/history?limit=${limit}`),
		async clearHistory() {
			await call("me/history", "DELETE");
			this.recs = null;
			await this.load();
		},
		addSearch(q: string) {
			call("me/searches", "POST", { q }).then(() => this.load()).catch(() => {});
		},
		async removeSearch(q?: string) {
			await call("me/searches", "DELETE", q ? { q } : {});
			await this.load();
		},

		/* ----- recommendations ----- */
		async loadRecs(force = false) {
			if (this.recsLoading) return;
			if (this.recs && !force) return;
			this.recsLoading = true;
			this.recsError = "";
			try {
				this.recs = await call<Recommendations>(`me/recommendations${force ? "?refresh=1" : ""}`);
			} catch (e: any) {
				this.recsError = e.message;
			} finally {
				this.recsLoading = false;
			}
		},
		async dismiss(deezerId: string) {
			if (this.recs) this.recs.mix = this.recs.mix.filter((t) => t.id !== deezerId);
			await call("me/dismiss", "POST", { deezerId }).catch(() => {});
			toast("Got it — you won't see that song again", "thumb_down");
		},
	},
});

export const meStore = () => useMeStore(pinia);
