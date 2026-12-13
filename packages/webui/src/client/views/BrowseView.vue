<script setup lang="ts">
/**
 * Browse: search, personal recommendations ("Made for You"), similar artists,
 * new releases, genres & moods, top songs, top playlists and country charts.
 */
import MediaTile from "@/components/music/MediaTile.vue";
import SongList from "@/components/music/SongList.vue";
import TrackTile from "@/components/music/TrackTile.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { getChartsData } from "@/data/charts";
import { toSaved, useMeStore, type DzAlbum, type DzArtist, type DzTrack } from "@/stores/me";
import { isValidURL } from "@/utils/utils";
import { usePlayerStore } from "@/stores/player";
import { useDzPlayable } from "@/use/dz-tracks";
import { sendAddToQueue } from "@/utils/downloads";
import { getJson } from "@/utils/media-urls";
import { toast } from "@/utils/toasts";
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

interface Overview {
	topTracks: DzTrack[];
	topAlbums: DzAlbum[];
	topArtists: DzArtist[];
	topPlaylists: { id: string; title: string; picture?: string; count: number }[];
	newReleases: DzAlbum[];
}
interface Genre {
	id: string;
	name: string;
	picture?: string;
}

// Shared catalogue data is cached for the session (it changes a few times a day)
let overviewCache: Overview | null = null;
let genresCache: Genre[] | null = null;
let countriesCache: any[] | null = null;

const me = useMeStore();
const player = usePlayerStore();
const router = useRouter();

const term = ref("");
const overview = ref<Overview | null>(overviewCache);
const genres = ref<Genre[]>(genresCache ?? []);
const countries = ref<any[]>(countriesCache ?? []);
const showAllCountries = ref(false);
const showAllTop = ref(false);

const recs = computed(() => me.recs);
const mixTracks = useDzPlayable(computed(() => recs.value?.mix ?? []));
const topTracks = useDzPlayable(computed(() => overview.value?.topTracks ?? []));

const jumps = [
	{ id: "for-you", label: "For You", icon: "auto_awesome" },
	{ id: "genres", label: "Genres & Moods", icon: "category" },
	{ id: "new", label: "New Releases", icon: "new_releases" },
	{ id: "top", label: "Top Songs", icon: "trending_up" },
	{ id: "playlists", label: "Playlists", icon: "queue_music" },
	{ id: "charts", label: "Charts by Country", icon: "public" },
];

onMounted(async () => {
	me.loadRecs();
	if (!me.loaded) me.load();
	const tasks: Promise<unknown>[] = [];
	if (!overviewCache)
		tasks.push(getJson<Overview>("discover/overview").then((o) => (overview.value = overviewCache = o)));
	if (!genresCache) tasks.push(getJson<Genre[]>("discover/genres").then((g) => (genres.value = genresCache = g)));
	if (!countriesCache)
		tasks.push(
			getChartsData().then((c: any) => (countries.value = countriesCache = c?.data ?? []))
		);
	await Promise.allSettled(tasks);
});

function search(q = term.value) {
	q = q.trim();
	if (!q) return;
	if (isValidURL(q)) {
		// a pasted Deezer / Spotify link downloads straight away, like the sidebar search
		sendAddToQueue(q.replace(/\n/g, ";"));
		toast("Added to downloads", "download");
		term.value = "";
		return;
	}
	router.push({ name: "Search", query: { term: q } });
}

