<script setup lang="ts">
/**
 * Search: results appear as you type. Songs play with one tap, albums,
 * artists and playlists open their pages, and matches from your own library
 * are listed too. Pasting a Deezer/Spotify link downloads it.
 */
import MediaTile from "@/components/music/MediaTile.vue";
import SongList from "@/components/music/SongList.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useMeStore, type DzAlbum, type DzArtist, type DzTrack } from "@/stores/me";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { useDzPlayable } from "@/use/dz-tracks";
import { sendAddToQueue } from "@/utils/downloads";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { toast } from "@/utils/toasts";
import { isValidURL } from "@/utils/utils";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

interface Results {
	q: string;
	tracks: DzTrack[];
	albums: DzAlbum[];
	artists: DzArtist[];
	playlists: { id: string; title: string; picture?: string; count: number; by?: string }[];
	library: { tracks: any[]; albums: { id: string; title: string; artist: string; year: number | null }[] };
}
type Tab = "top" | "songs" | "albums" | "artists" | "playlists" | "library";

const route = useRoute();
const router = useRouter();
const me = useMeStore();
const player = usePlayerStore();

const input = ref<HTMLInputElement | null>(null);
const term = ref(String(route.query.term ?? ""));
const results = ref<Results | null>(null);
const loading = ref(false);
const error = ref("");
const tab = ref<Tab>("top");
let seq = 0;
let typingTimer: ReturnType<typeof setTimeout> | undefined;

const songs = useDzPlayable(computed(() => results.value?.tracks ?? []));
const libSongs = computed(() => (results.value?.library.tracks ?? []).map(fromLibraryTrack));
const compact = (n?: number) => (n ? `${Intl.NumberFormat(undefined, { notation: "compact" }).format(n)} fans` : "");

const tabs = computed(() => {
	const r = results.value;
	const list: { id: Tab; label: string; n: number }[] = [
		{ id: "top", label: "Top Results", n: 1 },
		{ id: "songs", label: "Songs", n: r?.tracks.length ?? 0 },
		{ id: "artists", label: "Artists", n: r?.artists.length ?? 0 },
		{ id: "albums", label: "Albums", n: r?.albums.length ?? 0 },
		{ id: "playlists", label: "Playlists", n: r?.playlists.length ?? 0 },
		{ id: "library", label: "In Your Library", n: (r?.library.tracks.length ?? 0) + (r?.library.albums.length ?? 0) },
	];
	return list.filter((t) => t.id === "top" || t.n);
});

/** An artist whose name matches the search is the best "top result" */
const topArtist = computed(() => {
	const r = results.value;
	if (!r?.artists.length) return null;
	const q = r.q.trim().toLowerCase();
	const a = r.artists[0];
	return a.name.toLowerCase() === q || a.name.toLowerCase().startsWith(q) ? a : null;
});
const isEmpty = computed(
	() =>
		!!results.value &&
		!results.value.tracks.length &&
		!results.value.albums.length &&
		!results.value.artists.length &&
		!results.value.playlists.length &&
		!results.value.library.tracks.length &&
		!results.value.library.albums.length
);

async function run(q: string) {
	q = q.trim();
	const my = ++seq;
	if (!q) {
		results.value = null;
		loading.value = false;
		return;
	}
	loading.value = true;
	error.value = "";
	try {
		const r = await getJson<Results>("discover/search", { q });
		if (my !== seq) return; // a newer search is on its way
		results.value = r;
		if (!tabs.value.some((t) => t.id === tab.value)) tab.value = "top";
	} catch (e: any) {
		if (my === seq) error.value = e.message;
	} finally {
		if (my === seq) loading.value = false;
	}
}

function onInput() {
	clearTimeout(typingTimer);
	const q = term.value.trim();
	if (isValidURL(q)) return; // links are handled on Enter
	typingTimer = setTimeout(() => {
		router.replace({ name: "Search", query: q ? { term: q } : {} });
	}, 350);
}

function submit() {
	clearTimeout(typingTimer);
	const q = term.value.trim();
	if (!q) return;
	if (isValidURL(q)) {
		sendAddToQueue(q.replace(/\n/g, ";"));
		toast("Added to downloads", "download");
		term.value = "";
		return;
	}
	me.addSearch(q);
	input.value?.blur(); // closes the phone keyboard so the results are visible
	if (String(route.query.term ?? "") !== q) router.replace({ name: "Search", query: { term: q } });
}

function clear() {
	term.value = "";
	results.value = null;
	router.replace({ name: "Search", query: {} });
	nextTick(() => input.value?.focus());
}

function pick(q: string) {
	term.value = q;
	me.addSearch(q);
	router.replace({ name: "Search", query: { term: q } });
}

/** Opening or playing a result remembers the search */
function remember() {
	if (results.value?.q) me.addSearch(results.value.q);
}

function downloadAlbum(a: DzAlbum) {
	sendAddToQueue(a.link ?? `https://www.deezer.com/album/${a.id}`);
	toast(`Downloading “${a.title}”`, "download");
}

