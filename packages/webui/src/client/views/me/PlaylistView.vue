<script setup lang="ts">
import PlaylistCover from "@/components/music/PlaylistCover.vue";
import SongList from "@/components/music/SongList.vue";
import { confirmDialog } from "@/stores/dialog";
import { savedToPlayer, useMeStore, type PlaylistDetail, type SavedTrack } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { sendAddToQueue } from "@/utils/downloads";
import { formatTime } from "@/utils/format";
import { toast } from "@/utils/toasts";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
const me = useMeStore();
const player = usePlayerStore();

const id = computed(() => String(route.params.id));
const isLoved = computed(() => id.value === "loved");
const list = ref<PlaylistDetail | null>(null);
const loved = ref<SavedTrack[]>([]);
const loading = ref(true);
const notFound = ref(false);
const renaming = ref(false);
const newName = ref("");
const nameInput = ref<HTMLInputElement | null>(null);

const saved = computed<SavedTrack[]>(() => (isLoved.value ? loved.value : list.value?.tracks ?? []));
const tracks = computed(() => saved.value.map(savedToPlayer));
const title = computed(() => (isLoved.value ? "Loved Songs" : list.value?.name ?? ""));
const totalDuration = computed(() => saved.value.reduce((s, t) => s + (t.duration || 0), 0));
const covers = computed(() => [...new Set(saved.value.map((t) => t.cover).filter(Boolean) as string[])]);
const previews = computed(() => saved.value.filter((t) => !t.libId && t.deezerId));

async function load() {
	loading.value = true;
	notFound.value = false;
	try {
		if (isLoved.value) loved.value = await me.getLoved();
		else list.value = await me.getPlaylist(id.value);
	} catch {
		notFound.value = true;
	} finally {
		loading.value = false;
	}
}
onMounted(load);
watch(id, load);
// Loving / un-loving elsewhere updates this page
watch(
	() => me.overview?.loved.count,
	() => isLoved.value && load()
);

function playAll(shuffle = false) {
	if (!tracks.value.length) return;
	player.playTracks(tracks.value, 0, { shuffle });
}

async function onRemoved(key: string) {
	if (isLoved.value) {
		const t = loved.value.find((x) => x.key === key);
		if (t) await me.toggleLove(t);
		loved.value = loved.value.filter((x) => x.key !== key);
		return;
	}
	list.value = await me.removeFromPlaylist(id.value, [key]);
	toast("Removed from playlist", "remove_circle_outline");
}

function startRename() {
	newName.value = list.value?.name ?? "";
	renaming.value = true;
	nextTick(() => nameInput.value?.select());
}
async function saveRename() {
	renaming.value = false;
	if (!list.value || !newName.value.trim() || newName.value.trim() === list.value.name) return;
	list.value = await me.updatePlaylist(id.value, { name: newName.value.trim() });
}

async function remove() {
	if (!list.value) return;
	const ok = await confirmDialog({
		title: `Delete “${list.value.name}”?`,
		message: "Only the playlist is deleted. The songs stay in your library.",
		confirmLabel: "Delete Playlist",
		danger: true,
	});
	if (!ok) return;
	await me.deletePlaylist(id.value);
	toast("Playlist deleted", "delete");
	router.push({ name: "My Playlists" });
}

function downloadPreviews() {
	const links = previews.value.map((t) => `https://www.deezer.com/track/${t.deezerId}`);
	if (!links.length) return;
	sendAddToQueue(links.join(";"));
	toast(`Downloading ${links.length} song${links.length === 1 ? "" : "s"} to the library`, "download");
}

async function move(key: string, dir: -1 | 1) {
	if (!list.value) return;
	const keys = list.value.tracks.map((t) => t.key);
	const i = keys.indexOf(key);
	const j = i + dir;
	if (i < 0 || j < 0 || j >= keys.length) return;
	[keys[i], keys[j]] = [keys[j], keys[i]];
	list.value = await me.updatePlaylist(id.value, { order: keys });
}
const editing = ref(false);
</script>

