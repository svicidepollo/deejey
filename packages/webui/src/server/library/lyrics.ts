import { logger } from "@/helpers/logger.js";
import type { Deezer } from "deezer-sdk";
import fs from "fs";
import got from "got";
import { decode } from "html-entities";
import { lrcPathFor, type LibraryTrack } from "./library.js";

export interface LyricLine {
	t: number; // seconds
	text: string;
}

export interface LyricsResult {
	source: "lrc-file" | "embedded" | "deezer" | "lrclib" | "none";
	synced: LyricLine[] | null;
	plain: string | null;
}

const cache = new Map<string, LyricsResult>();
const CACHE_MAX = 500;

function remember(key: string, value: LyricsResult) {
	if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
	cache.set(key, value);
	return value;
}

/** Parses an .lrc document ("[mm:ss.xx] line") into timed lines */
export function parseLrc(lrc: string): LyricLine[] {
	const out: LyricLine[] = [];
	let offset = 0;
	for (const rawLine of lrc.split(/\r?\n/)) {
		const off = rawLine.match(/^\[offset:\s*([+-]?\d+)\]/i);
		if (off) {
			offset = parseInt(off[1]) / 1000;
			continue;
		}
		const stamps = [...rawLine.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
		if (!stamps.length) continue;
		const text = rawLine.replace(/\[[^\]]*\]/g, "").trim();
		for (const s of stamps) {
			const t = parseInt(s[1]) * 60 + parseFloat(s[2].replace(":", ".")) - offset;
			out.push({ t: Math.max(0, t), text });
		}
	}
	return out.sort((a, b) => a.t - b.t);
}

function fromLocalFile(track: LibraryTrack): LyricsResult | null {
	const lrc = lrcPathFor(track.path);
	if (fs.existsSync(lrc)) {
		const text = fs.readFileSync(lrc, "utf-8");
		const synced = parseLrc(text);
		if (synced.length) return { source: "lrc-file", synced, plain: synced.map((l) => l.text).join("\n") };
		if (text.trim()) return { source: "lrc-file", synced: null, plain: text.trim() };
	}
	return null;
}

async function fromEmbedded(track: LibraryTrack): Promise<LyricsResult | null> {
	try {
		const { parseFile } = await import("music-metadata");
		const meta = await parseFile(track.path, { skipCovers: true, duration: false });
		const tags: any[] = (meta.common as any).lyrics ?? [];
		for (const tag of tags) {
			if (typeof tag === "string" && tag.trim()) {
				const synced = parseLrc(tag);
				return synced.length
					? { source: "embedded", synced, plain: synced.map((l) => l.text).join("\n") }
					: { source: "embedded", synced: null, plain: tag.trim() };
			}
			if (tag?.syncText?.length) {
				const synced = tag.syncText
					.filter((l: any) => typeof l.timestamp === "number")
					.map((l: any) => ({ t: l.timestamp / 1000, text: String(l.text ?? "").trim() }));
				if (synced.length)
					return { source: "embedded", synced, plain: synced.map((l: LyricLine) => l.text).join("\n") };
			}
			if (tag?.text?.trim()) {
				const synced = parseLrc(tag.text);
				return synced.length
					? { source: "embedded", synced, plain: synced.map((l) => l.text).join("\n") }
					: { source: "embedded", synced: null, plain: tag.text.trim() };
			}
		}
	} catch (e: any) {
		logger.warn(`Lyrics: failed to read embedded lyrics: ${e?.message}`);
	}
	return null;
}

async function fromDeezer(dz: Deezer | undefined, deezerId: string): Promise<LyricsResult | null> {
	if (!dz?.loggedIn || !deezerId || deezerId === "0") return null;
	try {
		const res: any = await dz.gw.get_track_lyrics(deezerId);
		if (res?.LYRICS_SYNC_JSON?.length) {
			const synced = (res.LYRICS_SYNC_JSON as any[])
				.filter((l) => l.milliseconds !== undefined)
				.map((l) => ({ t: parseInt(l.milliseconds) / 1000, text: decode(l.line ?? "") }));
			return { source: "deezer", synced, plain: res.LYRICS_TEXT ? decode(res.LYRICS_TEXT) : null };
		}
		if (res?.LYRICS_TEXT) return { source: "deezer", synced: null, plain: decode(res.LYRICS_TEXT) };
	} catch {
		/* Deezer has no lyrics for this track or the endpoint is unavailable */
	}
	return null;
}

async function fromLrclib(q: {
	artist: string;
	title: string;
	album?: string;
	duration?: number;
}): Promise<LyricsResult | null> {
	if (!q.artist || !q.title) return null;
	const headers = { "User-Agent": "Deejey/1.0 (self-hosted music manager)" };
	const toResult = (r: any): LyricsResult | null => {
		if (!r || r.instrumental) return null;
		if (r.syncedLyrics) {
			const synced = parseLrc(r.syncedLyrics);
			if (synced.length) return { source: "lrclib", synced, plain: r.plainLyrics ?? null };
		}
		if (r.plainLyrics) return { source: "lrclib", synced: null, plain: r.plainLyrics };
		return null;
	};
	try {
		const params: Record<string, string> = { artist_name: q.artist, track_name: q.title };
		if (q.album) params.album_name = q.album;
		if (q.duration) params.duration = String(Math.round(q.duration));
		const r = await got("https://lrclib.net/api/get", {
			searchParams: params,
			headers,
			timeout: { request: 8000 },
			retry: { limit: 0 },
		}).json();
		const res = toResult(r);
		if (res) return res;
	} catch {
		/* 404 => try search */
	}
	try {
		const list: any[] = await got("https://lrclib.net/api/search", {
			searchParams: { track_name: q.title, artist_name: q.artist },
			headers,
			timeout: { request: 8000 },
			retry: { limit: 0 },
		}).json();
		const best =
			list.find((r) => r.syncedLyrics && (!q.duration || Math.abs(r.duration - q.duration) < 6)) ??
			list.find((r) => r.syncedLyrics) ??
			list[0];
		return toResult(best);
	} catch {
		return null;
	}
}

export async function getLyrics(opts: {
	track?: LibraryTrack | null;
	deezerId?: string;
	artist?: string;
	title?: string;
	album?: string;
	duration?: number;
	dz?: Deezer;
	useLrclib: boolean;
}): Promise<LyricsResult> {
	const artist = opts.track?.artist ?? opts.artist ?? "";
	const title = opts.track?.title ?? opts.title ?? "";
	const album = opts.track?.album ?? opts.album;
	const duration = opts.track?.duration || opts.duration;
	const key = opts.track ? `lib:${opts.track.id}:${opts.track.mtime}` : `dz:${opts.deezerId}:${artist}:${title}`;
	const hit = cache.get(key);
	if (hit) return hit;

	let result: LyricsResult | null = null;
	if (opts.track) {
		result = fromLocalFile(opts.track) ?? (await fromEmbedded(opts.track));
		// Prefer synced lyrics from online sources if the file only has plain text
		if (result && !result.synced) {
			const online =
				(await fromDeezer(opts.dz, opts.deezerId ?? "")) ??
				(opts.useLrclib ? await fromLrclib({ artist, title, album, duration }) : null);
			if (online?.synced) result = online;
		}
	}
	if (!result) result = await fromDeezer(opts.dz, opts.deezerId ?? "");
	if (!result && opts.useLrclib) result = await fromLrclib({ artist, title, album, duration });

	return remember(key, result ?? { source: "none", synced: null, plain: null });
}
