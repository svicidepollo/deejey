<script setup lang="ts">
import SongList from "@/components/music/SongList.vue";
import { confirmDialog } from "@/stores/dialog";
import { savedToPlayer, useMeStore, type SavedTrack } from "@/stores/me";
import { toast } from "@/utils/toasts";
import { computed, onMounted, ref } from "vue";

const me = useMeStore();
const plays = ref<{ track: SavedTrack; at: number; listened: number; completed: boolean }[]>([]);
const loading = ref(true);

onMounted(async () => {
	try {
		plays.value = await me.getHistory(300);
	} finally {
		loading.value = false;
	}
});

const dayLabel = (at: number) => {
	const d = new Date(at);
	const today = new Date();
	const y = new Date(Date.now() - 86_400_000);
	if (d.toDateString() === today.toDateString()) return "Today";
	if (d.toDateString() === y.toDateString()) return "Yesterday";
	const sameYear = d.getFullYear() === today.getFullYear();
	return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
};

const groups = computed(() => {
	const out: { label: string; plays: typeof plays.value }[] = [];
	for (const p of plays.value) {
		const label = dayLabel(p.at);
		if (out[out.length - 1]?.label !== label) out.push({ label, plays: [] });
		out[out.length - 1].plays.push(p);
	}
	return out;
});
const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

async function clear() {
	const ok = await confirmDialog({
		title: "Clear your listening history?",
		message: "Recently Played, Continue Playing and your recommendations start fresh. Playlists and Loved Songs stay.",
		confirmLabel: "Clear History",
		danger: true,
	});
	if (!ok) return;
	await me.clearHistory();
	plays.value = [];
	toast("Listening history cleared", "history");
}
</script>

<template>
	<div>
		<div class="dj-pagehead">
			<h1 class="dj-page-title">Recently Played</h1>
			<div class="dj-pagehead__tools">
				<button v-if="plays.length" class="dj-btn dj-btn--ghost" @click="clear">Clear History</button>
			</div>
		</div>
		<p class="dj-meta" style="margin-top: -10px">
			Only you can see your history. Deejey uses it for Continue Playing and your recommendations.
		</p>

		<div v-if="loading" class="dj-skeleton" style="height: 200px"></div>
		<div v-else-if="!plays.length" class="dj-empty">
			<i class="material-icons">history</i>Nothing yet. Songs you listen to for more than a few seconds show up here.
		</div>
		<section v-for="g in groups" :key="g.label" class="dj-section">
			<h2 class="dj-section__title" style="font-size: 17px; margin-bottom: 6px">{{ g.label }}</h2>
			<SongList
				:tracks="g.plays.map((p) => savedToPlayer(p.track))"
				:notes="g.plays.map((p) => time(p.at))"
			/>
		</section>
	</div>
</template>
