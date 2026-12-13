import { currentUser } from "@/auth/index.js";
import type { Library } from "@/library/library.js";
import type { Application, Request, Response } from "express";
import { dzTry, previewUrlFor, slimDzAlbum, slimDzArtist, slimDzTrack } from "./deezer.js";
import { buildProfile, primaryArtist, recommend, type Recommendations } from "./recommend.js";
import { cleanTrack, type SavedTrack, type UserDataStore } from "./store.js";

const api = (path: string) => `*/api${path}`;

type ProxyAudio = (url: string, req: Request, res: Response) => void;

const recCache = new Map<string, { at: number; data: Recommendations }>();
const recInflight = new Map<string, Promise<Recommendations>>();
const REC_TTL = 30 * 60_000;

export function registerUserDataApis(app: Application, store: UserDataStore, library: Library, proxyAudio: ProxyAudio) {
	const uid = (req: Request) => currentUser(req)!.id;

	/** Library files that were deleted since a song was saved can't be played any more */
	const playable = (t: SavedTrack) => !t.libId || library.tracks.has(t.libId) || !!t.deezerId;
	const refresh = <T extends SavedTrack>(t: T): T => {
		if (t.libId && !library.tracks.has(t.libId) && t.deezerId)
			return { ...t, libId: undefined, libAlbumId: undefined, kind: "preview", key: `dz:${t.deezerId}` };
		return t;
	};

	const summary = (p: ReturnType<UserDataStore["get"]>["playlists"][number]) => ({
		id: p.id,
		name: p.name,
		description: p.description,
		createdAt: p.createdAt,
		updatedAt: p.updatedAt,
		count: p.tracks.length,
		duration: p.tracks.reduce((s, t) => s + (t.duration || 0), 0),
		covers: [...new Set(p.tracks.map((t) => t.cover).filter(Boolean))].slice(0, 4),
	});

	/* ----- overview for Home ----- */

	app.get(api("/me"), (req, res) => {
		const d = store.get(uid(req));
		// recently played: newest first, one entry per song
		const seen = new Set<string>();
		const recent = d.history
			.filter((p) => !seen.has(p.track.key) && seen.add(p.track.key) && playable(p.track))
			.slice(0, 30)
			.map((p) => ({ ...refresh(p.track), playedAt: p.at }));

		// top artists over the last 90 days
		const since = Date.now() - 90 * 86_400_000;
		const artists = new Map<string, { name: string; plays: number; cover?: string; deezerArtistId?: string; libAlbumId?: string }>();
		for (const p of d.history) {
			if (p.at < since) break;
			const name = primaryArtist(p.track.artist);
			if (!name) continue;
			const a = artists.get(name.toLowerCase()) ?? { name, plays: 0 };
			a.plays++;
			a.cover ??= p.track.cover;
			if (!a.deezerArtistId && p.track.deezerArtistId && p.track.artist === name) a.deezerArtistId = p.track.deezerArtistId;
			artists.set(name.toLowerCase(), a);
		}
		const topArtists = [...artists.values()].sort((a, b) => b.plays - a.plays).slice(0, 12);

		const resume = d.resume && playable(d.resume.track) ? { ...d.resume, track: refresh(d.resume.track) } : null;
		res.send({
			playlists: d.playlists.map(summary),
			loved: { count: d.loved.length, covers: d.loved.slice(0, 4).map((t) => t.cover).filter(Boolean) },
			lovedKeys: d.loved.map((t) => t.key),
			recent,
			topArtists,
			searches: d.searches,
			resume,
			stats: {
				plays: d.history.length,
				minutes: Math.round(d.history.reduce((s, p) => s + (p.listened || 0), 0) / 60),
			},
		});
	});

	/* ----- playlists ----- */

	app.get(api("/me/playlists"), (req, res) => res.send(store.get(uid(req)).playlists.map(summary)));

	app.post(api("/me/playlists"), (req, res) => {
		try {
			const { name, description, tracks } = req.body ?? {};
			const p = store.createPlaylist(uid(req), String(name ?? ""), String(description ?? ""));
			const list = Array.isArray(tracks) ? tracks.map(cleanTrack).filter(Boolean) as SavedTrack[] : [];
			if (list.length) store.addToPlaylist(uid(req), p.id, list);
			res.send(summary(p));
		} catch (e: any) {
			res.status(400).send({ error: e.message });
		}
	});

	app.get(api("/me/playlists/:id"), (req, res) => {
		const p = store.playlist(uid(req), String(req.params.id));
		if (!p) return res.status(404).send({ error: "Playlist not found" });
		res.send({ ...summary(p), tracks: p.tracks.filter(playable).map(refresh) });
	});

	app.patch(api("/me/playlists/:id"), (req, res) => {
		const { name, description, order } = req.body ?? {};
		const p = store.updatePlaylist(uid(req), String(req.params.id), { name, description, order });
		if (!p) return res.status(404).send({ error: "Playlist not found" });
		res.send({ ...summary(p), tracks: p.tracks.filter(playable).map(refresh) });
	});

	app.delete(api("/me/playlists/:id"), (req, res) => {
		if (!store.deletePlaylist(uid(req), String(req.params.id)))
			return res.status(404).send({ error: "Playlist not found" });
		res.send({ ok: true });
	});

	app.post(api("/me/playlists/:id/tracks"), (req, res) => {
		const list = (Array.isArray(req.body?.tracks) ? req.body.tracks : []).slice(0, 5000).map(cleanTrack).filter(Boolean);
		if (!list.length) return res.status(400).send({ error: "No songs to add" });
		const r = store.addToPlaylist(uid(req), String(req.params.id), list as SavedTrack[]);
		if (!r) return res.status(404).send({ error: "Playlist not found" });
		res.send({ playlist: summary(r.playlist), added: r.added, skipped: r.skipped });
	});

	app.post(api("/me/playlists/:id/remove"), (req, res) => {
		const keys = new Set((Array.isArray(req.body?.keys) ? req.body.keys : []).map(String));
		const p = store.playlist(uid(req), String(req.params.id));
		if (!p) return res.status(404).send({ error: "Playlist not found" });
		const updated = store.updatePlaylist(uid(req), p.id, { order: p.tracks.map((t) => t.key).filter((k) => !keys.has(k)) });
		res.send({ ...summary(updated!), tracks: updated!.tracks.filter(playable).map(refresh) });
	});

	/* ----- loved songs ----- */

	app.get(api("/me/loved"), (req, res) => res.send(store.get(uid(req)).loved.filter(playable).map(refresh)));

	app.post(api("/me/loved"), (req, res) => {
		const track = cleanTrack(req.body?.track);
		if (!track) return res.status(400).send({ error: "Bad song" });
		store.setLoved(uid(req), track, req.body?.loved !== false);
		recCache.delete(uid(req));
		res.send({ ok: true, loved: req.body?.loved !== false });
	});

	/* ----- listening history & continue playing ----- */

	app.get(api("/me/history"), (req, res) => {
		const limit = Math.min(500, Number(req.query.limit) || 100);
		res.send(
			store
				.get(uid(req))
				.history.filter((p) => playable(p.track))
				.slice(0, limit)
				.map((p) => ({ ...p, track: refresh(p.track) }))
		);
	});

	app.post(api("/me/history"), (req, res) => {
		const track = cleanTrack(req.body?.track);
		if (!track) return res.status(400).send({ error: "Bad song" });
		const listened = Math.max(0, Math.min(36000, Number(req.body?.listened) || 0));
		store.addPlay(uid(req), track, listened, !!req.body?.completed);
		res.send({ ok: true });
	});

	app.delete(api("/me/history"), (req, res) => {
		store.clearHistory(uid(req));
		recCache.delete(uid(req));
		res.send({ ok: true });
	});

	app.post(api("/me/resume"), (req, res) => {
		const track = cleanTrack(req.body?.track);
		const d = store.get(uid(req));
		d.resume = track
			? { track, position: Math.max(0, Number(req.body?.position) || 0), at: Date.now() }
			: null;
		store.save(uid(req));
		res.send({ ok: true });
	});

	/* ----- searches ----- */

	app.post(api("/me/searches"), (req, res) => {
		if (typeof req.body?.q === "string") store.addSearch(uid(req), req.body.q);
		res.send({ ok: true });
	});

	app.delete(api("/me/searches"), (req, res) => {
		const d = store.get(uid(req));
		const q = typeof req.body?.q === "string" ? req.body.q.toLowerCase() : null;
		d.searches = q ? d.searches.filter((s) => s.q.toLowerCase() !== q) : [];
		store.save(uid(req));
		res.send({ ok: true });
	});

	/* ----- recommendations ----- */

	app.get(api("/me/recommendations"), async (req, res) => {
		const id = uid(req);
		const force = req.query.refresh === "1";
		const hit = recCache.get(id);
		if (hit && !force && Date.now() - hit.at < REC_TTL) return res.send(hit.data);
		try {
			let p = recInflight.get(id);
			if (!p) {
				p = recommend(buildProfile(store.get(id), library), library);
				recInflight.set(id, p);
			}
			const data = await p;
			recCache.set(id, { at: Date.now(), data });
			res.send(data);
		} catch (e: any) {
			res.status(502).send({ error: `Couldn't reach Deezer: ${e?.message ?? e}` });
		} finally {
			recInflight.delete(id);
		}
	});

	/** "Not interested": hide a song from future recommendations */
	app.post(api("/me/dismiss"), (req, res) => {
		const id = String(req.body?.deezerId ?? "");
		if (!/^\d+$/.test(id)) return res.status(400).send({ error: "Bad id" });
		const d = store.get(uid(req));
		if (!d.dismissed.includes(id)) d.dismissed = [id, ...d.dismissed].slice(0, 2000);
		store.save(uid(req));
		const hit = recCache.get(uid(req));
		if (hit) hit.data.mix = hit.data.mix.filter((t) => t?.id !== id);
		res.send({ ok: true });
	});

	/* ----- discovery catalogue (public Deezer data, shared cache) ----- */

	app.get(api("/discover/genres"), async (_req, res) => {
		const g = await dzTry<any>("/genre", { data: [] }, 24 * 3600_000);
		res.send(
			(g.data ?? [])
				.filter((x: any) => x.id !== 0)
				.map((x: any) => ({ id: String(x.id), name: x.name, picture: x.picture_medium ?? x.picture }))
		);
	});

	app.get(api("/discover/genre/:id"), async (req, res) => {
		const id = String(req.params.id);
		if (!/^\d+$/.test(id)) return res.status(400).send({ error: "Bad genre" });
		const [genre, tracks, albums, artists, playlists] = await Promise.all([
			dzTry<any>(`/genre/${id}`, null, 24 * 3600_000),
			dzTry<any>(`/chart/${id}/tracks?limit=50`, { data: [] }, 3 * 3600_000),
			dzTry<any>(`/chart/${id}/albums?limit=24`, { data: [] }, 3 * 3600_000),
			dzTry<any>(`/genre/${id}/artists`, { data: [] }, 24 * 3600_000),
			dzTry<any>(`/chart/${id}/playlists?limit=12`, { data: [] }, 3 * 3600_000),
		]);
		if (!genre) return res.status(404).send({ error: "Genre not found" });
		res.send({
			id,
			name: genre.name,
			picture: genre.picture_big ?? genre.picture_medium,
			tracks: (tracks.data ?? []).map(slimDzTrack).filter(Boolean),
			albums: (albums.data ?? []).map((a: any) => slimDzAlbum(a)).filter(Boolean),
			artists: (artists.data ?? []).slice(0, 24).map(slimDzArtist).filter(Boolean),
			playlists: (playlists.data ?? []).map((p: any) => ({
				id: String(p.id),
				title: p.title,
				picture: p.picture_medium,
				count: p.nb_tracks,
			})),
		});
	});

	app.get(api("/discover/overview"), async (_req, res) => {
		const [chart, releases, selection] = await Promise.all([
			dzTry<any>("/chart/0?limit=30", {}, 3 * 3600_000),
			dzTry<any>("/editorial/0/releases?limit=30", { data: [] }, 3 * 3600_000),
			// Deezer's "releases" feed is sometimes empty: fall back to the editors' picks
			dzTry<any>("/editorial/0/selection?limit=30", { data: [] }, 3 * 3600_000),
		]);
		if (!releases.data?.length) releases.data = selection.data ?? [];
		res.send({
			topTracks: (chart.tracks?.data ?? []).map(slimDzTrack).filter(Boolean),
			topAlbums: (chart.albums?.data ?? []).map((a: any) => slimDzAlbum(a)).filter(Boolean),
			topArtists: (chart.artists?.data ?? []).map(slimDzArtist).filter(Boolean),
			topPlaylists: (chart.playlists?.data ?? []).map((p: any) => ({
				id: String(p.id),
				title: p.title,
				picture: p.picture_medium,
				count: p.nb_tracks,
			})),
			newReleases: (releases.data ?? []).map((a: any) => slimDzAlbum(a)).filter(Boolean),
		});
	});

	const slimPlaylist = (p: any) =>
		p?.id ? { id: String(p.id), title: p.title, picture: p.picture_medium ?? p.picture, count: p.nb_tracks, by: p.user?.name ?? p.creator?.name } : null;

	/* ----- artist page: top songs, releases, similar artists ----- */

	app.get(api("/discover/artist/:id"), async (req, res) => {
		const id = String(req.params.id);
		if (!/^\d+$/.test(id)) return res.status(400).send({ error: "Bad artist" });
		const [artist, top, albums, related, playlists] = await Promise.all([
			dzTry<any>(`/artist/${id}`, null, 6 * 3600_000),
			dzTry<any>(`/artist/${id}/top?limit=50`, { data: [] }, 6 * 3600_000),
			dzTry<any>(`/artist/${id}/albums?limit=300`, { data: [] }, 6 * 3600_000),
			dzTry<any>(`/artist/${id}/related?limit=20`, { data: [] }, 24 * 3600_000),
			dzTry<any>(`/artist/${id}/playlists?limit=12`, { data: [] }, 24 * 3600_000),
		]);
		if (!artist?.id) return res.status(404).send({ error: "Artist not found" });
		const releases = (albums.data ?? [])
			.map((a: any) => slimDzAlbum(a, artist))
			.filter(Boolean)
			.sort((a: any, b: any) => String(b.releaseDate ?? "").localeCompare(String(a.releaseDate ?? "")));
		res.send({
			id,
			name: artist.name,
			picture: artist.picture_xl ?? artist.picture_big,
			fans: artist.nb_fan,
			albumCount: artist.nb_album,
			link: artist.link,
			top: (top.data ?? []).map(slimDzTrack).filter(Boolean),
			releases,
			related: (related.data ?? []).map(slimDzArtist).filter(Boolean),
			playlists: (playlists.data ?? []).map(slimPlaylist).filter(Boolean),
		});
	});

	/* ----- search: Deezer catalogue + this server's library ----- */

	const norm = (s: string) =>
		s
			.normalize("NFKD")
			.replace(/[̀-ͯ]/g, "")
			.toLowerCase();

	app.get(api("/discover/search"), async (req, res) => {
		const q = String(req.query.q ?? "").trim().slice(0, 200);
		if (!q) return res.send({ q, tracks: [], albums: [], artists: [], playlists: [], library: { tracks: [], albums: [] } });
		const enc = encodeURIComponent(q);
		const ttl = 10 * 60_000;
		const [tracks, albums, artists, playlists] = await Promise.all([
			dzTry<any>(`/search/track?q=${enc}&limit=50`, { data: [] }, ttl),
			dzTry<any>(`/search/album?q=${enc}&limit=30`, { data: [] }, ttl),
			dzTry<any>(`/search/artist?q=${enc}&limit=20`, { data: [] }, ttl),
			dzTry<any>(`/search/playlist?q=${enc}&limit=20`, { data: [] }, ttl),
		]);

		// every word has to appear in title, artist or album
		const words = norm(q).split(/\s+/).filter(Boolean);
		const hits = (hay: string) => words.every((w) => hay.includes(w));
		const libTracks = library
			.listTracks()
			.filter((t: any) => hits(norm(`${t.title} ${t.artist} ${t.album}`)))
			.slice(0, 30);
		const libAlbums = [...library.albums.values()].filter((a) => hits(norm(`${a.title} ${a.artist}`))).slice(0, 20);

		res.send({
			q,
			tracks: (tracks.data ?? []).map(slimDzTrack).filter(Boolean),
			albums: (albums.data ?? []).map((a: any) => slimDzAlbum(a)).filter(Boolean),
			artists: (artists.data ?? []).map(slimDzArtist).filter(Boolean),
			playlists: (playlists.data ?? []).map(slimPlaylist).filter(Boolean),
			library: { tracks: libTracks, albums: libAlbums },
		});
	});

	/* ----- previews by Deezer id (links expire, so they're looked up when played) ----- */

	app.get(api("/preview/track/:id"), async (req, res) => {
		const url = await previewUrlFor(String(req.params.id));
		if (!url) return res.status(404).end();
		proxyAudio(url, req, res);
	});
}