watch(
	() => route.query.term,
	(t) => {
		const q = String(t ?? "");
		if (q !== term.value.trim()) term.value = q;
		run(q);
	},
	{ immediate: true }
);

onMounted(() => {
	if (!me.loaded) me.load();
	// came from the sidebar search: remember it; came from the search icon: ready to type
	if (term.value) me.addSearch(term.value);
	else nextTick(() => input.value?.focus());
});
</script>

<template>
	<div class="dj-search">
		<form class="dj-bigsearch dj-search__box" role="search" @submit.prevent="submit">
			<DjIcon name="search" :size="20" />
			<input
				ref="input"
				v-model="term"
				type="search"
				enterkeyhint="search"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				placeholder="Artists, songs, albums… or paste a link"
				aria-label="Search"
				@input="onInput"
			/>
			<span v-if="loading" class="dj-search__spin"></span>
			<button v-else-if="term" type="button" class="dj-iconbtn dj-iconbtn--sm" title="Clear" @click="clear">
				<DjIcon name="close" :size="16" />
			</button>
		</form>

		<!-- nothing typed yet -->
		<template v-if="!term.trim()">
			<section v-if="me.searches.length" class="dj-section" style="margin-top: 18px">
				<div class="dj-section__head">
					<h2 class="dj-section__title" style="font-size: 17px">Recent Searches</h2>
					<button class="dj-section__link" @click="me.removeSearch()">Clear</button>
				</div>
				<div v-for="s in me.searches" :key="s.q" class="dj-search__recentrow" role="button" @click="pick(s.q)">
					<i class="material-icons">history</i>
					<span class="truncate">{{ s.q }}</span>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Remove" @click.stop="me.removeSearch(s.q)">
						<DjIcon name="close" :size="14" />
					</button>
				</div>
			</section>
			<div class="dj-empty" style="margin-top: 18px">
				<i class="material-icons">travel_explore</i>
				Search Deezer and your library.
				<div style="margin-top: 10px">
					<router-link :to="{ name: 'Charts' }" class="dj-section__link">Or browse genres, charts and picks for you ›</router-link>
				</div>
			</div>
		</template>

		<template v-else>
			<nav v-if="results && !isEmpty" class="dj-chips dj-jumps dj-search__tabs" aria-label="Result types">
				<button v-for="t in tabs" :key="t.id" class="dj-tag" :class="{ 'is-on': tab === t.id }" @click="tab = t.id">
					{{ t.label }}
				</button>
			</nav>

			<p v-if="error" class="dj-empty" style="margin-top: 16px">Search failed: {{ error }}</p>
			<div v-else-if="!results && loading" class="dj-skeleton" style="height: 240px; margin-top: 16px"></div>
			<div v-else-if="isEmpty" class="dj-empty" style="margin-top: 16px">
				<i class="material-icons">search_off</i>No results for “{{ results?.q }}”.
			</div>

			<template v-else-if="results">
				<!-- ===== top results ===== -->
				<template v-if="tab === 'top'">
					<router-link
						v-if="topArtist"
						:to="{ name: 'Artist', params: { id: topArtist.id } }"
						class="dj-search__top"
						@click="remember"
					>
						<img :src="topArtist.picture" alt="" />
						<span>
							<small>Artist</small>
							<b class="truncate">{{ topArtist.name }}</b>
							<small v-if="topArtist.fans">{{ compact(topArtist.fans) }}</small>
						</span>
						<i class="material-icons">chevron_right</i>
					</router-link>

					<section v-if="songs.length" class="dj-section">
						<div class="dj-section__head">
							<h2 class="dj-section__title">Songs</h2>
							<button v-if="songs.length > 6" class="dj-section__link" @click="tab = 'songs'">See All</button>
						</div>
						<SongList :tracks="songs.slice(0, 6)" @click.capture="remember" />
					</section>

					<section v-if="libSongs.length" class="dj-section">
						<div class="dj-section__head">
							<h2 class="dj-section__title">In Your Library</h2>
							<button v-if="libSongs.length > 4" class="dj-section__link" @click="tab = 'library'">See All</button>
						</div>
						<SongList :tracks="libSongs.slice(0, 4)" />
					</section>

					<section v-if="results.artists.length" class="dj-section">
						<div class="dj-section__head">
							<h2 class="dj-section__title">Artists</h2>
							<button class="dj-section__link" @click="tab = 'artists'">See All</button>
						</div>
						<div class="dj-shelf">
							<MediaTile
								v-for="a in results.artists.slice(0, 10)"
								:key="a.id"
								round
								:to="{ name: 'Artist', params: { id: a.id } }"
								:image="a.picture"
								:title="a.name"
								@click="remember"
							/>
						</div>
					</section>

					<section v-if="results.albums.length" class="dj-section">
						<div class="dj-section__head">
							<h2 class="dj-section__title">Albums</h2>
							<button class="dj-section__link" @click="tab = 'albums'">See All</button>
						</div>
						<div class="dj-shelf">
							<MediaTile
								v-for="a in results.albums.slice(0, 12)"
								:key="a.id"
								:to="{ name: 'Album', params: { id: a.id } }"
								:image="a.cover"
								:title="a.title"
								:sub="a.artist.name"
								downloadable
								@download="downloadAlbum(a)"
								@click="remember"
							/>
						</div>
					</section>

					<section v-if="results.playlists.length" class="dj-section">
						<div class="dj-section__head">
							<h2 class="dj-section__title">Playlists</h2>
							<button class="dj-section__link" @click="tab = 'playlists'">See All</button>
						</div>
						<div class="dj-shelf">
							<MediaTile
								v-for="p in results.playlists.slice(0, 12)"
								:key="p.id"
								:to="{ name: 'Playlist', params: { id: p.id } }"
								:image="p.picture"
								:title="p.title"
								:sub="`${p.count} songs`"
								@click="remember"
							/>
						</div>
					</section>
				</template>

				<!-- ===== one type ===== -->
				<section v-else-if="tab === 'songs'" class="dj-section">
					<div class="dj-section__head">
						<h2 class="dj-section__title">Songs</h2>
						<button class="dj-section__link" @click="player.playTracks(songs, 0, { shuffle: false })">Play All</button>
					</div>
					<SongList :tracks="songs" @click.capture="remember" />
				</section>

				<div v-else-if="tab === 'artists'" class="dj-plgrid dj-plgrid--small">
					<MediaTile
						v-for="a in results.artists"
						:key="a.id"
						round
						:to="{ name: 'Artist', params: { id: a.id } }"
						:image="a.picture"
						:title="a.name"
						:sub="compact(a.fans)"
						@click="remember"
					/>
				</div>

				<div v-else-if="tab === 'albums'" class="dj-plgrid">
					<MediaTile
						v-for="a in results.albums"
						:key="a.id"
						:to="{ name: 'Album', params: { id: a.id } }"
						:image="a.cover"
						:title="a.title"
						:sub="a.artist.name"
						downloadable
						@download="downloadAlbum(a)"
						@click="remember"
					/>
				</div>

				<div v-else-if="tab === 'playlists'" class="dj-plgrid">
					<MediaTile
						v-for="p in results.playlists"
						:key="p.id"
						:to="{ name: 'Playlist', params: { id: p.id } }"
						:image="p.picture"
						:title="p.title"
						:sub="`${p.count} songs${p.by ? ' · ' + p.by : ''}`"
						@click="remember"
					/>
				</div>

				<template v-else-if="tab === 'library'">
					<section v-if="libSongs.length" class="dj-section">
						<div class="dj-section__head"><h2 class="dj-section__title">Songs</h2></div>
						<SongList :tracks="libSongs" />
					</section>
					<section v-if="results.library.albums.length" class="dj-section">
						<div class="dj-section__head"><h2 class="dj-section__title">Albums</h2></div>
						<div class="dj-plgrid">
							<MediaTile
								v-for="a in results.library.albums"
								:key="a.id"
								:to="{ name: 'Library Album', params: { id: a.id } }"
								:image="libraryCoverUrl(a.id)"
								:title="a.title"
								:sub="a.artist"
							/>
						</div>
					</section>
				</template>
			</template>
		</template>
	</div>