<template>
	<div>
		<div v-if="notFound" class="dj-empty" style="margin-top: 30px">
			<i class="material-icons">queue_music</i>This playlist doesn't exist (or belongs to another account).
		</div>
		<template v-else>
			<header class="dj-album__head">
				<div class="dj-album__art">
					<PlaylistCover
						v-if="isLoved"
						:covers="[]"
						icon="favorite"
						gradient="linear-gradient(135deg, #fa2d48, #a1126b)"
					/>
					<PlaylistCover v-else :covers="covers" />
				</div>
				<div class="dj-album__info">
					<div class="dj-album__meta" style="margin: 0 0 4px">{{ isLoved ? "Your favourites" : "Playlist" }}</div>
					<form v-if="renaming" @submit.prevent="saveRename">
						<input ref="nameInput" v-model="newName" type="text" maxlength="100" class="dj-plname" @blur="saveRename" />
					</form>
					<h1 v-else :title="isLoved ? '' : 'Rename'" :class="{ 'dj-clickable': !isLoved }" @click="!isLoved && startRename()">
						{{ title }}
					</h1>
					<div class="dj-album__meta">
						{{ saved.length }} song{{ saved.length === 1 ? "" : "s" }}
						<template v-if="totalDuration"> · {{ formatTime(totalDuration) }}</template>
						<template v-if="previews.length"> · {{ previews.length }} not in library</template>
					</div>
					<div class="dj-album__actions">
						<button class="dj-btn" :disabled="!tracks.length" @click="playAll(false)">
							<i class="material-icons" style="font-size: 18px">play_arrow</i>Play
						</button>
						<button class="dj-btn dj-btn--tinted" :disabled="!tracks.length" @click="playAll(true)">
							<i class="material-icons" style="font-size: 18px">shuffle</i>Shuffle
						</button>
						<button v-if="previews.length" class="dj-btn dj-btn--ghost" title="Download the songs you don't own yet" @click="downloadPreviews">
							<i class="material-icons" style="font-size: 18px">download</i>Download Missing
						</button>
						<template v-if="!isLoved && list">
							<button class="dj-btn dj-btn--ghost" :class="{ 'is-on': editing }" @click="editing = !editing">
								<i class="material-icons" style="font-size: 18px">{{ editing ? "done" : "swap_vert" }}</i>{{ editing ? "Done" : "Reorder" }}
							</button>
							<button class="dj-btn dj-btn--ghost" @click="startRename">Rename</button>
							<button class="dj-btn dj-btn--danger" @click="remove">Delete</button>
						</template>
					</div>
				</div>
			</header>

			<div v-if="loading" class="dj-skeleton" style="height: 180px"></div>
			<div v-else-if="!tracks.length" class="dj-empty">
				<i class="material-icons">{{ isLoved ? "favorite_border" : "playlist_add" }}</i>
				<template v-if="isLoved">Tap the heart on any song to keep it here.</template>
				<template v-else>
					This playlist is empty. Use <b>Add to Playlist…</b> from a song's <b>⋯</b> menu, or from the player.
				</template>
			</div>
			<div v-else-if="editing" class="dj-reorder">
				<div v-for="(t, i) in list?.tracks ?? []" :key="t.key" class="dj-reorder__row">
					<span class="dj-reorder__num">{{ i + 1 }}</span>
					<span class="truncate"><b>{{ t.title }}</b> · {{ t.artist }}</span>
					<button class="dj-iconbtn dj-iconbtn--sm" :disabled="i === 0" title="Move up" @click="move(t.key, -1)">
						<i class="material-icons">arrow_upward</i>
					</button>
					<button
						class="dj-iconbtn dj-iconbtn--sm"
						:disabled="i === (list?.tracks.length ?? 0) - 1"
						title="Move down"
						@click="move(t.key, 1)"
					>
						<i class="material-icons">arrow_downward</i>
					</button>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Remove" @click="onRemoved(t.key)">
						<i class="material-icons">remove_circle_outline</i>
					</button>
				</div>
			</div>
			<SongList v-else :tracks="tracks" numbered :playlist-id="id" @removed="onRemoved" />
		</template>
	</div>
</template>

<style>
.dj-clickable {
	cursor: text;
}
.dj-plname {
	font-size: 26px !important;
	font-weight: 700;
	width: 100%;
	max-width: 480px;
}
.dj-btn.is-on {
	background: var(--accent);
	color: #fff;
}
.dj-reorder__row {
	display: grid;
	grid-template-columns: 28px minmax(0, 1fr) auto auto auto;
	align-items: center;
	gap: 8px;
	padding: 6px 4px;
	border-bottom: 1px solid var(--hairline);
	font-size: 14px;
}
.dj-reorder__num {
	color: var(--text-tertiary);
	text-align: center;
	font-variant-numeric: tabular-nums;
}
.dj-reorder__row i {
	font-size: 18px;
}
</style>
