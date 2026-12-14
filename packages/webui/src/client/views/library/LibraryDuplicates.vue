<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { formatBytes, formatTime } from "@/utils/format";
import { getJson, libraryCoverUrl } from "@/utils/media-urls";
import { onMounted, ref, watch } from "vue";

const library = useLibraryStore();
const player = usePlayerStore();
const auth = useAuthStore();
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

/** Higher is better: lossless first, then bit depth / bitrate */
const score = (t: any) => (t.lossless ? 100000 : 0) + (t.bitsPerSample ?? 0) * 1000 + (t.bitrate ?? 0);
const bestOf = (g: any[]) => g.reduce((a, b) => (score(b) > score(a) ? b : a), g[0]);

function quality(t: any) {
	if (t.lossless) return `${t.format.toUpperCase()} · Lossless${t.bitsPerSample ? ` ${t.bitsPerSample}-bit` : ""}`;
	return `${t.format.toUpperCase()}${t.bitrate ? ` · ${t.bitrate} kbps` : ""}`;
}

async function keepOnly(g: any[], keep: any) {
	await library.deleteTracks(g.filter((t) => t.id !== keep.id));
}
</script>

<template>
	<div>
		<h1 class="dj-page-title">Duplicates</h1>
		<p class="dj-meta" style="margin-top: -10px">
			Songs that appear more than once in your library (same artist, title and length). Click a copy to see
			where it lives and compare quality.
			<template v-if="auth.canDelete">
				Delete the copies you don't want, or use <b>Keep Only This</b>.
			</template>
			<template v-else>Your account can't delete files; ask the master account.</template>
		</p>
		<div v-if="!loading && !groups.length" class="dj-empty" style="margin-top: 8vh">
			<div class="dj-empty__icon"><i class="material-icons">verified</i></div>
			<h2>No duplicates found</h2>
		</div>
		<p v-if="groups.length" class="dj-meta">{{ groups.length }} songs with more than one copy</p>
		<div v-for="(g, gi) in groups" :key="gi" class="dj-dupe">
			<div
				v-for="t in g"
				:key="t.id"
				class="dj-dupe__row"
				title="Show info"
				@click="library.openInfo(t.id)"
			>
				<DjArtwork :src="libraryCoverUrl(t.albumId, 96)" radius="4px" class="dj-dupe__art" />
				<div class="dj-dupe__meta">
					<div class="truncate">
						<b>{{ t.title }}</b> <span class="dj-dupe__dim">— {{ t.artist }}</span>
						<span v-if="t.id === bestOf(g).id && score(t) !== score(g.find((x) => x.id !== t.id))" class="dj-dupe__best">Best quality</span>
					</div>
					<div class="truncate dj-dupe__dim">
						<router-link :to="{ name: 'Library Album', params: { id: t.albumId } }" @click.stop>{{ t.album }}</router-link>
						· {{ quality(t) }} · {{ formatTime(t.duration) }} · {{ formatBytes(t.size) }}
					</div>
				</div>
				<div class="dj-dupe__actions" @click.stop>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Play" @click="player.playTrack(fromLibraryTrack(t))">
						<DjIcon name="play" :size="16" />
					</button>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Get Info" @click="library.openInfo(t.id)">
						<i class="material-icons" style="font-size: 18px">info_outline</i>
					</button>
					<template v-if="auth.canDelete">
						<button class="dj-btn dj-btn--small dj-btn--ghost" title="Delete every other copy of this song" @click="keepOnly(g, t)">
							Keep Only This
						</button>
						<button class="dj-iconbtn dj-iconbtn--sm dj-dupe__del" title="Delete this copy from the drive" @click="library.deleteTracks([t])">
							<i class="material-icons" style="font-size: 18px">delete_outline</i>
						</button>
					</template>
				</div>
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
	cursor: pointer;
}
.dj-dupe__row:hover {
	background: var(--hover-bg);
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
.dj-dupe__dim a:hover {
	text-decoration: underline;
}
.dj-dupe__best {
	margin-left: 8px;
	padding: 1px 6px;
	border-radius: 4px;
	background: rgba(52, 199, 89, 0.16);
	color: #34c759;
	font-size: 10px;
	font-weight: 700;
	text-transform: uppercase;
}
.dj-dupe__actions {
	display: flex;
	align-items: center;
	gap: 4px;
	cursor: default;
}
.dj-dupe__actions .dj-btn {
	opacity: 0;
	transition: opacity 0.15s;
}
.dj-dupe__row:hover .dj-dupe__actions .dj-btn {
	opacity: 1;
}
.dj-dupe__del:hover {
	color: #ff4d64 !important;
}
@media (hover: none) {
	.dj-dupe__actions .dj-btn {
		opacity: 1;
	}
}
</style>
