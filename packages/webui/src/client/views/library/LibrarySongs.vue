<script setup lang="ts">
import LibraryEmpty from "@/components/library/LibraryEmpty.vue";
import TrackTable from "@/components/library/TrackTable.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { getJson } from "@/utils/media-urls";
import { computed, onMounted, ref, watch } from "vue";

type SortKey = "title" | "artist" | "album" | "duration" | "year" | "addedAt" | "genre";

const library = useLibraryStore();
const player = usePlayerStore();
const tracks = ref<any[]>([]);
const loading = ref(true);
const filter = ref("");
const sortKey = ref<SortKey>((localStorage.getItem("deejey-songs-sort") as SortKey) || "title");
const sortDir = ref<1 | -1>(Number(localStorage.getItem("deejey-songs-dir")) === -1 ? -1 : 1);

async function load() {
	loading.value = true;
	try {
		tracks.value = await getJson("library/tracks");
	} finally {
		loading.value = false;
	}
}
onMounted(load);
watch(() => library.version, load);

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const shown = computed(() => {
	const q = filter.value.trim().toLowerCase();
	let list = q
		? tracks.value.filter(
				(t) =>
					t.title?.toLowerCase().includes(q) ||
					t.artist?.toLowerCase().includes(q) ||
					t.album?.toLowerCase().includes(q) ||
					t.genre?.toLowerCase().includes(q)
			)
		: tracks.value.slice();
	const k = sortKey.value;
	const d = sortDir.value;
	list.sort((a, b) => {
		const av = a[k] ?? "";
		const bv = b[k] ?? "";
		const r = typeof av === "number" && typeof bv === "number" ? av - bv : collator.compare(String(av), String(bv));
		return r * d || collator.compare(a.title, b.title);
	});
	return list;
});

function onSort(k: SortKey) {
	if (sortKey.value === k) sortDir.value = sortDir.value === 1 ? -1 : 1;
	else {
		sortKey.value = k;
		sortDir.value = 1;
	}
	localStorage.setItem("deejey-songs-sort", sortKey.value);
	localStorage.setItem("deejey-songs-dir", String(sortDir.value));
}

function playAll(shuffle: boolean) {
	player.playTracks(shown.value.map(fromLibraryTrack), 0, { shuffle });
}
</script>

<template>
	<div>
		<div class="dj-pagehead">
			<h1 class="dj-page-title">Songs</h1>
			<div class="dj-pagehead__tools">
				<div class="dj-filter">
					<DjIcon name="search" :size="15" />
					<input v-model="filter" type="text" placeholder="Filter songs" />
				</div>
				<button class="dj-btn" :disabled="!shown.length" @click="playAll(false)">
					<DjIcon name="play" :size="14" /> Play
				</button>
				<button class="dj-btn dj-btn--tinted" :disabled="!shown.length" @click="playAll(true)">
					<DjIcon name="shuffle" :size="14" /> Shuffle
				</button>
			</div>
		</div>
		<LibraryEmpty v-if="!loading && !tracks.length" />
		<template v-else>
			<p class="dj-meta">{{ shown.length.toLocaleString() }} songs</p>
			<TrackTable :tracks="shown" mode="songs" :sort-key="sortKey" :sort-dir="sortDir" @sort="onSort" />
		</template>
	</div>
</template>
