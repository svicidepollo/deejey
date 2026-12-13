<script setup lang="ts">
/**
 * Artist page: play their top songs, browse every release (tap one to open
 * it), similar artists and playlists. Download buttons stay available.
 */
import MediaTile from "@/components/music/MediaTile.vue";
import SongList from "@/components/music/SongList.vue";
import type { DzAlbum, DzArtist, DzTrack } from "@/stores/me";
import { useLibraryStore } from "@/stores/library";
import { usePlayerStore } from "@/stores/player";
import { useDzPlayable } from "@/use/dz-tracks";
import { sendAddToQueue } from "@/utils/downloads";
import { getJson } from "@/utils/media-urls";
import { toast } from "@/utils/toasts";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";

interface ArtistPage {
	id: string;
	name: string;
	picture?: string;
	fans?: number;
	albumCount?: number;
	link?: string;
	top: DzTrack[];
	releases: DzAlbum[];
	related: DzArtist[];
	playlists: { id: string; title: string; picture?: string; count: number }[];
}

const route = useRoute();
const player = usePlayerStore();
const library = useLibraryStore();

const page = ref<ArtistPage | null>(null);
const error = ref("");
const showAllTop = ref(false);
const filter = ref<"all" | "album" | "single" | "compile">("all");

const top = useDzPlayable(computed(() => page.value?.top ?? []));
const filters = computed(() => {
	const r = page.value?.releases ?? [];
	const count = (t: string) => r.filter((a) => (t === "single" ? a.type === "single" || a.type === "ep" : a.type === t)).length;
	return [
		{ id: "all" as const, label: "All", n: r.length },
		{ id: "album" as const, label: "Albums", n: count("album") },
		{ id: "single" as const, label: "Singles & EPs", n: count("single") },
		{ id: "compile" as const, label: "Compilations", n: count("compile") },
	].filter((f) => f.id === "all" || f.n);
});
const releases = computed(() => {
	const r = page.value?.releases ?? [];
	if (filter.value === "all") return r;
	if (filter.value === "single") return r.filter((a) => a.type === "single" || a.type === "ep");
	return r.filter((a) => a.type === filter.value);
});

async function load() {
	const id = String(route.params.id ?? "");
	if (!id) return;
	page.value = null;
	error.value = "";
	filter.value = "all";
	showAllTop.value = false;
	try {
		const p = await getJson<ArtistPage>(`discover/artist/${id}`);
		page.value = p;
		document.title = `${p.name} · Deejey`;
		library.matchAlbums(p.releases.map((r) => ({ key: r.id, title: r.title, artist: p.name })));
	} catch (e: any) {
		error.value = e.message;
	}
}
watch(() => route.params.id, load, { immediate: true });

const typeLabel = (t?: string) => (t === "single" ? "Single" : t === "ep" ? "EP" : t === "compile" ? "Compilation" : "Album");
const fans = (n?: number) => (n ? `${Intl.NumberFormat(undefined, { notation: "compact" }).format(n)} fans` : "");

function play(shuffle: boolean) {
	if (top.value.length) player.playTracks(top.value, 0, { shuffle });
}
function download(link: string, what: string) {
	sendAddToQueue(link);
	toast(`Downloading ${what}`, "download");
}
function downloadDiscography() {
	if (!page.value) return;
	download(`https://www.deezer.com/artist/${page.value.id}`, `${page.value.name}'s discography`);
}
</script>

