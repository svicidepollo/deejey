<script setup lang="ts">
import MediaTile from "@/components/music/MediaTile.vue";
import SongList from "@/components/music/SongList.vue";
import type { DzAlbum, DzArtist, DzTrack } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { useDzPlayable } from "@/use/dz-tracks";
import { sendAddToQueue } from "@/utils/downloads";
import { getJson } from "@/utils/media-urls";
import { toast } from "@/utils/toasts";
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";

interface GenrePage {
	id: string;
	name: string;
	picture?: string;
	tracks: DzTrack[];
	albums: DzAlbum[];
	artists: DzArtist[];
	playlists: { id: string; title: string; picture?: string; count: number }[];
}

const route = useRoute();
const player = usePlayerStore();
const page = ref<GenrePage | null>(null);
const error = ref("");
const showAll = ref(false);
const tracks = useDzPlayable(computed(() => page.value?.tracks ?? []));

onMounted(async () => {
	try {
		page.value = await getJson<GenrePage>(`discover/genre/${route.params.id}`);
		document.title = `${page.value.name} · Deejey`;
	} catch (e: any) {
		error.value = e.message;
	}
});

function downloadAlbum(a: DzAlbum) {
	sendAddToQueue(a.link ?? `https://www.deezer.com/album/${a.id}`);
	toast(`Downloading “${a.title}”`, "download");
}
</script>

<template>
	<div>
		<div v-if="error" class="dj-empty" style="margin-top: 30px">Couldn't load this genre: {{ error }}</div>
		<div v-else-if="!page" class="dj-skeleton" style="height: 220px; margin-top: 10px"></div>
		<template v-else>
			<header class="dj-genrehero" :style="{ backgroundImage: page.picture ? `url('${page.picture}')` : undefined }">
				<div class="dj-genrehero__shade"></div>
				<div class="dj-genrehero__body">
					<div class="dj-mixcard__kicker">Genre</div>
					<h1>{{ page.name }}</h1>
					<div class="dj-mixcard__actions">
						<button class="dj-btn" :disabled="!tracks.length" @click="player.playTracks(tracks, 0, { shuffle: false })">
							<i class="material-icons" style="font-size: 18px">play_arrow</i>Play Top Songs
						</button>
						<button class="dj-btn dj-btn--ghost" :disabled="!tracks.length" @click="player.playTracks(tracks, 0, { shuffle: true })">
							<i class="material-icons" style="font-size: 18px">shuffle</i>Shuffle
						</button>
					</div>
				</div>
			</header>

			<section v-if="tracks.length" class="dj-section">
				<div class="dj-section__head"><h2 class="dj-section__title">Top Songs</h2></div>
				<SongList :tracks="showAll ? tracks : tracks.slice(0, 15)" numbered />
				<div v-if="tracks.length > 15" class="dj-more">
					<button class="dj-btn dj-btn--ghost" @click="showAll = !showAll">
						{{ showAll ? "Show Less" : `Show All ${tracks.length}` }}
					</button>
				</div>
			</section>

			<section v-if="page.albums.length" class="dj-section">
				<div class="dj-section__head"><h2 class="dj-section__title">Top Albums</h2></div>
				<div class="dj-shelf">
					<MediaTile
						v-for="a in page.albums"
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

			<section v-if="page.artists.length" class="dj-section">
				<div class="dj-section__head"><h2 class="dj-section__title">Artists</h2></div>
				<div class="dj-shelf">
					<MediaTile
						v-for="a in page.artists"
						:key="a.id"
						round
						:to="{ name: 'Artist', params: { id: a.id } }"
						:image="a.picture"
						:title="a.name"
					/>
				</div>
			</section>

			<section v-if="page.playlists.length" class="dj-section">
				<div class="dj-section__head"><h2 class="dj-section__title">Playlists</h2></div>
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
.dj-genrehero {
	position: relative;
	border-radius: 16px;
	overflow: hidden;
	min-height: 220px;
	display: flex;
	align-items: flex-end;
	background-size: cover;
	background-position: center 35%;
	background-color: var(--art-placeholder);
	margin: 6px 0 26px;
	color: #fff;
}
.dj-genrehero__shade {
	position: absolute;
	inset: 0;
	background: linear-gradient(to top, rgba(0, 0, 0, 0.75), rgba(0, 0, 0, 0.1));
}
.dj-genrehero__body {
	position: relative;
	padding: 22px;
}
.dj-genrehero h1 {
	margin: 2px 0 4px;
	font-size: clamp(30px, 5vw, 48px);
	font-weight: 800;
	letter-spacing: -0.025em;
}
.dj-genrehero .dj-btn--ghost {
	background: rgba(255, 255, 255, 0.2);
	color: #fff;
}
</style>
