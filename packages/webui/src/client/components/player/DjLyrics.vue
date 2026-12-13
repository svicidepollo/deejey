<script setup lang="ts">
import { usePlayerStore } from "@/stores/player";
import { computed, nextTick, onMounted, ref, watch } from "vue";

const props = withDefaults(defineProps<{ variant?: "panel" | "full" }>(), { variant: "panel" });

const player = usePlayerStore();
const scroller = ref<HTMLElement | null>(null);
const lineEls = ref<HTMLElement[]>([]);
let userScrollUntil = 0;
let programmaticScroll = false;

const synced = computed(() => player.lyrics?.synced ?? null);
const plainLines = computed(() => (player.lyrics?.plain ?? "").split(/\r?\n/));
const active = computed(() => player.activeLyricIndex);

const sourceLabel = computed(() => {
	switch (player.lyrics?.source) {
		case "lrc-file":
			return "From .lrc file";
		case "embedded":
			return "Embedded in file";
		case "deezer":
			return "Lyrics from Deezer";
		case "lrclib":
			return "Lyrics from LRCLIB";
		default:
			return "";
	}
});

function onScroll() {
	if (programmaticScroll) return;
	userScrollUntil = Date.now() + 3500;
}

function scrollToActive(smooth = true) {
	const el = lineEls.value[active.value];
	const box = scroller.value;
	if (!el || !box || Date.now() < userScrollUntil) return;
	const target = el.offsetTop - box.clientHeight * (props.variant === "full" ? 0.35 : 0.3);
	programmaticScroll = true;
	box.scrollTo({ top: target, behavior: smooth ? "smooth" : "auto" });
	setTimeout(() => (programmaticScroll = false), 600);
}

watch(active, () => nextTick(() => scrollToActive()));
watch(
	() => player.lyrics,
	() => {
		lineEls.value = [];
		userScrollUntil = 0;
		nextTick(() => scroller.value?.scrollTo({ top: 0 }));
	}
);
onMounted(() => {
	player.loadLyrics();
	nextTick(() => scrollToActive(false));
});

function seekTo(i: number) {
	const line = synced.value?.[i];
	if (!line) return;
	userScrollUntil = 0;
	player.seek(line.t);
	if (!player.isPlaying) player.play();
}
</script>

<template>
	<div ref="scroller" class="dj-lyrics" :class="`dj-lyrics--${variant}`" @scroll.passive="onScroll">
		<div v-if="!player.current" class="dj-lyrics__empty">Play something to see lyrics.</div>
		<div v-else-if="player.lyricsLoading" class="dj-lyrics__empty">
			<span class="dj-spinner"></span>
		</div>
		<template v-else-if="synced?.length">
			<div class="dj-lyrics__spacer-top"></div>
			<p
				v-for="(line, i) in synced"
				:key="i"
				:ref="(el) => (lineEls[i] = el as HTMLElement)"
				class="dj-lyrics__line"
				:class="{
					'is-active': i === active,
					'is-past': i < active,
					'is-gap': !line.text,
				}"
				@click="seekTo(i)"
			>
				<template v-if="line.text">{{ line.text }}</template>
				<span v-else class="dj-lyrics__dots"><i></i><i></i><i></i></span>
			</p>
			<div class="dj-lyrics__source">{{ sourceLabel }}</div>
			<div class="dj-lyrics__spacer-bottom"></div>
		</template>
		<template v-else-if="player.lyrics?.plain">
			<p class="dj-lyrics__notice">These lyrics aren't time-synced.</p>
			<p v-for="(line, i) in plainLines" :key="i" class="dj-lyrics__plain">{{ line || " " }}</p>
			<div class="dj-lyrics__source">{{ sourceLabel }}</div>
		</template>
		<div v-else class="dj-lyrics__empty">No lyrics found for this song.</div>
	</div>
</template>

<style>
.dj-lyrics {
	height: 100%;
	overflow-y: auto;
	padding: 0 24px;
	scrollbar-width: none;
	mask-image: linear-gradient(to bottom, transparent 0, #000 6%, #000 88%, transparent 100%);
}
.dj-lyrics::-webkit-scrollbar {
	display: none;
}
.dj-lyrics__spacer-top {
	height: 24px;
}
.dj-lyrics__spacer-bottom {
	height: 50%;
}
.dj-lyrics__line {
	font-size: 22px;
	line-height: 1.3;
	font-weight: 700;
	letter-spacing: -0.01em;
	margin: 0 0 18px;
	padding: 4px 8px;
	margin-left: -8px;
	border-radius: 10px;
	color: var(--lyric-dim);
	cursor: pointer;
	transform-origin: left center;
	transition: color 0.35s ease, transform 0.35s ease, filter 0.35s ease, opacity 0.35s;
	filter: blur(0.6px);
}
.dj-lyrics__line:hover {
	background: var(--hover-bg);
	filter: none;
}
.dj-lyrics__line.is-past {
	opacity: 0.75;
}
.dj-lyrics__line.is-active {
	color: var(--lyric-active);
	filter: none;
	transform: scale(1.03);
}
.dj-lyrics--full .dj-lyrics__line {
	font-size: clamp(26px, 3.2vw, 42px);
	margin-bottom: 26px;
	--lyric-dim: rgba(255, 255, 255, 0.32);
	--lyric-active: #fff;
}
.dj-lyrics--full {
	padding: 0 4vw 0 2vw;
}
.dj-lyrics__dots {
	display: inline-flex;
	gap: 6px;
}
.dj-lyrics__dots i {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: currentColor;
	opacity: 0.5;
}
.is-active .dj-lyrics__dots i {
	animation: dj-dot 1.2s infinite ease-in-out;
}
.is-active .dj-lyrics__dots i:nth-child(2) {
	animation-delay: 0.2s;
}
.is-active .dj-lyrics__dots i:nth-child(3) {
	animation-delay: 0.4s;
}
@keyframes dj-dot {
	0%,
	100% {
		opacity: 0.3;
		transform: scale(0.8);
	}
	50% {
		opacity: 1;
		transform: scale(1.1);
	}
}
.dj-lyrics__plain {
	margin: 0 0 4px;
	font-size: 17px;
	font-weight: 600;
	line-height: 1.45;
	color: var(--lyric-active);
}
.dj-lyrics--full .dj-lyrics__plain {
	font-size: 24px;
	color: rgba(255, 255, 255, 0.85);
}
.dj-lyrics__notice {
	margin: 20px 0 16px;
	font-size: 12px;
	color: var(--text-tertiary);
}
.dj-lyrics--full .dj-lyrics__notice,
.dj-lyrics--full .dj-lyrics__source {
	color: rgba(255, 255, 255, 0.45);
}
.dj-lyrics__source {
	margin-top: 24px;
	font-size: 11px;
	color: var(--text-tertiary);
}
.dj-lyrics__empty {
	height: 100%;
	display: flex;
	align-items: center;
	justify-content: center;
	color: var(--text-tertiary);
	font-size: 14px;
	text-align: center;
	padding: 20px;
}
.dj-lyrics--full .dj-lyrics__empty {
	color: rgba(255, 255, 255, 0.55);
	font-size: 18px;
}
.dj-spinner {
	width: 22px;
	height: 22px;
	border: 2.5px solid var(--text-tertiary);
	border-top-color: transparent;
	border-radius: 50%;
	animation: dj-spin 0.8s linear infinite;
	display: inline-block;
}
@keyframes dj-spin {
	to {
		transform: rotate(360deg);
	}
}
</style>
