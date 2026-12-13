<script setup lang="ts">
/** A song as a square tile: tap the artwork to play, "…" for the song menu */
import DjIcon from "@/components/player/DjIcon.vue";
import { useMeStore } from "@/stores/me";
import { usePlayerStore, type PlayerTrack } from "@/stores/player";

const props = defineProps<{ track: PlayerTrack; sub?: string; recommended?: boolean }>();
const emit = defineEmits<{ (e: "play"): void }>();

const player = usePlayerStore();
const me = useMeStore();
const isCurrent = () => player.current?.key === props.track.key;

function play() {
	if (isCurrent()) player.toggle();
	else emit("play");
}
</script>

<template>
	<div class="dj-tile dj-tracktile">
		<div class="dj-tile__art" role="button" tabindex="0" :title="`Play ${track.title}`" @click="play" @keyup.enter="play">
			<img v-if="track.cover" :src="track.cover" alt="" loading="lazy" />
			<span class="dj-tile__play" :class="{ 'is-on': isCurrent() }">
				<DjIcon :name="isCurrent() && player.isPlaying ? 'pause' : 'play'" :size="18" />
			</span>
		</div>
		<div class="dj-tracktile__row">
			<div class="dj-tracktile__text" role="button" @click="play">
				<div class="dj-tile__title" :class="{ 'is-current': isCurrent() }" :title="track.title">{{ track.title }}</div>
				<div class="dj-tile__sub">{{ track.artist }}</div>
				<div v-if="sub" class="dj-tile__sub dj-tracktile__why">{{ sub }}</div>
			</div>
			<button class="dj-iconbtn dj-iconbtn--sm" title="More" @click="me.openMenu(track, { recommended: props.recommended })">
				<DjIcon name="more" :size="18" />
			</button>
		</div>
	</div>
</template>

<style>
.dj-tracktile__row {
	display: flex;
	align-items: flex-start;
	gap: 2px;
}
.dj-tracktile__text {
	flex: 1;
	min-width: 0;
	cursor: pointer;
}
.dj-tracktile__row .dj-iconbtn {
	margin-top: 5px;
	flex-shrink: 0;
}
.dj-tile__title.is-current {
	color: var(--accent);
}
.dj-tracktile__why {
	font-size: 11px;
	color: var(--text-tertiary);
}
</style>