function jump(id: string) {
	document.getElementById(`browse-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function playMix(shuffle: boolean) {
	if (!mixTracks.value.length) return;
	player.playTracks(mixTracks.value, 0, { shuffle });
}

function downloadAlbum(a: DzAlbum) {
	sendAddToQueue(a.link ?? `https://www.deezer.com/album/${a.id}`);
	toast(`Downloading “${a.title}”`, "download");
}

async function saveMix() {
	if (!mixTracks.value.length) return;
	const date = new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" });
	await me.createPlaylist(`Discovery Mix · ${date}`, mixTracks.value.map(toSaved));
}

const year = (d?: string) => (d ? d.slice(0, 4) : "");
const visibleCountries = computed(() => (showAllCountries.value ? countries.value : countries.value.slice(0, 12)));
</script>

<template>
	<div class="dj-browse">
		<h1 class="dj-page-title">Browse</h1>

		<form class="dj-bigsearch" role="search" @submit.prevent="search()">
			<DjIcon name="search" :size="20" />
			<input
				v-model="term"
				type="search"
				enterkeyhint="search"
				placeholder="Artists, songs, albums, playlists… or paste a Deezer link"
				aria-label="Search Deezer"
			/>
			<button v-if="term" class="dj-btn dj-btn--small">Search</button>
		</form>

		<div v-if="me.searches.length" class="dj-recent-searches">
			<span class="dj-recent-searches__label">Recent</span>
			<div class="dj-chips">
				<span v-for="s in me.searches.slice(0, 10)" :key="s.q" class="dj-tag" role="button" @click="search(s.q)">
					<i class="material-icons">history</i>{{ s.q }}
					<i class="material-icons dj-tag__x" title="Remove" @click.stop="me.removeSearch(s.q)">close</i>
				</span>
				<button class="dj-section__link" @click="me.removeSearch()">Clear</button>
			</div>
		</div>

		<nav class="dj-chips dj-jumps" aria-label="Browse sections">
			<button v-for="j in jumps" :key="j.id" class="dj-tag" @click="jump(j.id)">
				<i class="material-icons">{{ j.icon }}</i>{{ j.label }}
			</button>
		</nav>

		<!-- ===== Made for you ===== -->
		<section id="browse-for-you" class="dj-section">
			<div class="dj-section__head">
				<div>
					<h2 class="dj-section__title">Made for You</h2>
					<p class="dj-section__sub">
						<template v-if="recs?.personalized">New songs picked from what you play, love and save.</template>
						<template v-else>
							Starting from your library and what's popular. Play, love and save songs to make this smarter.
						</template>
					</p>
				</div>
				<button class="dj-section__link" :disabled="me.recsLoading" @click="me.loadRecs(true)">
					<i class="material-icons" style="font-size: 16px; vertical-align: -3px">refresh</i>
					{{ me.recsLoading ? "Finding music…" : "Refresh" }}
				</button>
			</div>

			<div class="dj-mixcard">
				<div class="dj-mixcard__art">
					<img v-for="t in (recs?.mix ?? []).slice(0, 4)" :key="t.id" :src="t.album.cover" alt="" />
				</div>
				<div class="dj-mixcard__body">
					<div class="dj-mixcard__kicker">Discovery Mix</div>
					<div class="dj-mixcard__title">
						{{ mixTracks.length ? `${mixTracks.length} songs you haven't heard yet` : me.recsLoading ? "Building your mix…" : "Your mix" }}
					</div>
					<div class="dj-mixcard__artists truncate">
						{{ recs?.seeds.map((s) => s.name).slice(0, 4).join(", ") }}
					</div>
					<div class="dj-mixcard__actions">
						<button class="dj-btn" :disabled="!mixTracks.length" @click="playMix(false)">
							<i class="material-icons" style="font-size: 18px">play_arrow</i>Play
						</button>
						<button class="dj-btn dj-btn--ghost" :disabled="!mixTracks.length" @click="playMix(true)">
							<i class="material-icons" style="font-size: 18px">shuffle</i>Shuffle
						</button>
						<button class="dj-btn dj-btn--ghost" :disabled="!mixTracks.length" title="Keep this mix as a playlist" @click="saveMix">
							<i class="material-icons" style="font-size: 18px">playlist_add</i>Save
						</button>
					</div>
				</div>
			</div>

			<p v-if="me.recsError" class="dj-meta" style="margin-top: 10px">Couldn't load recommendations: {{ me.recsError }}</p>

			<div v-if="me.recsLoading && !recs" class="dj-shelf" style="margin-top: 16px">
				<div v-for="n in 6" :key="n" class="dj-skeleton" style="aspect-ratio: 1"></div>
			</div>
			<div v-else-if="mixTracks.length" class="dj-shelf" style="margin-top: 16px">
				<TrackTile
					v-for="(t, i) in mixTracks.slice(0, 20)"
					:key="t.key"
					:track="t"
					:sub="recs?.mix[i]?.reason"
					recommended
					@play="player.playTracks(mixTracks, i, { shuffle: false })"
				/>
			</div>
		</section>

		<section v-for="s in (recs?.similar ?? []).filter((x) => x.artists.length).slice(0, 3)" :key="s.because.id" class="dj-section">
			<div class="dj-section__head">
				<h2 class="dj-section__title">Because you like {{ s.because.name }}</h2>
				<router-link class="dj-section__link" :to="{ name: 'Artist', params: { id: s.because.id } }">
					{{ s.because.name }} ›
				</router-link>
			</div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in s.artists"
					:key="a.id"
					round
					:to="{ name: 'Artist', params: { id: a.id } }"
					:image="a.picture"
					:title="a.name"
					:sub="a.fans ? `${Intl.NumberFormat(undefined, { notation: 'compact' }).format(a.fans)} fans` : ''"
				/>
			</div>
		</section>

		<section v-if="recs?.newReleases.length" class="dj-section">
			<div class="dj-section__head">
				<div>
					<h2 class="dj-section__title">New from Artists You Like</h2>
					<p class="dj-section__sub">Released in the last year</p>
				</div>
			</div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in recs.newReleases"
					:key="a.id"
					:to="{ name: 'Album', params: { id: a.id } }"
					:image="a.cover"
					:title="a.title"
					:sub="`${a.artist.name} · ${a.type === 'single' ? 'Single' : a.type === 'ep' ? 'EP' : 'Album'} · ${year(a.releaseDate)}`"
					downloadable
					@download="downloadAlbum(a)"
				/>
			</div>
		</section>

		<!-- ===== Genres ===== -->
		<section id="browse-genres" class="dj-section">
			<div class="dj-section__head"><h2 class="dj-section__title">Genres & Moods</h2></div>
			<div class="dj-genres">
				<router-link
					v-for="(g, i) in genres"
					:key="g.id"
					:to="{ name: 'Genre', params: { id: g.id } }"
					class="dj-genre"
					:style="{ '--hue': (i * 47) % 360 }"
				>
					<span class="dj-genre__name">{{ g.name }}</span>
					<img v-if="g.picture" :src="g.picture" alt="" loading="lazy" />
				</router-link>
				<template v-if="!genres.length">
					<div v-for="n in 8" :key="n" class="dj-skeleton dj-genre"></div>
				</template>
			</div>
		</section>

		<!-- ===== New releases ===== -->
		<section v-if="overview?.newReleases.length" id="browse-new" class="dj-section">
			<div class="dj-section__head"><h2 class="dj-section__title">New Releases</h2></div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in overview.newReleases"
					:key="a.id"
					:to="{ name: 'Album', params: { id: a.id } }"
					:image="a.cover"
					:title="a.title"
					:sub="a.artist.name"
					downloadable
					@download="downloadAlbum(a)"
				/>
			</div>
		</section>
		<div v-else id="browse-new"></div>

		<!-- ===== Top songs ===== -->
		<section v-if="topTracks.length" id="browse-top" class="dj-section">
			<div class="dj-section__head">
				<h2 class="dj-section__title">Top Songs Right Now</h2>
				<button class="dj-section__link" @click="player.playTracks(topTracks, 0, { shuffle: false })">Play All</button>
			</div>
			<SongList :tracks="showAllTop ? topTracks : topTracks.slice(0, 10)" numbered />
			<div v-if="topTracks.length > 10" class="dj-more">
				<button class="dj-btn dj-btn--ghost" @click="showAllTop = !showAllTop">
					{{ showAllTop ? "Show Less" : `Show All ${topTracks.length}` }}
				</button>
			</div>
		</section>
		<div v-else id="browse-top"></div>

		<section v-if="overview?.topArtists.length" class="dj-section">
			<div class="dj-section__head"><h2 class="dj-section__title">Popular Artists</h2></div>
			<div class="dj-shelf">
				<MediaTile
					v-for="a in overview.topArtists"
					:key="a.id"
					round
					:to="{ name: 'Artist', params: { id: a.id } }"
					:image="a.picture"
					:title="a.name"
				/>
			</div>
		</section>

		<!-- ===== Playlists ===== -->
		<section v-if="overview?.topPlaylists.length" id="browse-playlists" class="dj-section">
			<div class="dj-section__head"><h2 class="dj-section__title">Popular Playlists</h2></div>
			<div class="dj-shelf">
				<MediaTile
					v-for="p in overview.topPlaylists"
					:key="p.id"
					:to="{ name: 'Playlist', params: { id: p.id } }"
					:image="p.picture"
					:title="p.title"
					:sub="`${p.count} songs`"
				/>
			</div>
		</section>
		<div v-else id="browse-playlists"></div>

		<!-- ===== Country charts ===== -->
		<section id="browse-charts" class="dj-section">
			<div class="dj-section__head">
				<div>
					<h2 class="dj-section__title">Charts by Country</h2>
					<p class="dj-section__sub">What every country is listening to this week</p>
				</div>
				<button v-if="countries.length > 12" class="dj-section__link" @click="showAllCountries = !showAllCountries">
					{{ showAllCountries ? "Show Less" : `See All ${countries.length}` }}
				</button>
			</div>
			<div class="dj-plgrid dj-plgrid--small">
				<MediaTile
					v-for="c in visibleCountries"
					:key="c.id"
					:to="{ name: 'Playlist', params: { id: c.id } }"
					:image="c.picture_medium"
					:title="c.title"
				/>
			</div>
		</section>
	</div>
</template>

<style>
.dj-bigsearch {
	display: flex;
	align-items: center;
	gap: 10px;
	height: 46px;
	padding: 0 8px 0 14px;
	border-radius: 12px;
	background: var(--search-bg);
	border: 1px solid var(--hairline);
	color: var(--text-tertiary);
	max-width: 720px;
}
.dj-bigsearch:focus-within {
	border-color: var(--accent);
	box-shadow: 0 0 0 3px var(--focus-ring);
}
.dj-bigsearch input {
	flex: 1;
	min-width: 0;
	border: 0 !important;
	background: transparent !important;
	box-shadow: none !important;
	font-size: 16px !important; /* 16px stops iOS from zooming in */
	color: var(--text-primary) !important;
	outline: none;
	padding: 0 !important;
}
.dj-recent-searches {
	display: flex;
	align-items: center;
	gap: 10px;
	margin: 12px 0 0;
	flex-wrap: wrap;
}
.dj-recent-searches__label {
	font-size: 12px;
	font-weight: 600;
	color: var(--text-tertiary);
}
.dj-jumps {
	margin: 16px 0 22px;
}
.dj-browse .dj-section {
	scroll-margin-top: 12px;
}
.dj-mixcard {
	display: flex;
	gap: 20px;
	align-items: center;
	padding: 18px;
	border-radius: 16px;
	background: linear-gradient(120deg, rgba(250, 45, 72, 0.9), rgba(122, 44, 255, 0.85));
	color: #fff;
	box-shadow: 0 12px 30px rgba(122, 44, 255, 0.25);
}
.dj-mixcard__art {
	width: 132px;
	height: 132px;
	flex-shrink: 0;
	display: grid;
	grid-template-columns: 1fr 1fr;
	border-radius: 10px;
	overflow: hidden;
	background: rgba(255, 255, 255, 0.15);
	box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
}
.dj-mixcard__art img {
	width: 100%;
	height: 100%;
	object-fit: cover;
}
.dj-mixcard__body {
	min-width: 0;
	flex: 1;
}
.dj-mixcard__kicker {
	font-size: 11px;
	font-weight: 700;
	letter-spacing: 0.08em;
	text-transform: uppercase;
	opacity: 0.85;
}
.dj-mixcard__title {
	font-size: 22px;
	font-weight: 800;
	letter-spacing: -0.02em;
	margin: 2px 0;
}
.dj-mixcard__artists {
	font-size: 13px;
	opacity: 0.85;
}
.dj-mixcard__actions {
	display: flex;
	gap: 8px;
	margin-top: 14px;
	flex-wrap: wrap;
}
.dj-mixcard .dj-btn {
	background: #fff;
	color: #c2123a;
}
.dj-mixcard .dj-btn--ghost {
	background: rgba(255, 255, 255, 0.18);
	color: #fff;
}
.dj-mixcard .dj-btn--ghost:hover:not(:disabled) {
	background: rgba(255, 255, 255, 0.28);
}
.dj-genres {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
	gap: 14px;
}
.dj-genre {
	position: relative;
	height: 96px;
	border-radius: 12px;
	overflow: hidden;
	padding: 12px 14px;
	text-decoration: none;
	color: #fff !important;
	background: linear-gradient(135deg, hsl(var(--hue, 340) 70% 45%), hsl(calc(var(--hue, 340) + 40) 70% 32%));
}
.dj-genre__name {
	position: relative;
	z-index: 1;
	font-size: 16px;
	font-weight: 700;
	text-shadow: 0 1px 8px rgba(0, 0, 0, 0.3);
}
.dj-genre img {
	position: absolute;
	right: -14px;
	bottom: -10px;
	width: 84px;
	height: 84px;
	border-radius: 8px;
	transform: rotate(22deg);
	box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
	object-fit: cover;
}
.dj-genre:hover img {
	transform: rotate(18deg) scale(1.04);
}
.dj-plgrid--small {
	grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
	gap: 18px 14px;
}
@media (max-width: 767px) {
	.dj-mixcard {
		flex-direction: column;
		align-items: stretch;
		text-align: left;
		padding: 16px;
	}
	.dj-mixcard__art {
		width: 100%;
		height: auto;
		aspect-ratio: 2 / 1;
		grid-template-columns: repeat(4, 1fr);
	}
	.dj-mixcard__title {
		font-size: 19px;
	}
	.dj-genres {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
	}
	.dj-genre {
		height: 82px;
	}
	.dj-jumps {
		flex-wrap: nowrap;
		overflow-x: auto;
		margin: 14px -16px 18px;
		padding: 0 16px;
		scrollbar-width: none;
	}
	.dj-jumps::-webkit-scrollbar {
		display: none;
	}
	.dj-plgrid--small {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px 10px;
	}
}
</style>
