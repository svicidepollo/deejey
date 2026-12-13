import type { Library } from "@/library/library.js";
import { dzTry, mapLimit, resolveArtistId, slimDzAlbum, slimDzArtist, slimDzTrack } from "./deezer.js";
import type { SavedTrack, UserData } from "./store.js";

/**
 * Deejey's recommendations ("For You").
 *
 * 1. Build a taste profile per account: every artist gets a score from what
 *    that account played (recent plays count more, skips count little),
 *    loved (counts a lot) and put in playlists.
 *    New accounts with no history start from the shared library instead.
 * 2. Expand it through Deezer's "similar artists" graph and pick top songs from
 *    those artists, plus deeper cuts from the favourites themselves.
 * 3. Remove songs the account already heard, loved, dismissed or that are
 *    already in the library, so everything is new — then mix by artist.
 */

const DAY = 86_400_000;
const norm = (s: string) =>
	s
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\(.*?\)|\[.*?\]/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

/** "A feat. B", "A, B", "A & B" -> "A" */
export const primaryArtist = (name: string) =>
	(name || "").split(/\s*(?:,|;|&|\/| x | feat\.?| ft\.?| featuring | with )\s*/i)[0].trim();

interface ArtistScore {
	name: string;
	deezerId?: string;
	score: number;
}

export interface TasteProfile {
	artists: ArtistScore[];
	personalized: boolean;
	heardIds: Set<string>;
	heardTitles: Set<string>;
}

export function buildProfile(d: UserData, library: Library): TasteProfile {
	const scores = new Map<string, ArtistScore>();
	const heardIds = new Set<string>(d.dismissed);
	const heardTitles = new Set<string>();
	const now = Date.now();

	const add = (t: SavedTrack, w: number) => {
		const name = primaryArtist(t.artist);
		const key = norm(name);
		if (!key) return;
		const s = scores.get(key) ?? { name, score: 0 };
		s.score += w;
		// Only trust the Deezer artist id when the track has a single artist
		if (!s.deezerId && t.deezerArtistId && name === t.artist.trim()) s.deezerId = t.deezerArtistId;
		scores.set(key, s);
	};
	const remember = (t: SavedTrack) => {
		if (t.deezerId) heardIds.add(t.deezerId);
		heardTitles.add(`${norm(primaryArtist(t.artist))}|${norm(t.title)}`);
	};

	for (const p of d.history) {
		const age = (now - p.at) / DAY;
		const decay = Math.pow(0.5, age / 30); // half-life: one month
		const quality = p.completed ? 1 : p.listened >= 30 ? 0.6 : 0.15; // skips barely count
		add(p.track, quality * decay);
		remember(p.track);
	}
	for (const t of d.loved) {
		add(t, 3 * Math.pow(0.5, (now - t.addedAt) / DAY / 120));
		remember(t);
	}
	for (const pl of d.playlists) for (const t of pl.tracks.slice(0, 300)) {
		add(t, 0.8);
		remember(t);
	}

	let artists = [...scores.values()].sort((a, b) => b.score - a.score);
	const personalized = artists.reduce((s, a) => s + a.score, 0) >= 1.5;

	if (!personalized) {
		// Cold start: lean on the household library (biggest artists first)
		const lib = [...library.artists.values()].sort((a, b) => b.trackCount - a.trackCount).slice(0, 12);
		const max = lib[0]?.trackCount || 1;
		for (const a of lib) {
			const key = norm(primaryArtist(a.name));
			const s = scores.get(key) ?? { name: primaryArtist(a.name), score: 0 };
			s.score += a.trackCount / max;
			scores.set(key, s);
		}
		artists = [...scores.values()].sort((a, b) => b.score - a.score);
	}
	return { artists, personalized, heardIds, heardTitles };
}

export interface Recommendations {
	generatedAt: number;
	personalized: boolean;
	seeds: { id: string; name: string; picture?: string }[];
	mix: (ReturnType<typeof slimDzTrack> & { reason: string })[];
	similar: { because: { id: string; name: string }; artists: ReturnType<typeof slimDzArtist>[] }[];
	newReleases: ReturnType<typeof slimDzAlbum>[];
}

