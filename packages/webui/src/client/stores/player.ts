import { useEqStore } from "@/stores/eq";
import { engine } from "@/utils/audio-engine";
import {
	deezerCoverSize,
	getJson,
	libraryCoverUrl,
	libraryStreamUrl,
	previewUrl,
} from "@/utils/media-urls";
import { defineStore } from "pinia";

export interface PlayerTrack {
	key: string;
	kind: "library" | "preview";
	src: string;
	title: string;
	artist: string;
	album?: string;
	cover?: string;
	coverLarge?: string;
	duration?: number;
	libId?: string;
	libAlbumId?: string;
	deezerId?: string;
	deezerArtistId?: string;
	deezerAlbumId?: string;
	lossless?: boolean;
	format?: string;
}

export interface LyricLine {
	t: number;
	text: string;
}

export interface LyricsResult {
	source: string;
	synced: LyricLine[] | null;
	plain: string | null;
}

export type RepeatMode = "off" | "all" | "one";
export type SidePanel = null | "lyrics" | "queue";

interface PlayerState {
	queue: PlayerTrack[];
	originalQueue: PlayerTrack[] | null;
	index: number;
	isPlaying: boolean;
	isLoading: boolean;
	currentTime: number;
	duration: number;
	volume: number;
	muted: boolean;
	shuffle: boolean;
	repeat: RepeatMode;
	nowPlayingOpen: boolean;
	sidePanel: SidePanel;
	eqOpen: boolean;
	lyrics: LyricsResult | null;
	lyricsKey: string | null;
	lyricsLoading: boolean;
}

const STORAGE_KEY = "deejey-player";

/* ---------- track builders ---------- */

export function fromLibraryTrack(t: any): PlayerTrack {
	return {
		key: `lib:${t.id}`,
		kind: "library",
		src: libraryStreamUrl(t.id),
		title: t.title,
		artist: t.artist,
		album: t.album,
		cover: libraryCoverUrl(t.albumId ?? t.id),
		coverLarge: libraryCoverUrl(t.albumId ?? t.id),
		duration: t.duration,
		libId: t.id,
		libAlbumId: t.albumId,
		lossless: t.lossless,
		format: t.format,
	};
}

/**
 * Builds a player track from a Deezer API/GW track. When the track is already
 * in the user's library (ownedLibId) the full local file is played instead of
 * the 30 second preview.
 */
export function fromDeezerTrack(t: any, ownedLibId?: string, albumFallback?: any): PlayerTrack | null {
	const id = String(t.id ?? t.SNG_ID ?? "");
	const preview = t.preview ?? t.trackPreview ?? t.MEDIA?.[0]?.HREF;
	const coverSmall =
		t.album?.cover_medium ??
		t.album?.cover_small ??
		t.albumPicture ??
		albumFallback?.cover_medium ??
		(t.ALB_PICTURE
			? `https://e-cdns-images.dzcdn.net/images/cover/${t.ALB_PICTURE}/250x250-000000-80-0-0.jpg`
			: undefined);
	const base = {
		title:
			(t.title ?? t.SNG_TITLE ?? t.trackTitle ?? "Unknown") +
			(t.title_version && !(t.title ?? "").includes(t.title_version) ? ` ${t.title_version}` : ""),
		artist: t.artist?.name ?? t.ART_NAME ?? t.artistName ?? "",
		album: t.album?.title ?? t.ALB_TITLE ?? t.albumTitle ?? albumFallback?.title,
		cover: deezerCoverSize(coverSmall, 250),
		coverLarge: deezerCoverSize(coverSmall, 1000),
		deezerId: id,
		deezerArtistId: String(t.artist?.id ?? t.ART_ID ?? t.artistID ?? ""),
		deezerAlbumId: String(t.album?.id ?? t.ALB_ID ?? t.albumID ?? albumFallback?.id ?? ""),
	};
	if (ownedLibId) {
		return {
			...base,
			key: `lib:${ownedLibId}`,
			kind: "library",
			src: libraryStreamUrl(ownedLibId),
			libId: ownedLibId,
			duration: Number(t.duration ?? t.DURATION) || undefined,
		};
	}
	if (!preview) return null;
	return {
		...base,
		key: `dz:${id}`,
		kind: "preview",
		src: previewUrl(preview),
		duration: 30,
	};
}

