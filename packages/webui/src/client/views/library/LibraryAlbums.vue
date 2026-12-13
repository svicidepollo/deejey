<script setup lang="ts">
import AlbumCard from "@/components/library/AlbumCard.vue";
import LibraryEmpty from "@/components/library/LibraryEmpty.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const library = useLibraryStore();
const player = usePlayerStore();
const recent = computed(() => route.name === "Library Recent");

const albums = ref<any[]>([]);
const loading = ref(true);
const filter = ref("");
const sort = ref(localStorage.getItem("deejey-albums-sort") || "artist");
const limit = ref(120);

async function load() {
	loading.value = true;
	try {
		albums.value = await getJson("library/albums");
	} finally {
		loading.value = false;
	}
}
onMounted(load);
watch(() => library.version, load);
watch(sort, (v) => localStorage.setItem("deejey-albums-sort", v));

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const shown = computed(() => {
	const q = filter.value.trim().toLowerCase();
	let list = q
		? albums.value.filter((a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q))
		: albums.value.slice();
	const mode = recent.value ? "recent" : sort.value;
	list.sort((a, b) => {
		if (mode === "recent") return b.addedAt - a.addedAt;
		if (mode === "year") return (b.year ?? 0) - (a.year ?? 0) || collator.compare(a.title, b.title);
		if (mode === "title") return collator.compare(a.title, b.title);
		return collator.compare(a.artist, b.artist) || (a.year ?? 0) - (b.year ?? 0);
	});
	if (recent.value) list = list.slice(0, 60);
	return list;
});
const visible = computed(() => shown.value.slice(0, limit.value));

function onScrollMore(e: Event) {
	const el = e.target as HTMLElement;
	if (el && limit.value < shown.value.length) limit.value += 120;
}

async function playAlbum(id: string) {
	const album = await getJson(`library/album/${id}`);
	player.playTracks(album.tracks.map(fromLibraryTrack), 0, { shuffle: false });
}
</script>

<template>
	<div>
		<div class="dj-pagehead">
			<h1 class="dj-page-title">{{ recent ? "Recently Added" : "Albums" }}</h1>
			<div v-if="!recent" class="dj-pagehead__tools">
				<div class="dj-filter">
					<DjIcon name="search" :size="15" />
					<input v-model="filter" type="text" placeholder="Filter albums" />
				</div>
				<select v-model="sort" class="dj-select">
					<option value="artist">Sort by Artist</option>
					<option value="title">Sort by Title</option>
					<option value="year">Sort by Year</option>
					<option value="recent">Sort by Date Added</option>
				</select>
			</div>
		</div>
		<LibraryEmpty v-if="!loading && !albums.length" />
		<template v-else>
			<div class="dj-grid">
				<AlbumCard
					v-for="a in visible"
					:key="a.id"
					:title="a.title"
					:subtitle="a.artist + (a.year ? ` · ${a.year}` : '')"
					:cover="libraryCoverUrl(a.id)"
					:to="{ name: 'Library Album', params: { id: a.id } }"
					:badge="a.lossless ? 'Lossless' : undefined"
					@play="playAlbum(a.id)"
				/>
			</div>
			<div v-if="limit < shown.length" class="dj-more">
				<button class="dj-btn dj-btn--ghost" @click="onScrollMore">
					Show more ({{ (shown.length - limit).toLocaleString() }})
				</button>
			</div>
		</template>
	</div>
</template>
