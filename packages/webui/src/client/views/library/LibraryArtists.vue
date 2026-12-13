<script setup lang="ts">
import AlbumCard from "@/components/library/AlbumCard.vue";
import LibraryEmpty from "@/components/library/LibraryEmpty.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useLibraryStore } from "@/stores/library";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { computed, onMounted, ref, watch } from "vue";

const library = useLibraryStore();
const artists = ref<any[]>([]);
const loading = ref(true);
const filter = ref("");
const limit = ref(150);

async function load() {
	loading.value = true;
	try {
		artists.value = await getJson("library/artists");
	} finally {
		loading.value = false;
	}
}
onMounted(load);
watch(() => library.version, load);

const shown = computed(() => {
	const q = filter.value.trim().toLowerCase();
	return q ? artists.value.filter((a) => a.name.toLowerCase().includes(q)) : artists.value;
});
</script>

<template>
	<div>
		<div class="dj-pagehead">
			<h1 class="dj-page-title">Artists</h1>
			<div class="dj-pagehead__tools">
				<div class="dj-filter">
					<DjIcon name="search" :size="15" />
					<input v-model="filter" type="text" placeholder="Filter artists" />
				</div>
			</div>
		</div>
		<LibraryEmpty v-if="!loading && !artists.length" />
		<template v-else>
			<div class="dj-grid dj-grid--artists">
				<AlbumCard
					v-for="a in shown.slice(0, limit)"
					:key="a.id"
					round
					:title="a.name"
					:subtitle="`${a.albumCount} album${a.albumCount === 1 ? '' : 's'}`"
					:cover="libraryCoverUrl(a.coverTrackId)"
					:to="{ name: 'Library Artist', params: { id: a.id } }"
				/>
			</div>
			<div v-if="limit < shown.length" class="dj-more">
				<button class="dj-btn dj-btn--ghost" @click="limit += 150">Show more</button>
			</div>
		</template>
	</div>
</template>

<style>
.dj-grid--artists {
	grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
}
.dj-grid--artists .dj-card__sub {
	text-align: center;
}
</style>
