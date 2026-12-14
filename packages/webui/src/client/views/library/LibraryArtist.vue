<script setup lang="ts">
import AlbumCard from "@/components/library/AlbumCard.vue";
import TrackTable from "@/components/library/TrackTable.vue";
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const player = usePlayerStore();
const library = useLibraryStore();
const artist = ref<any | null>(null);
const notFound = ref(false);

async function load() {
	try {
		artist.value = await getJson(`library/artist/${route.params.id}`);
		notFound.value = false;
	} catch {
		notFound.value = true;
	}
}
onMounted(load);
watch(() => library.version, load);

async function allTracks() {
	const albums = await Promise.all(artist.value.albums.map((a: any) => getJson(`library/album/${a.id}`)));
	return [...albums.flatMap((a: any) => a.tracks), ...artist.value.appearsOn];
}
async function play(shuffle: boolean) {
	const tracks = await allTracks();
	player.playTracks(tracks.map(fromLibraryTrack), 0, { shuffle });
}
async function playAlbum(id: string) {
	const album = await getJson(`library/album/${id}`);
	player.playTracks(album.tracks.map(fromLibraryTrack), 0, { shuffle: false });
}
</script>

<template>
	<div v-if="notFound" class="dj-empty"><h2>Artist not found</h2></div>
	<div v-else-if="artist">
		<header class="dj-artist__head">
			<DjArtwork :src="libraryCoverUrl(artist.coverTrackId, 640)" round :lazy="false" class="dj-artist__art" />
			<div>
				<h1 class="dj-page-title" style="margin: 0 0 6px !important">{{ artist.name }}</h1>
				<p class="dj-meta" style="margin: 0 0 14px">
					{{ artist.albumCount }} album{{ artist.albumCount === 1 ? "" : "s" }} · {{ artist.trackCount }} songs in your library
				</p>
				<div class="dj-album__actions">
					<button class="dj-btn" @click="play(false)"><DjIcon name="play" :size="14" /> Play</button>
					<button class="dj-btn dj-btn--tinted" @click="play(true)"><DjIcon name="shuffle" :size="14" /> Shuffle</button>
					<router-link class="dj-btn dj-btn--ghost" :to="{ name: 'Search', query: { term: artist.name } }">
						Find on Deezer
					</router-link>
				</div>
			</div>
		</header>

		<h2 class="dj-section-title">Albums</h2>
		<div class="dj-grid">
			<AlbumCard
				v-for="a in artist.albums"
				:key="a.id"
				:title="a.title"
				:subtitle="a.year ? String(a.year) : `${a.trackCount} songs`"
				:cover="libraryCoverUrl(a.id)"
				:to="{ name: 'Library Album', params: { id: a.id } }"
				@play="playAlbum(a.id)"
			/>
		</div>

		<template v-if="artist.appearsOn.length">
			<h2 class="dj-section-title">Appears On</h2>
			<TrackTable :tracks="artist.appearsOn" mode="songs" />
		</template>
	</div>
</template>

<style>
.dj-artist__head {
	display: flex;
	align-items: center;
	gap: 28px;
	margin: 4px 0 30px;
}
.dj-artist__art {
	width: 170px;
}
.dj-section-title {
	font-size: 20px;
	font-weight: 700;
	margin: 30px 0 14px;
}
</style>
