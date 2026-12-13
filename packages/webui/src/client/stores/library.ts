import { pinia } from "@/stores";
import { useAuthStore } from "@/stores/auth";
import { confirmDialog } from "@/stores/dialog";
import { usePlayerStore } from "@/stores/player";
import { getJson, postJson } from "@/utils/media-urls";
import { socket } from "@/utils/socket";
import { toast } from "@/utils/toasts";
import { defineStore } from "pinia";

export interface ScanStatus {
	scanning: boolean;
	phase: string;
	processed: number;
	total: number;
	lastScan: number | null;
	lastDuration: number | null;
	error: string | null;
}

export interface LibraryStats {
	tracks: number;
	albums: number;
	artists: number;
	size: number;
	duration: number;
	lossless: number;
	formats: Record<string, number>;
	status: ScanStatus;
	config: { folders: string[]; lrclib: boolean; autoScanMinutes: number; matchByTitle: boolean };
	skipOwnedTracks: boolean;
}

export interface TrackMatchQuery {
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

interface State {
	stats: LibraryStats | null;
	status: ScanStatus | null;
	ownedTracks: Record<string, string>;
	ownedAlbums: Record<string, { id: string; trackCount: number }>;
	version: number;
	/** Track shown in the "Get Info" sheet */
	infoId: string | null;
}

export interface DeletableTrack {
	id: string;
	title: string;
	artist?: string;
	path?: string;
	format?: string;
}

const knownTrackQueries = new Map<string, TrackMatchQuery>();
const knownAlbumQueries = new Map<string, AlbumMatchQuery>();
let pendingTracks: TrackMatchQuery[] = [];
let pendingAlbums: AlbumMatchQuery[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/** Builds a match query from any Deezer API / GW track object */
export function deezerTrackQuery(track: any): TrackMatchQuery | null {
	if (!track) return null;
	const id = track.id ?? track.SNG_ID;
	if (!id) return null;
	return {
		key: String(id),
		isrc: track.isrc ?? track.ISRC,
		title: track.title ?? track.SNG_TITLE ?? track.trackTitle,
		artist: track.artist?.name ?? track.ART_NAME ?? track.artistName,
		duration: Number(track.duration ?? track.DURATION ?? track.trackDuration) || undefined,
	};
}

export const useLibraryStore = defineStore("library", {
	state: (): State => ({
		stats: null,
		status: null,
		ownedTracks: {},
		ownedAlbums: {},
		version: 0,
		infoId: null,
	}),
	getters: {
		isScanning: (s) => !!s.status?.scanning,
		scanProgress: (s) =>
			s.status && s.status.total ? Math.round((s.status.processed / s.status.total) * 100) : 0,
	},
	actions: {
		init() {
			socket.on("libraryScan", (status: ScanStatus) => {
				this.status = status;
			});
			socket.on("libraryUpdated", () => {
				this.version++;
				this.refreshStats();
				this.rematchAll();
			});
			this.refreshStats();
		},
		async refreshStats() {
			try {
				this.stats = await getJson<LibraryStats>("library/stats");
				this.status = this.stats.status;
			} catch {
				/* server not ready */
			}
		},
		async scan() {
			this.status = await postJson("library/scan", {});
		},
		async saveSettings(settings: Partial<LibraryStats["config"]> & { skipOwnedTracks?: boolean }) {
			const res = await postJson("library/settings", settings);
			await this.refreshStats();
			return res;
		},

		/* ----- info / delete ----- */
		openInfo(id: string) {
			this.infoId = id;
		},
		closeInfo() {
			this.infoId = null;
		},
		/**
		 * Asks for confirmation, then permanently deletes the files from the drive.
		 * Resolves to the ids that were deleted.
		 */
		async deleteTracks(tracks: DeletableTrack[]): Promise<string[]> {
			const auth = useAuthStore(pinia);
			if (!tracks.length) return [];
			if (!auth.canDelete) {
				toast("Your account isn't allowed to delete files. Ask the master account.", "block");
				return [];
			}
			const one = tracks.length === 1 ? tracks[0] : null;
			const ok = await confirmDialog({
				title: one ? `Delete “${one.title}” from the drive?` : `Delete ${tracks.length} songs from the drive?`,
				message:
					"The file" +
					(one ? " is" : "s are") +
					" permanently deleted from your music folder — not moved to a recycle bin. This can't be undone.",
				detail: tracks
					.slice(0, 12)
					.map((t) => t.path ?? `${t.artist ? t.artist + " — " : ""}${t.title}`)
					.join("\n") + (tracks.length > 12 ? `\n…and ${tracks.length - 12} more` : ""),
				confirmLabel: one ? "Delete File" : `Delete ${tracks.length} Files`,
				danger: true,
			});
			if (!ok) return [];

			const ids = tracks.map((t) => t.id);
			usePlayerStore(pinia).releaseLibraryTracks(new Set(ids));
			try {
				const res = await postJson<{ deleted: string[]; failed: { id: string; error: string }[] }>(
					"library/delete",
					{ ids }
				);
				if (res.deleted.length)
					toast(res.deleted.length === 1 ? "Deleted 1 file" : `Deleted ${res.deleted.length} files`, "delete");
				if (res.failed.length) toast(`Couldn't delete ${res.failed.length}: ${res.failed[0].error}`, "error");
				if (this.infoId && res.deleted.includes(this.infoId)) this.infoId = null;
				this.version++;
				return res.deleted;
			} catch (e: any) {
				toast(`Delete failed: ${e?.message ?? e}`, "error");
				return [];
			}
		},

		/* ----- ownership ----- */
		isTrackOwned(key: string | number | undefined) {
			return key !== undefined && !!this.ownedTracks[String(key)];
		},
		ownedTrackId(key: string | number | undefined) {
			return key === undefined ? undefined : this.ownedTracks[String(key)];
		},
		matchTracks(queries: (TrackMatchQuery | null)[]) {
			for (const q of queries) {
				if (!q || knownTrackQueries.has(q.key)) continue;
				knownTrackQueries.set(q.key, q);
				pendingTracks.push(q);
			}
			this.scheduleFlush();
		},
		matchAlbums(queries: AlbumMatchQuery[]) {
			for (const q of queries) {
				if (!q?.key || knownAlbumQueries.has(q.key)) continue;
				knownAlbumQueries.set(q.key, q);
				pendingAlbums.push(q);
			}
			this.scheduleFlush();
		},
		scheduleFlush() {
			if (flushTimer) return;
			flushTimer = setTimeout(() => this.flush(), 60);
		},
		async flush() {
			flushTimer = null;
			const tracks = pendingTracks;
			const albums = pendingAlbums;
			pendingTracks = [];
			pendingAlbums = [];
			if (!tracks.length && !albums.length) return;
			try {
				const res = await postJson<{
					tracks: Record<string, string>;
					albums: Record<string, { id: string; trackCount: number }>;
				}>("library/match", { tracks, albums });
				Object.assign(this.ownedTracks, res.tracks);
				Object.assign(this.ownedAlbums, res.albums);
			} catch {
				tracks.forEach((q) => knownTrackQueries.delete(q.key));
				albums.forEach((q) => knownAlbumQueries.delete(q.key));
			}
		},
		async rematchAll() {
			const tracks = [...knownTrackQueries.values()];
			const albums = [...knownAlbumQueries.values()];
			if (!tracks.length && !albums.length) return;
			try {
				const res = await postJson("library/match", { tracks, albums });
				this.ownedTracks = res.tracks;
				this.ownedAlbums = res.albums;
			} catch {
				/* ignore */
			}
		},
	},
});
