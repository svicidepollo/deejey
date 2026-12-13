<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { fromLibraryTrack, usePlayerStore } from "@/stores/player";
import { formatTime } from "@/utils/format";
import { libraryCoverUrl } from "@/utils/media-urls";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

type SortKey = "title" | "artist" | "album" | "duration" | "year" | "addedAt" | "genre";

const props = withDefaults(
	defineProps<{
		tracks: any[];
		mode?: "songs" | "album";
		sortKey?: SortKey | null;
		sortDir?: 1 | -1;
		pageSize?: number;
	}>(),
	{ mode: "songs", sortKey: null, sortDir: 1, pageSize: 200 }
);
const emit = defineEmits<{ (e: "sort", key: SortKey): void }>();

const player = usePlayerStore();
const library = useLibraryStore();
const auth = useAuthStore();
const limit = ref(props.pageSize);
const sentinel = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const visible = computed(() => props.tracks.slice(0, limit.value));
const multiDisc = computed(
	() => props.mode === "album" && new Set(props.tracks.map((t) => t.discNo ?? 1)).size > 1
);

watch(
	() => props.tracks,
	() => (limit.value = props.pageSize)
);

onMounted(() => {
	observer = new IntersectionObserver(
		(entries) => {
			if (entries.some((e) => e.isIntersecting) && limit.value < props.tracks.length)
				limit.value += props.pageSize * 2;
		},
		{ rootMargin: "600px" }
	);
	if (sentinel.value) observer.observe(sentinel.value);
});
onBeforeUnmount(() => observer?.disconnect());

function play(i: number) {
	const queue = props.tracks.map(fromLibraryTrack);
	const t = props.tracks[i];
	if (player.current?.libId === t.id) return player.toggle();
	player.playTracks(queue, i, { shuffle: false });
}
const isCurrent = (t: any) => player.current?.libId === t.id;

function sortArrow(k: SortKey) {
	if (props.sortKey !== k) return "";
	return props.sortDir === 1 ? "▲" : "▼";
}
</script>

<template>
	<div class="dj-tt" :class="`dj-tt--${mode}`">
		<div v-if="mode === 'songs'" class="dj-tt__head">
			<span class="c-title" @click="emit('sort', 'title')">Title {{ sortArrow("title") }}</span>
			<span class="c-artist" @click="emit('sort', 'artist')">Artist {{ sortArrow("artist") }}</span>
			<span class="c-album" @click="emit('sort', 'album')">Album {{ sortArrow("album") }}</span>
			<span class="c-genre" @click="emit('sort', 'genre')">Genre {{ sortArrow("genre") }}</span>
			<span class="c-dur" @click="emit('sort', 'duration')">Time {{ sortArrow("duration") }}</span>
		</div>

		<template v-for="(t, i) in visible" :key="t.id">
			<div
				v-if="multiDisc && (i === 0 || (visible[i - 1].discNo ?? 1) !== (t.discNo ?? 1))"
				class="dj-tt__disc"
			>
				Disc {{ t.discNo ?? 1 }}
			</div>
			<div
				class="dj-tt__row"
				:class="{ 'is-current': isCurrent(t), 'is-playing': isCurrent(t) && player.isPlaying }"
				@dblclick="play(i)"
				@contextmenu.prevent="library.openInfo(t.id)"
			>
				<div class="c-lead">
					<template v-if="mode === 'songs'">
						<DjArtwork :src="libraryCoverUrl(t.albumId)" radius="4px" class="dj-tt__art" />
						<button class="dj-tt__play dj-tt__play--overlay" @click="play(i)">
							<DjIcon :name="isCurrent(t) && player.isPlaying ? 'pause' : 'play'" :size="14" />
						</button>
					</template>
					<template v-else>
						<span class="dj-tt__num">
							<span v-if="isCurrent(t) && player.isPlaying" class="dj-eqbars"><i></i><i></i><i></i></span>
							<template v-else>{{ t.trackNo ?? i + 1 }}</template>
						</span>
						<button class="dj-tt__play" @click="play(i)">
							<DjIcon :name="isCurrent(t) && player.isPlaying ? 'pause' : 'play'" :size="14" />
						</button>
					</template>
				</div>
				<span class="c-title truncate" :title="t.title">
					{{ t.title }}
					<span v-if="mode === 'album' && t.artist !== t.albumArtist" class="dj-tt__feat">{{ t.artist }}</span>
				</span>
				<template v-if="mode === 'songs'">
					<span class="c-artist truncate">{{ t.artist }}</span>
					<router-link class="c-album truncate" :to="{ name: 'Library Album', params: { id: t.albumId } }">
						{{ t.album }}
					</router-link>
					<span class="c-genre truncate">{{ t.genre }}</span>
				</template>
				<span v-if="mode === 'album'" class="c-format">{{ t.lossless ? "Lossless" : t.format?.toUpperCase() }}</span>
				<span class="c-dur">{{ formatTime(t.duration) }}</span>
				<div class="c-actions">
					<button class="dj-iconbtn dj-iconbtn--sm" title="Play Next" @click="player.playNext(fromLibraryTrack(t))">
						<DjIcon name="playNext" :size="16" />
					</button>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Add to Queue" @click="player.addToQueue(fromLibraryTrack(t))">
						<DjIcon name="addQueue" :size="16" />
					</button>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Get Info" @click="library.openInfo(t.id)">
						<i class="material-icons" style="font-size: 17px">info_outline</i>
					</button>
					<button
						v-if="auth.canDelete"
						class="dj-iconbtn dj-iconbtn--sm dj-tt__del"
						title="Delete from Drive"
						@click="library.deleteTracks([t])"
					>
						<i class="material-icons" style="font-size: 17px">delete_outline</i>
					</button>
				</div>
			</div>
		</template>
		<div ref="sentinel" class="dj-tt__sentinel"></div>
	</div>