</template>

<style>
.dj-search__box {
	position: sticky;
	top: 0;
	z-index: 5;
	margin-top: 4px;
}
.dj-search__spin {
	display: inline-block;
	flex-shrink: 0;
	width: 18px;
	height: 18px;
	margin-right: 8px;
	border-radius: 50%;
	border: 2px solid var(--hairline);
	border-top-color: var(--accent);
	animation: dj-search-spin 0.8s linear infinite;
}
@keyframes dj-search-spin {
	to {
		transform: rotate(360deg);
	}
}
.dj-search__tabs {
	margin: 14px 0 18px !important;
}
.dj-search__recentrow {
	display: flex;
	align-items: center;
	gap: 12px;
	height: 46px;
	padding: 0 4px;
	border-bottom: 1px solid var(--hairline);
	cursor: pointer;
	font-size: 15px;
}
.dj-search__recentrow > i {
	color: var(--text-tertiary);
	font-size: 20px;
}
.dj-search__recentrow span {
	flex: 1;
	min-width: 0;
}
.dj-search__top {
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 12px;
	margin-bottom: 22px;
	border-radius: 14px;
	background: var(--segmented-bg);
	color: var(--text-primary) !important;
	text-decoration: none;
	max-width: 560px;
}
.dj-search__top:hover {
	background: var(--nav-active-bg);
}
.dj-search__top img {
	width: 76px;
	height: 76px;
	border-radius: 50%;
	object-fit: cover;
	flex-shrink: 0;
}
.dj-search__top span {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-width: 0;
}
.dj-search__top b {
	font-size: 20px;
	font-weight: 700;
}
.dj-search__top small {
	font-size: 12px;
	color: var(--text-secondary);
}
.dj-search__top > i {
	color: var(--text-tertiary);
}
</style>