<template>
	<div class="dj-artist">
		<div v-if="error" class="dj-empty" style="margin-top: 30px">Couldn't load this artist: {{ error }}</div>
		<div v-else-if="!page" class="dj-skeleton" style="height: 260px; margin-top: 8px"></div>
		<template v-else>
			<header class="dj-genrehero dj-artisthero" :style="{ backgroundImage: page.picture ? `url('${page.picture}')` : undefined }">
				<div class="dj-genrehero__shade"></div>
				<div class="dj-genrehero__body">
					<div class="dj-mixcard__kicker">Artist<template v-if="page.fans"> · {{ fans(page.fans) }}</template></div>
					<h1>{{ page.name }}</h1>
					<div class="dj-mixcard__actions">
						<button class="dj-btn" :disabled="!top.length" @click="play(false)">
							<i class="material-icons" style="font-size: 18px">play_arrow</i>Play
						</button>
						<button class="dj-btn dj-btn--ghost" :disabled="!top.length" @click="play(true)">
							<i class="material-icons" style="font-size: 18px">shuffle</i>Shuffle
						</button>
						<button class="dj-btn dj-btn--ghost" title="Download every release" @click="downloadDiscography">
							<i class="material-icons" style="font-size: 18px">download</i>Discography
						</button>
					</div>
				</div>
			</header>

			<section v-if="top.length" class="dj-section">
				<div class="dj-section__head">
					<h2 class="dj-section__title">Top Songs</h2>
					<button v-if="top.length > 10" class="dj-section__link" @click="showAllTop = !showAllTop">
						{{ showAllTop ? "Show Less" : `See All ${top.length}` }}
					</button>
				</div>
				<SongList :tracks="showAllTop ? top : top.slice(0, 10)" numbered />
			</section>

			<section v-if="page.releases.length" class="dj-section">
				<div class="dj-section__head">
					<h2 class="dj-section__title">Discography</h2>
				</div>
				<div class="dj-chips dj-jumps" style="margin: 0 0 14px">
					<button
						v-for="f in filters"
						:key="f.id"
						class="dj-tag"
						:class="{ 'is-on': filter === f.id }"
						@click="filter = f.id"
					>
						{{ f.label }} <span style="opacity: 0.6">{{ f.n }}</span>
					</button>
				</div>
				<div class="dj-plgrid dj-plgrid--small">
					<div v-for="a in releases" :key="a.id" class="dj-release">
						<MediaTile
							:to="{ name: 'Album', params: { id: a.id } }"
							:image="a.cover"
							:title="a.title"
							:sub="`${typeLabel(a.type)} · ${(a.releaseDate ?? '').slice(0, 4)}`"
							downloadable
							@download="download(a.link ?? `https://www.deezer.com/album/${a.id}`, `“${a.title}”`)"
						/>
						<span v-if="library.ownedAlbums[a.id]" class="dj-owned dj-release__owned">✓ In Library</span>
					</div>
				</div>
			</section>

			<section v-if="page.related.length" class="dj-section">
				<div class="dj-section__head"><h2 class="dj-section__title">Similar Artists</h2></div>
				<div class="dj-shelf">
					<MediaTile
						v-for="a in page.related"
						:key="a.id"
						round
						:to="{ name: 'Artist', params: { id: a.id } }"
						:image="a.picture"
						:title="a.name"
						:sub="fans(a.fans)"
					/>
				</div>
			</section>

			<section v-if="page.playlists.length" class="dj-section">
				<div class="dj-section__head"><h2 class="dj-section__title">Featured In</h2></div>
				<div class="dj-shelf">
					<MediaTile
						v-for="p in page.playlists"
						:key="p.id"
						:to="{ name: 'Playlist', params: { id: p.id } }"
						:image="p.picture"
						:title="p.title"
						:sub="`${p.count} songs`"
					/>
				</div>
			</section>
		</template>
	</div>
</template>

<style>
.dj-artisthero {
	min-height: 300px;
	background-position: center 25%;
}
.dj-release {
	position: relative;
	min-width: 0;
}
.dj-release__owned {
	font-size: 10.5px;
	margin-top: 2px;
}
@media (max-width: 767px) {
	.dj-artisthero {
		min-height: 260px;
		margin: -4px -16px 22px !important;
		border-radius: 0 !important;
	}
	.dj-genrehero__body {
		padding: 18px 16px !important;
	}
	.dj-genrehero .dj-mixcard__actions .dj-btn {
		flex: 1;
		justify-content: center;
		padding-left: 8px;
		padding-right: 8px;
	}
}
</style>