function shuffle<T>(a: T[]) {
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

export async function recommend(profile: TasteProfile, library: Library): Promise<Recommendations> {
	// Resolve Deezer ids for the strongest artists
	const top = profile.artists.slice(0, 10);
	await mapLimit(top, 4, async (a) => {
		if (!a.deezerId) a.deezerId = (await resolveArtistId(a.name)) ?? undefined;
	});
	let seedList = top.filter((a) => a.deezerId).slice(0, 6);

	// Nothing to go on at all: seed from what's popular right now
	if (!seedList.length) {
		const chart = await dzTry<any>("/chart/0/artists?limit=6", { data: [] }, 6 * 3600_000);
		seedList = (chart.data ?? []).map((a: any) => ({ name: a.name, deezerId: String(a.id), score: 1 }));
	}

	const seedInfo = await mapLimit(seedList, 4, (a) => dzTry<any>(`/artist/${a.deezerId}`, null, 24 * 3600_000));
	const seeds = seedList.map((a, i) => ({
		id: a.deezerId!,
		name: seedInfo[i]?.name ?? a.name,
		picture: seedInfo[i]?.picture_medium,
	}));

	const related = await mapLimit(seeds, 4, (s) =>
		dzTry<any>(`/artist/${s.id}/related?limit=10`, { data: [] }, 12 * 3600_000)
	);
	const seedIds = new Set(seeds.map((s) => s.id));

	const isNew = (t: any) => {
		if (!t?.id || !t.preview) return false;
		if (profile.heardIds.has(String(t.id))) return false;
		if (profile.heardTitles.has(`${norm(primaryArtist(t.artist?.name ?? ""))}|${norm(t.title_short ?? t.title ?? "")}`))
			return false;
		// already in the library -> not "new music"
		return !library.findTrack({ title: t.title, artist: t.artist?.name, duration: t.duration });
	};

	// Per seed: songs from similar artists + deeper cuts from the seed itself
	const buckets = await mapLimit(seeds, 3, async (seed, i) => {
		const sims = (related[i]?.data ?? []).filter((a: any) => !seedIds.has(String(a.id))).slice(0, 5);
		const fromSimilar = await mapLimit(sims, 3, async (a: any) => {
			const topTracks = await dzTry<any>(`/artist/${a.id}/top?limit=8`, { data: [] }, 6 * 3600_000);
			return shuffle((topTracks.data ?? []).filter(isNew)).slice(0, 2);
		});
		const own = await dzTry<any>(`/artist/${seed.id}/top?limit=15`, { data: [] }, 6 * 3600_000);
		const deepCuts = shuffle((own.data ?? []).filter(isNew)).slice(0, 2);
		return [
			...fromSimilar.flat().map((t: any) => ({ ...slimDzTrack(t)!, reason: `Because you like ${seed.name}` })),
			...deepCuts.map((t: any) => ({ ...slimDzTrack(t)!, reason: `More from ${seed.name}` })),
		];
	});

	// Round-robin across seeds so one artist doesn't take over; max 2 songs per artist
	const mix: Recommendations["mix"] = [];
	const seen = new Set<string>();
	const perArtist = new Map<string, number>();
	const queues = buckets.map((b) => shuffle(b));
	while (mix.length < 40 && queues.some((q) => q.length)) {
		for (const q of queues) {
			const t = q.shift();
			if (!t || seen.has(t.id)) continue;
			const n = perArtist.get(t.artist.id) ?? 0;
			if (n >= 2) continue;
			seen.add(t.id);
			perArtist.set(t.artist.id, n + 1);
			mix.push(t);
		}
	}

	const similar = seeds.slice(0, 4).map((s, i) => ({
		because: { id: s.id, name: s.name },
		artists: (related[i]?.data ?? [])
			.filter((a: any) => !seedIds.has(String(a.id)))
			.slice(0, 12)
			.map(slimDzArtist)
			.filter(Boolean),
	}));

	// Recent releases from the favourite artists
	const cutoff = Date.now() - 365 * DAY;
	const albumLists = await mapLimit(seeds, 4, (s) =>
		dzTry<any>(`/artist/${s.id}/albums?limit=12`, { data: [] }, 6 * 3600_000)
	);
	const newReleases = albumLists
		.flatMap((l, i) => (l.data ?? []).map((a: any) => slimDzAlbum(a, { id: seeds[i].id, name: seeds[i].name })))
		.filter((a): a is NonNullable<typeof a> => !!a && !!a.releaseDate && Date.parse(a.releaseDate) >= cutoff)
		.sort((a, b) => Date.parse(b.releaseDate) - Date.parse(a.releaseDate))
		.slice(0, 16);

	return { generatedAt: Date.now(), personalized: profile.personalized, seeds, mix, similar, newReleases };
}
