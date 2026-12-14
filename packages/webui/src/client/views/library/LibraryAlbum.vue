<script setup lang="ts">
import TrackTable from "@/components/library/TrackTable.vue";
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { formatLongDuration } from "@/utils/format";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const player = usePlayerStore();
const library = useLibraryStore();
const album = ref<any | null>(null);
const notFound = ref(false);

async function load() {
	try {
		album.value = await getJson(`library/album/${route.params.id}`);
		notFound.value = false;
	} catch {
		notFound.value = true;
	}
}
onMounted(load);
watch(() => library.version, load);

const formats = computed(() => {
	if (!album.value) return "";
	const t = album.value.tracks[0];
	if (!t) return "";
	if (album.value.lossless)
		return `Lossless${t.bitsPerSample ? ` · ${t.bitsPerSample}-bit` : ""}${t.sampleRate ? `/${(t.sampleRate / 1000).toFixed(1).replace(".0", "")} kHz` : ""}`;
	return `${t.format?.toUpperCase() ?? ""}${t.bitrate ? ` · ${t.bitrate} kbps` : ""}`;
});

async function deleteAlbum() {
	if (!album.value) return;
	const artistId = album.value.artistId;
	const deleted = await library.deleteTracks(album.value.tracks);
	if (deleted.length === album.value.tracks.length)
		router.replace({ name: "Library Artist", params: { id: artistId } });
}

function play(shuffle: boolean) {
	if (!album.value) return;
	player.playTracks(album.value.tracks.map(fromLibraryTrack), 0, { shuffle });
}
</script>

<template>
	<div v-if="notFound" class="dj-empty"><h2>Album not found</h2></div>
	<div v-else-if="album" class="dj-album">
		<header class="dj-album__head">
			<DjArtwork :src="libraryCoverUrl(album.id, 640)" radius="10px" :lazy="false" class="dj-album__art" />
			<div class="dj-album__info">
				<h1>{{ album.title }}</h1>
				<router-link class="dj-album__artist" :to="{ name: 'Library Artist', params: { id: album.artistId } }">
					{{ album.artist }}
				</router-link>
				<p class="dj-album__meta">
					{{ [album.genre, album.year].filter(Boolean).join(" · ") }}
					<span v-if="formats" class="dj-album__format">{{ formats }}</span>
				</p>
				<div class="dj-album__actions">
					<button class="dj-btn" @click="play(false)"><DjIcon name="play" :size="14" /> Play</button>
					<button class="dj-btn dj-btn--tinted" @click="play(true)"><DjIcon name="shuffle" :size="14" /> Shuffle</button>
					<router-link
						class="dj-btn dj-btn--ghost"
						:to="{ name: 'Search', query: { term: `${album.artist} ${album.title}` } }"
						title="Find this album on Deezer to download missing tracks"
					>
						Find on Deezer
					</router-link>
					<button
						v-if="auth.canDelete"
						class="dj-btn dj-btn--danger"
						title="Delete every song of this album from the drive"
						@click="deleteAlbum"
					>
						Delete Album
					</button>
				</div>
			</div>
		</header>
		<TrackTable :tracks="album.tracks" mode="album" />
		<p class="dj-album__foot">
			{{ album.trackCount }} song{{ album.trackCount === 1 ? "" : "s" }}, {{ formatLongDuration(album.duration) }}
		</p>
	</div>
</template>