/* ---------- store ---------- */

function loadPersisted(): Partial<PlayerState> {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
	} catch {
		return {};
	}
}

function shuffled<T>(arr: T[]): T[] {
	const a = [...arr];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

let rafId = 0;
let lastTick = 0;
let resumeAt: number | null = null;
let initialized = false;

export const usePlayerStore = defineStore("player", {
	state: (): PlayerState => {
		const saved = loadPersisted();
		return {
			queue: saved.queue ?? [],
			originalQueue: null,
			index: saved.index ?? -1,
			isPlaying: false,
			isLoading: false,
			currentTime: 0,
			duration: 0,
			volume: saved.volume ?? 0.8,
			muted: false,
			shuffle: saved.shuffle ?? false,
			repeat: saved.repeat ?? "off",
			nowPlayingOpen: false,
			sidePanel: null,
			eqOpen: false,
			lyrics: null,
			lyricsKey: null,
			lyricsLoading: false,
		};
	},
	getters: {
		current: (s): PlayerTrack | null => s.queue[s.index] ?? null,
		upNext: (s): PlayerTrack[] => s.queue.slice(s.index + 1),
		history: (s): PlayerTrack[] => s.queue.slice(0, Math.max(0, s.index)),
		hasNext: (s) => s.index < s.queue.length - 1 || s.repeat === "all",
		progress: (s) => (s.duration ? s.currentTime / s.duration : 0),
		activeLyricIndex(s): number {
			const lines = s.lyrics?.synced;
			if (!lines?.length) return -1;
			const t = s.currentTime + 0.25;
			let lo = 0;
			let hi = lines.length - 1;
			let ans = -1;
			while (lo <= hi) {
				const mid = (lo + hi) >> 1;
				if (lines[mid].t <= t) {
					ans = mid;
					lo = mid + 1;
				} else hi = mid - 1;
			}
			return ans;
		},
	},
	actions: {
		init() {
			if (initialized) return;
			initialized = true;
			const a = engine.audio;
			engine.setVolume(this.volume);
			useEqStore().apply();

			a.addEventListener("play", () => {
				this.isPlaying = true;
				this.startTicker();
				this.updateMediaSession();
			});
			a.addEventListener("pause", () => {
				this.isPlaying = false;
				this.currentTime = a.currentTime;
				this.persist();
			});
			a.addEventListener("waiting", () => (this.isLoading = true));
			a.addEventListener("playing", () => (this.isLoading = false));
			a.addEventListener("canplay", () => (this.isLoading = false));
			a.addEventListener("loadedmetadata", () => {
				this.duration = isFinite(a.duration) ? a.duration : this.current?.duration ?? 0;
				if (resumeAt !== null) {
					a.currentTime = Math.min(resumeAt, this.duration || resumeAt);
					resumeAt = null;
				}
			});
			a.addEventListener("durationchange", () => {
				if (isFinite(a.duration)) this.duration = a.duration;
			});
			a.addEventListener("timeupdate", () => {
				if (!this.isPlaying) this.currentTime = a.currentTime;
			});
			a.addEventListener("ended", () => this.onEnded());
			a.addEventListener("error", () => {
				this.isLoading = false;
				if (this.current && a.src) {
					console.warn("Deejey: could not play", this.current.title);
					if (this.index < this.queue.length - 1) setTimeout(() => this.next(), 600);
				}
			});

			if ("mediaSession" in navigator) {
				const ms = navigator.mediaSession;
				ms.setActionHandler("play", () => this.play());
				ms.setActionHandler("pause", () => this.pause());
				ms.setActionHandler("previoustrack", () => this.previous());
				ms.setActionHandler("nexttrack", () => this.next());
				ms.setActionHandler("seekto", (d) => d.seekTime !== undefined && this.seek(d.seekTime));
				ms.setActionHandler("seekbackward", () => this.seek(this.currentTime - 10));
				ms.setActionHandler("seekforward", () => this.seek(this.currentTime + 10));
			}

			// Restore last session (paused)
			const saved = loadPersisted() as any;
			if (this.current) {
				a.src = this.current.src;
				resumeAt = saved.position ?? 0;
				this.currentTime = resumeAt ?? 0;
				this.duration = this.current.duration ?? 0;
			}
			window.addEventListener("beforeunload", () => this.persist());
		},

		persist() {
			localStorage.setItem(
				STORAGE_KEY,
				JSON.stringify({
					queue: this.queue.slice(0, 500),
					index: this.index,
					volume: this.volume,
					shuffle: this.shuffle,
					repeat: this.repeat,
					position: engine.audio.currentTime || 0,
				})
			);
		},

		startTicker() {
			cancelAnimationFrame(rafId);
			const tick = (ts: number) => {
				if (!this.isPlaying) return;
				if (ts - lastTick > 80) {
					lastTick = ts;
					this.currentTime = engine.audio.currentTime;
				}
				rafId = requestAnimationFrame(tick);
			};
			rafId = requestAnimationFrame(tick);
		},

		/* ----- queue management ----- */

		playTracks(tracks: (PlayerTrack | null)[], startIndex = 0, opts: { shuffle?: boolean } = {}) {
			const list = tracks.filter(Boolean) as PlayerTrack[];
			if (!list.length) return;
			const startTrack = tracks[startIndex] ?? list[0];
			let start = Math.max(0, list.indexOf(startTrack as PlayerTrack));
			if (opts.shuffle !== undefined) this.shuffle = opts.shuffle;
			if (this.shuffle) {
				this.originalQueue = list;
				const first = opts.shuffle ? list[Math.floor(Math.random() * list.length)] : list[start];
				this.queue = [first, ...shuffled(list.filter((t) => t !== first))];
				start = 0;
			} else {
				this.originalQueue = null;
				this.queue = list;
			}
			this.loadIndex(start, true);
		},

		playTrack(track: PlayerTrack | null) {
			if (!track) return;
			if (this.current?.key === track.key) return this.toggle();
			this.playTracks([track]);
		},

		playNext(track: PlayerTrack | null) {
			if (!track) return;
			if (!this.current) return this.playTrack(track);
			this.queue.splice(this.index + 1, 0, track);
			this.persist();
		},

		addToQueue(track: PlayerTrack | null) {
			if (!track) return;
			if (!this.current) return this.playTrack(track);
			this.queue.push(track);
			this.persist();
		},

		removeFromQueue(i: number) {
			if (i === this.index) return;
			this.queue.splice(i, 1);
			if (i < this.index) this.index--;
			this.persist();
		},

		/** Takes library tracks that are about to be deleted out of the queue (and stops them if playing). */
		releaseLibraryTracks(ids: Set<string>) {
			const cur = this.current;
			if (cur?.libId && ids.has(cur.libId)) {
				engine.audio.pause();
				engine.audio.removeAttribute("src");
				engine.audio.load(); // closes the HTTP stream so the file isn't held open
				this.isPlaying = false;
			}
			const keepCurrent = cur && !(cur.libId && ids.has(cur.libId));
			const next: PlayerTrack[] = [];
			let newIndex = 0;
			this.queue.forEach((t, i) => {
				if (t.libId && ids.has(t.libId)) return;
				if (i === this.index && keepCurrent) newIndex = next.length;
				else if (i < this.index) newIndex = next.length; // nearest surviving track before
				next.push(t);
			});
			this.queue = next;
			this.index = Math.min(newIndex, Math.max(0, next.length - 1));
			if (!keepCurrent) {
				this.currentTime = 0;
				this.duration = this.current?.duration ?? 0;
				this.updateMediaSession();
			}
			this.persist();
		},

		moveInQueue(from: number, to: number) {
			if (from === this.index || to <= this.index || to >= this.queue.length) return;
			const [t] = this.queue.splice(from, 1);
			this.queue.splice(to, 0, t);
			this.persist();
		},

		clearUpNext() {
			this.queue = this.queue.slice(0, this.index + 1);
			this.persist();
		},

		jumpTo(i: number) {
			this.loadIndex(i, true);
		},

		loadIndex(i: number, autoplay: boolean) {
			const track = this.queue[i];
			if (!track) return;
			engine.ensureGraph();
			this.index = i;
			this.currentTime = 0;
			this.duration = track.duration ?? 0;
			this.isLoading = true;
			engine.audio.src = track.src;
			if (autoplay) engine.audio.play().catch(() => (this.isLoading = false));
			this.updateMediaSession();
			this.persist();
			if (this.sidePanel === "lyrics" || this.nowPlayingOpen) this.loadLyrics();
		},

		/* ----- transport ----- */

		play() {
			if (!this.current) return;
			engine.ensureGraph();
			if (!engine.audio.src) engine.audio.src = this.current.src;
			engine.audio.play().catch(() => {});
		},
		pause() {
			engine.audio.pause();
		},
		toggle() {
			if (this.isPlaying) this.pause();
			else this.play();
		},
		next() {
			if (this.index < this.queue.length - 1) this.loadIndex(this.index + 1, true);
			else if (this.repeat === "all" && this.queue.length) this.loadIndex(0, true);
		},
		previous() {
			if (engine.audio.currentTime > 3 || this.index === 0) this.seek(0);
			else this.loadIndex(this.index - 1, true);
		},
		seek(t: number) {
			const d = this.duration || engine.audio.duration || 0;
			const time = Math.max(0, Math.min(d ? d - 0.1 : t, t));
			engine.audio.currentTime = time;
			this.currentTime = time;
		},
		onEnded() {
			if (this.repeat === "one") {
				this.seek(0);
				this.play();
			} else if (this.index < this.queue.length - 1 || this.repeat === "all") {
				this.next();
			} else {
				this.isPlaying = false;
				this.seek(0);
			}
		},
		setVolume(v: number) {
			this.volume = Math.min(1, Math.max(0, v));
			this.muted = false;
			engine.setVolume(this.volume);
			this.persist();
		},
		toggleMute() {
			this.muted = !this.muted;
			engine.setVolume(this.muted ? 0 : this.volume);
		},
		toggleShuffle() {
			this.shuffle = !this.shuffle;
			const cur = this.current;
			if (this.shuffle) {
				this.originalQueue = [...this.queue];
				const rest = this.queue.filter((_, i) => i !== this.index);
				this.queue = cur ? [cur, ...shuffled(rest)] : shuffled(rest);
				this.index = cur ? 0 : -1;
			} else if (this.originalQueue) {
				this.queue = this.originalQueue;
				this.index = cur ? Math.max(0, this.queue.findIndex((t) => t.key === cur.key)) : -1;
				this.originalQueue = null;
			}
			this.persist();
		},
		cycleRepeat() {
			this.repeat = this.repeat === "off" ? "all" : this.repeat === "all" ? "one" : "off";
			this.persist();
		},

		/* ----- UI ----- */

		toggleSidePanel(panel: Exclude<SidePanel, null>) {
			this.sidePanel = this.sidePanel === panel ? null : panel;
			if (this.sidePanel === "lyrics") this.loadLyrics();
		},
		openNowPlaying(open = true) {
			this.nowPlayingOpen = open;
			if (open) this.loadLyrics();
		},

		/* ----- lyrics ----- */

		async loadLyrics() {
			const t = this.current;
			if (!t || this.lyricsKey === t.key) return;
			this.lyricsKey = t.key;
			this.lyrics = null;
			this.lyricsLoading = true;
			try {
				const res = await getJson<LyricsResult>("lyrics", {
					libId: t.libId,
					deezerId: t.deezerId,
					artist: t.artist,
					title: t.title,
					album: t.album,
					duration: t.kind === "library" ? t.duration : undefined,
				});
				if (this.lyricsKey === t.key) this.lyrics = res;
			} catch {
				if (this.lyricsKey === t.key) this.lyrics = { source: "none", synced: null, plain: null };
			} finally {
				if (this.lyricsKey === t.key) this.lyricsLoading = false;
			}
		},

		updateMediaSession() {
			const t = this.current;
			if (!t || !("mediaSession" in navigator)) return;
			const art = t.coverLarge ?? t.cover;
			navigator.mediaSession.metadata = new MediaMetadata({
				title: t.title,
				artist: t.artist,
				album: t.album ?? "",
				artwork: art ? [{ src: new URL(art, location.href).href, sizes: "512x512" }] : [],
			});
			document.title = `${t.title} · ${t.artist} — Deejey`;
		},
	},
});
