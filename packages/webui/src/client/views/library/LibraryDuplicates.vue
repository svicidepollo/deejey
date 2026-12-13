<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { formatTime } from "@/utils/format";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { onMounted, ref, watch } from "vue";

const library = useLibraryStore();
const player = usePlayerStore();
const groups = ref<any[][]>([]);
const loading = ref(true);

async function load() {
	loading.value = true;
	try {
		groups.value = await getJson("library/duplicates");
	} finally {
		loading.value = false;
	}
}
onMounted(load);
watch(() => library.version, load);

function quality(t: any) {
	if (t.lossless) return `${t.format.toUpperCase()} · Lossless${t.bitsPerSample ? ` ${t.bitsPerSample}-bit` : ""}`;
	return `${t.format.toUpperCase()}${t.bitrate ? ` · ${t.bitrate} kbps` : ""}`;
}
</script>

<template>
	<div>
		<h1 class="dj-page-title">Duplicates</h1>
		<p class="dj-meta" style="margin-top: -10px">
			Songs that appear more than once in your library (same artist, title and length). Deejey never deletes files — compare them here and clean up in your file manager.
		</p>
		<div v-if="!loading && !groups.length" class="dj-empty" style="margin-top: 8vh">
			<div class="dj-empty__icon"><i class="material-icons">verified</i></div>
			<h2>No duplicates found</h2>
		</div>
		<div v-for="(g, gi) in groups" :key="gi" class="dj-dupe">
			<div v-for="t in g" :key="t.id" class="dj-dupe__row">
				<DjArtwork :src="libraryCoverUrl(t.albumId)" radius="4px" class="dj-dupe__art" />
				<div class="dj-dupe__meta">
					<div class="truncate"><b>{{ t.title }}</b> <span class="dj-dupe__dim">— {{ t.artist }}</span></div>
					<div class="truncate dj-dupe__dim">
						<router-link :to="{ name: 'Library Album', params: { id: t.albumId } }">{{ t.album }}</router-link>
						· {{ quality(t) }} · {{ formatTime(t.duration) }}
					</div>
				</div>
				<button class="dj-iconbtn dj-iconbtn--sm" title="Play" @click="player.playTrack(fromLibraryTrack(t))">
					<DjIcon name="play" :size="16" />
				</button>
			</div>
		</div>
	</div>
</template>

<style>
.dj-dupe {
	border: 1px solid var(--hairline);
	border-radius: 10px;
	margin-bottom: 12px;
	overflow: hidden;
}
.dj-dupe__row {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 8px 12px;
	font-size: 13px;
}
.dj-dupe__row + .dj-dupe__row {
	border-top: 1px solid var(--hairline);
}
.dj-dupe__art {
	width: 40px;
	height: 40px;
}
.dj-dupe__meta {
	flex: 1;
	min-width: 0;
}
.dj-dupe__dim,
.dj-dupe__dim a {
	color: var(--text-secondary) !important;
	text-decoration: none;
}
</style>
