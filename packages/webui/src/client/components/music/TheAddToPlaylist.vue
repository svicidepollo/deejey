<script setup lang="ts">
/** "Add to Playlist" sheet: pick one of your playlists or make a new one. */
import DjIcon from "@/components/player/DjIcon.vue";
import PlaylistCover from "@/components/music/PlaylistCover.vue";
import { useMeStore } from "@/stores/me";
import { toast } from "@/utils/toasts";
import { computed, nextTick, ref, watch } from "vue";

const me = useMeStore();
const tracks = computed(() => me.pickerTracks);
const creating = ref(false);
const name = ref("");
const busy = ref(false);
const input = ref<HTMLInputElement | null>(null);

watch(tracks, (v) => {
	if (v) {
		creating.value = !me.playlists.length;
		name.value = "";
		if (!me.loaded) me.load();
		if (creating.value) nextTick(() => input.value?.focus());
	}
});

const close = () => (me.pickerTracks = null);

async function pick(id: string) {
	if (!tracks.value || busy.value) return;
	busy.value = true;
	try {
		await me.addToPlaylist(id, tracks.value);
		close();
	} catch (e: any) {
		toast(e.message, "error");
	} finally {
		busy.value = false;
	}
}

async function create() {
	if (!tracks.value || busy.value) return;
	busy.value = true;
	try {
		await me.createPlaylist(name.value.trim() || "New Playlist", tracks.value);
		close();
	} catch (e: any) {
		toast(e.message, "error");
	} finally {
		busy.value = false;
	}
}

function startCreate() {
	creating.value = true;
	nextTick(() => input.value?.focus());
}
</script>

<template>
	<Transition name="dj-sheet">
		<div v-if="tracks" class="dj-sheet" @click.self="close" @keydown.esc="close">
			<div class="dj-sheet__card" role="dialog" aria-label="Add to Playlist">
				<div class="dj-sheet__grip"></div>
				<div class="dj-sheet__head">
					<div class="dj-sheet__text">
						<div class="dj-sheet__title">Add to Playlist</div>
						<div class="dj-sheet__sub truncate">
							{{ tracks.length === 1 ? tracks[0].title : `${tracks.length} songs` }}
						</div>
					</div>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Close" @click="close"><DjIcon name="close" :size="18" /></button>
				</div>

				<form v-if="creating" class="dj-newpl" @submit.prevent="create">
					<input
						ref="input"
						v-model="name"
						class="dj-newpl__input"
						type="text"
						maxlength="100"
						placeholder="Playlist name"
					/>
					<button class="dj-btn" :disabled="busy">Create</button>
				</form>
				<button v-else class="dj-sheet__item" @click="startCreate">
					<i class="material-icons">add</i><span>New Playlist…</span>
				</button>

				<div class="dj-sheet__list">
					<button v-for="p in me.playlists" :key="p.id" class="dj-sheet__item dj-sheet__item--pl" :disabled="busy" @click="pick(p.id)">
						<PlaylistCover :covers="p.covers" :size="40" />
						<span class="dj-sheet__pltext">
							<span class="truncate">{{ p.name }}</span>
							<small>{{ p.count }} song{{ p.count === 1 ? "" : "s" }}</small>
						</span>
					</button>
				</div>
			</div>
		</div>
	</Transition>
</template>

<style>
.dj-newpl {
	display: flex;
	gap: 8px;
	padding: 6px 4px 10px;
}
.dj-newpl__input {
	flex: 1;
	min-width: 0;
	padding: 0 12px !important;
	height: 36px;
}
.dj-sheet__list {
	max-height: min(50vh, 420px);
	overflow-y: auto;
}
.dj-sheet__item--pl {
	padding: 6px 8px !important;
}
.dj-sheet__pltext {
	display: flex;
	flex-direction: column;
	min-width: 0;
	text-align: left;
}
.dj-sheet__pltext small {
	font-size: 12px;
	color: var(--text-tertiary);
}
</style>
