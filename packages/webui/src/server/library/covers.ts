import { configFolder } from "@/deemixApp.js";
import { logger } from "@/helpers/logger.js";
import { createHash } from "crypto";
import type { Request, Response } from "express";
import fs from "fs";
import { dirname, join } from "path";
import type { Library } from "./library.js";

/**
 * Album art for the library.
 *
 * Covers saved by deemix are big (often 1400×1400, several hundred KB), but
 * grids and song rows show them at 40–200px. Loading the originals made the
 * library crawl, especially on phones and over the internet. With `?s=` the
 * cover is resized once, saved under <config>/cache/covers and served from
 * there afterwards. Without `?s=` the original is sent, as before.
 */

/** Thumbnail sizes in pixels; a request is rounded up to the next one */
const SIZES = [96, 160, 320, 640];
const BROWSER_CACHE = "public, max-age=604800"; // a week; covers rarely change
const DIR_TTL = 10 * 60 * 1000;

const thumbDir = join(configFolder, "cache", "covers");
let thumbDirReady = false;

/** The original embedded pictures, for covers that aren't separate files */
const embeddedCache = new Map<string, { type: string; data: Buffer } | null>();
const EMBEDDED_CACHE_MAX = 150;

/** Folder -> its cover image file, so a page of covers doesn't list each folder on disk again */
const dirCovers = new Map<string, { file: string | null; at: number }>();

/** Thumbnails being made right now, so the same one isn't made twice at once */
const inFlight = new Map<string, Promise<Buffer | null>>();

type SharpFn = typeof import("sharp");
let sharpLoad: Promise<SharpFn | null> | null = null;
function loadSharp() {
	sharpLoad ??= import("sharp")
		.then((m) => ((m as any).default ?? m) as SharpFn)
		.catch((e) => {
			logger.warn(`Cover thumbnails are off, the image library could not load: ${e?.message ?? e}`);
			return null;
		});
	return sharpLoad;
}

export function pickThumbSize(raw: unknown): number | null {
	const n = Number(raw);
	if (!Number.isFinite(n) || n <= 0) return null;
	return SIZES.find((s) => s >= n) ?? null; // bigger than the largest size: the original
}

function folderCoverFor(library: Library, trackId: string, trackPath: string): string | null {
	const dir = dirname(trackPath);
	const hit = dirCovers.get(dir);
	if (hit && Date.now() - hit.at < DIR_TTL) return hit.file;
	const file = library.coverFileFor(trackId);
	if (dirCovers.size > 5000) dirCovers.clear();
	dirCovers.set(dir, { file, at: Date.now() });
	return file;
}

async function embeddedCover(trackId: string, path: string) {
	if (embeddedCache.has(trackId)) return embeddedCache.get(trackId)!;
	let entry: { type: string; data: Buffer } | null = null;
	try {
		const { parseFile } = await import("music-metadata");
		const meta = await parseFile(path, { duration: false, skipCovers: false });
		const pic = meta.common.picture?.[0];
		if (pic) entry = { type: pic.format || "image/jpeg", data: Buffer.from(pic.data) };
	} catch {
		/* unreadable file: no cover */
	}
	if (embeddedCache.size >= EMBEDDED_CACHE_MAX) embeddedCache.delete(embeddedCache.keys().next().value!);
	embeddedCache.set(trackId, entry);
	return entry;
}

const mimeOf = (type: string) => (type.includes("/") ? type : `image/${type}`);

async function makeThumb(key: string, size: number, input: () => Promise<Buffer | string | null>) {
	const file = join(thumbDir, `${key}.jpg`);
	try {
		return await fs.promises.readFile(file);
	} catch {
		/* not made yet */
	}
	const sharp = await loadSharp();
	if (!sharp) return null;
	const src = await input();
	if (!src) return null;
	try {
		const out = await sharp(src, { failOn: "none" })
			.rotate()
			.resize(size, size, { fit: "cover", withoutEnlargement: true })
			.jpeg({ quality: 80, mozjpeg: true })
			.toBuffer();
		if (!thumbDirReady) {
			await fs.promises.mkdir(thumbDir, { recursive: true });
			thumbDirReady = true;
		}
		const tmp = `${file}.${process.pid}.tmp`;
		await fs.promises.writeFile(tmp, out);
		await fs.promises.rename(tmp, file).catch(() => fs.promises.unlink(tmp).catch(() => {}));
		return out;
	} catch (e: any) {
		logger.warn(`Could not make a cover thumbnail: ${e?.message ?? e}`);
		return null;
	}
}

/** GET /api/library/cover/:id?s=<px> — :id is an album or track id */
export async function sendCover(library: Library, req: Request, res: Response) {
	const id = String(req.params.id);
	const track = library.tracks.get(id) ?? library.tracks.get(library.albums.get(id)?.coverTrackId ?? "");
	if (!track) return res.status(404).end();

	const size = pickThumbSize(req.query.s);
	const folderCover = folderCoverFor(library, track.id, track.path);

	if (size) {
		// The key changes when the picture's file changes, so edited covers aren't served stale
		let stamp = "";
		try {
			stamp = String((await fs.promises.stat(folderCover ?? track.path)).mtimeMs);
		} catch {
			/* file gone */
		}
		const key = createHash("sha1")
			.update(`${folderCover ?? `embedded:${track.path}`}|${stamp}|${size}`)
			.digest("hex");

		let job = inFlight.get(key);
		if (!job) {
			job = makeThumb(key, size, async () => folderCover ?? (await embeddedCover(track.id, track.path))?.data ?? null);
			inFlight.set(key, job);
			job.finally(() => inFlight.delete(key));
		}
		const thumb = await job;
		if (thumb) {
			res.setHeader("Content-Type", "image/jpeg");
			res.setHeader("Cache-Control", BROWSER_CACHE);
			res.setHeader("ETag", `"${key}"`);
			if (req.headers["if-none-match"] === `"${key}"`) return res.status(304).end();
			return res.end(thumb);
		}
		// no thumbnail (no image library, or an unreadable picture): fall back to the original
	}

	if (folderCover) return res.sendFile(folderCover, { dotfiles: "allow", maxAge: "7d" });
	const cover = await embeddedCover(track.id, track.path);
	if (!cover) return res.status(404).end();
	res.setHeader("Content-Type", mimeOf(cover.type));
	res.setHeader("Cache-Control", BROWSER_CACHE);
	res.end(cover.data);
}
