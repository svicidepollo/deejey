import got from "got";
import { logger } from "@/helpers/logger.js";

/**
 * Tiny cached client for Deezer's public catalogue API (no login needed).
 * Used for recommendations, genres and fresh preview links.
 */

const API = "https://api.deezer.com";
const cache = new Map<string, { at: number; ttl: number; data: any }>();
const inflight = new Map<string, Promise<any>>();
const MAX_ENTRIES = 3000;

export async function dzGet<T = any>(path: string, ttlMs = 30 * 60_000): Promise<T> {
	const hit = cache.get(path);
	if (hit && Date.now() - hit.at < hit.ttl) return hit.data;
	if (inflight.has(path)) return inflight.get(path)!;

	const p = (async () => {
		try {
			const data: any = await got(`${API}${path}`, { timeout: { request: 10_000 }, retry: { limit: 1 } }).json();
			if (data?.error) throw new Error(data.error.message ?? "Deezer API error");
			if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
			cache.set(path, { at: Date.now(), ttl: ttlMs, data });
			return data;
		} finally {
			inflight.delete(path);
		}
	})();
	inflight.set(path, p);
	return p;
}

/** Same as dzGet but never throws (returns the fallback and logs at debug level) */
export async function dzTry<T = any>(path: string, fallback: T, ttlMs?: number): Promise<T> {
	try {
		return await dzGet<T>(path, ttlMs);
	} catch (e: any) {
		logger.debug?.(`Deezer API ${path}: ${e?.message ?? e}`);
		return fallback;
	}
}

/** Runs async jobs with limited concurrency */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
	const out: R[] = new Array(items.length);
	let next = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (next < items.length) {
			const i = next++;
			out[i] = await fn(items[i], i);
		}
	});
	await Promise.all(workers);
	return out;
}

const artistIdByName = new Map<string, string | null>();

/** Finds the Deezer artist id for a name (cached) */
export async function resolveArtistId(name: string): Promise<string | null> {
	const key = name.trim().toLowerCase();
	if (!key) return null;
	if (artistIdByName.has(key)) return artistIdByName.get(key)!;
	const res = await dzTry<any>(`/search/artist?q=${encodeURIComponent(name)}&limit=3`, { data: [] }, 24 * 3600_000);
	const exact = res.data?.find((a: any) => a.name?.trim().toLowerCase() === key);
	const id = exact ? String(exact.id) : res.data?.[0] ? String(res.data[0].id) : null;
	artistIdByName.set(key, id);
	return id;
}

/** Fresh 30s preview URL for a Deezer track (preview links expire, so never store them) */
export async function previewUrlFor(trackId: string): Promise<string | null> {
	if (!/^\d+$/.test(trackId)) return null;
	const t = await dzTry<any>(`/track/${trackId}`, null, 10 * 60_000);
	return t?.preview || null;
}

/** Normalises a Deezer API track into the compact shape the client uses */
export function slimDzTrack(t: any) {
	if (!t?.id) return null;
	return {
		id: String(t.id),
		title: t.title_short && t.title_version ? `${t.title_short} ${t.title_version}`.trim() : t.title,
		duration: t.duration,
		preview: !!t.preview,
		link: t.link,
		artist: { id: String(t.artist?.id ?? ""), name: t.artist?.name ?? "", picture: t.artist?.picture_medium },
		album: {
			id: String(t.album?.id ?? ""),
			title: t.album?.title ?? "",
			cover: t.album?.cover_medium ?? t.album?.cover,
			coverBig: t.album?.cover_xl ?? t.album?.cover_big,
		},
	};
}

export function slimDzArtist(a: any) {
	if (!a?.id) return null;
	return { id: String(a.id), name: a.name, picture: a.picture_medium ?? a.picture, fans: a.nb_fan };
}

export function slimDzAlbum(a: any, artist?: any) {
	if (!a?.id) return null;
	return {
		id: String(a.id),
		title: a.title,
		cover: a.cover_medium ?? a.cover,
		releaseDate: a.release_date,
		type: a.record_type,
		link: a.link,
		artist: { id: String((a.artist ?? artist)?.id ?? ""), name: (a.artist ?? artist)?.name ?? "" },
	};
}