</template>

<style>
.dj-tt {
	font-size: 13px;
	--cols: 44px minmax(160px, 2.2fr) minmax(110px, 1.4fr) minmax(110px, 1.4fr) minmax(70px, 0.7fr) 56px 136px;
}
.dj-tt--album {
	--cols: 40px minmax(160px, 1fr) 70px 56px 136px;
}
.dj-tt__del:hover {
	color: #ff4d64 !important;
}
.dj-tt__head,
.dj-tt__row {
	display: grid;
	grid-template-columns: var(--cols);
	align-items: center;
	gap: 12px;
	padding: 0 10px;
}
.dj-tt__head {
	height: 30px;
	font-size: 12px;
	color: var(--text-secondary);
	border-bottom: 1px solid var(--hairline);
	margin-bottom: 4px;
	user-select: none;
}
.dj-tt__head span {
	cursor: pointer;
}
.dj-tt__head .c-title {
	grid-column: 2;
}
.dj-tt__row {
	height: 48px;
	border-radius: 6px;
	color: var(--text-primary);
}
.dj-tt--album .dj-tt__row {
	height: 44px;
	border-bottom: 1px solid var(--hairline);
	border-radius: 0;
}
.dj-tt--songs .dj-tt__row:nth-child(even) {
	background: var(--table-zebra);
}
.dj-tt__row:hover {
	background: var(--hover-bg) !important;
}
.dj-tt__row.is-current .c-title {
	color: var(--accent);
}
.c-lead {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
}
.dj-tt__art {
	width: 38px;
	height: 38px;
	box-shadow: none !important;
}
.dj-tt__play {
	display: none;
	align-items: center;
	justify-content: center;
	width: 26px;
	height: 26px;
	border: 0;
	padding: 0;
	border-radius: 50%;
	background: transparent;
	color: var(--text-primary);
	cursor: pointer;
}
.dj-tt__play--overlay {
	position: absolute;
	width: 38px;
	height: 38px;
	border-radius: 4px;
	background: rgba(0, 0, 0, 0.5);
	color: #fff;
}
.dj-tt__row:hover .dj-tt__play,
.dj-tt__row.is-playing .dj-tt__play--overlay {
	display: flex;
}
.dj-tt__row:hover .dj-tt__num {
	display: none;
}
.dj-tt__num {
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
	font-size: 13px;
}
.dj-tt__feat {
	margin-left: 6px;
	color: var(--text-secondary);
}
.c-artist,
.c-album,
.c-genre,
.c-format {
	color: var(--text-secondary) !important;
	text-decoration: none;
}
a.c-album:hover {
	text-decoration: underline;
}
.c-format {
	font-size: 10px;
	font-weight: 600;
	text-transform: uppercase;
	color: var(--text-tertiary) !important;
}
.c-dur {
	color: var(--text-secondary);
	font-variant-numeric: tabular-nums;
	text-align: right;
}
.c-actions {
	display: flex;
	justify-content: flex-end;
	opacity: 0;
}
.dj-tt__row:hover .c-actions {
	opacity: 1;
}
.dj-tt__disc {
	font-size: 12px;
	font-weight: 600;
	color: var(--text-secondary);
	padding: 18px 10px 6px;
}
.dj-tt__sentinel {
	height: 1px;
}
.dj-eqbars {
	display: inline-flex;
	align-items: flex-end;
	gap: 2px;
	height: 12px;
}
.dj-eqbars i {
	width: 3px;
	background: var(--accent);
	animation: dj-eqbar 0.9s ease-in-out infinite;
}
.dj-eqbars i:nth-child(2) {
	animation-delay: 0.2s;
}
.dj-eqbars i:nth-child(3) {
	animation-delay: 0.4s;
}
@keyframes dj-eqbar {
	0%,
	100% {
		height: 3px;
	}
	50% {
		height: 12px;
	}
}
@media (max-width: 900px) {
	.dj-tt--songs {
		--cols: 44px minmax(140px, 2fr) minmax(100px, 1fr) 56px;
	}
	.dj-tt--songs .c-album,
	.dj-tt--songs .c-genre,
	.dj-tt--songs .c-actions {
		display: none;
	}
}
</style>
