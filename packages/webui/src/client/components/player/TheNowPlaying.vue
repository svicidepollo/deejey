<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import DjLyrics from "@/components/player/DjLyrics.vue";
import DjSlider from "@/components/player/DjSlider.vue";
import { useMeStore } from "@/stores/me";
import { usePlayerStore } from "@/stores/player";
import { formatTime } from "@/utils/format";
import { computed, onBeforeUnmount, ref } from "vue";

const player = usePlayerStore();
const me = useMeStore();
const cur = computed(() => player.current);
const bg = computed(() => cur.value?.coverLarge ?? cur.value?.cover ?? "");

// Phones and portrait tablets show the lyrics in place of the artwork; wider screens beside it.
const phoneQuery = window.matchMedia("(max-width: 900px)");
const isPhone = ref(phoneQuery.matches);
const onPhoneChange = (e: MediaQueryListEvent) => (isPhone.value = e.matches);
phoneQuery.addEventListener("change", onPhoneChange);
onBeforeUnmount(() => phoneQuery.removeEventListener("change", onPhoneChange));

// remembered separately: side-by-side lyrics default on, phone lyrics default off
const wideLyrics = ref(localStorage.getItem("deejey-np-lyrics") !== "false");
const phoneLyrics = ref(localStorage.getItem("deejey-np-lyrics-phone") === "true");
const showLyrics = computed(() => (isPhone.value ? phoneLyrics.value : wideLyrics.value));

function toggleLyrics() {
	if (isPhone.value) {
		phoneLyrics.value = !phoneLyrics.value;
		localStorage.setItem("deejey-np-lyrics-phone", String(phoneLyrics.value));
	} else {
		wideLyrics.value = !wideLyrics.value;
		localStorage.setItem("deejey-np-lyrics", String(wideLyrics.value));
	}
}
function openQueue() {
	player.openNowPlaying(false);
	if (player.sidePanel !== "queue") player.toggleSidePanel("queue");
}
</script>

<template>
	<Transition name="dj-np">
		<div v-if="player.nowPlayingOpen && cur" class="dj-np" role="dialog" aria-label="Now Playing">
			<div class="dj-np__bg">
				<div class="dj-np__blob dj-np__blob--a" :style="{ backgroundImage: `url('${bg}')` }"></div>
				<div class="dj-np__blob dj-np__blob--b" :style="{ backgroundImage: `url('${bg}')` }"></div>
				<div class="dj-np__shade"></div>
			</div>

			<button class="dj-np__close" title="Close (Esc)" @click="player.openNowPlaying(false)">
				<DjIcon name="chevronDown" :size="26" />
			</button>

			<div class="dj-np__layout" :class="{ 'no-lyrics': !showLyrics || isPhone }">
				<section class="dj-np__left" :class="{ 'is-lyrics': isPhone && showLyrics }">
					<!-- phone + lyrics: a compact song row, then the lyrics where the artwork was -->
					<template v-if="isPhone && showLyrics">
						<div class="dj-np__head">
							<button class="dj-np__thumb" title="Show artwork" @click="toggleLyrics">
								<DjArtwork :src="cur.cover ?? cur.coverLarge" radius="6px" :lazy="false" />
							</button>
							<div class="dj-np__text">
								<h2 class="truncate">{{ cur.title }}</h2>
								<p class="truncate">{{ cur.artist }}</p>
							</div>
							<button
								class="dj-npbtn dj-npbtn--sm"
								:class="{ on: me.isLoved(cur.key) }"
								:title="me.isLoved(cur.key) ? 'Remove from Loved Songs' : 'Love'"
								@click="me.toggleLove(cur)"
							>
								<i class="material-icons" style="font-size: 22px">{{ me.isLoved(cur.key) ? "favorite" : "favorite_border" }}</i>
							</button>
						</div>
						<div class="dj-np__mlyrics">
							<DjLyrics variant="full" />
						</div>
					</template>
					<DjArtwork
						v-else
						:src="cur.coverLarge ?? cur.cover"
						radius="12px"
						:lazy="false"
						class="dj-np__art"
						:class="{ 'is-paused': !player.isPlaying }"
					/>
					<div v-if="!(isPhone && showLyrics)" class="dj-np__info">
						<div class="dj-np__text">
							<h2 class="truncate">{{ cur.title }}</h2>
							<p class="truncate">{{ cur.artist }}<template v-if="cur.album"> — {{ cur.album }}</template></p>
						</div>
						<span v-if="cur.kind === 'preview'" class="dj-pill">Preview</span>
						<span v-else-if="cur.lossless" class="dj-pill dj-pill--ghost dj-np__lossless">Lossless</span>
					</div>
					<div class="dj-np__scrub">
						<DjSlider
							:value="player.currentTime"
							:max="player.duration || 1"
							:step="0.1"
							label="Seek"
							@change="player.seek($event)"
						/>
						<div class="dj-np__times">
							<span>{{ formatTime(player.currentTime) }}</span>
							<span>-{{ formatTime(Math.max(0, player.duration - player.currentTime)) }}</span>
						</div>
					</div>
					<div class="dj-np__controls">
						<button class="dj-npbtn dj-npbtn--sm" :class="{ on: player.shuffle }" @click="player.toggleShuffle()">
							<DjIcon name="shuffle" :size="20" />
						</button>
						<button class="dj-npbtn" @click="player.previous()"><DjIcon name="prev" :size="34" /></button>
						<button class="dj-npbtn dj-npbtn--xl" @click="player.toggle()">
							<DjIcon :name="player.isPlaying ? 'pause' : 'play'" :size="46" />
						</button>
						<button class="dj-npbtn" :disabled="!player.hasNext" @click="player.next()">
							<DjIcon name="next" :size="34" />
						</button>
						<button
							class="dj-npbtn dj-npbtn--sm"
							:class="{ on: player.repeat !== 'off' }"
							@click="player.cycleRepeat()"
						>
							<DjIcon :name="player.repeat === 'one' ? 'repeat1' : 'repeat'" :size="20" />
						</button>
					</div>
					<div class="dj-np__volume">
						<DjIcon name="volumeLow" :size="16" />
						<DjSlider :value="player.volume" label="Volume" @input="player.setVolume($event)" @change="player.setVolume($event)" />
						<DjIcon name="volume" :size="16" />
					</div>
					<div class="dj-np__extras">
						<button
							class="dj-npbtn dj-npbtn--sm"
							:class="{ on: me.isLoved(cur.key) }"
							:title="me.isLoved(cur.key) ? 'Remove from Loved Songs' : 'Love'"
							@click="me.toggleLove(cur)"
						>
							<i class="material-icons" style="font-size: 21px">{{ me.isLoved(cur.key) ? "favorite" : "favorite_border" }}</i>
						</button>
						<button class="dj-npbtn dj-npbtn--sm" title="Add to Playlist" @click="me.openPicker([cur])">
							<i class="material-icons" style="font-size: 22px">playlist_add</i>
						</button>
						<button class="dj-npbtn dj-npbtn--sm" title="Playing Next" @click="openQueue">
							<DjIcon name="queue" :size="20" />
						</button>
						<button class="dj-npbtn dj-npbtn--sm" title="More" @click="me.openMenu(cur)">
							<DjIcon name="more" :size="20" />
						</button>
						<button class="dj-npbtn dj-npbtn--sm" :class="{ on: showLyrics }" title="Lyrics" @click="toggleLyrics">
							<DjIcon name="lyrics" :size="20" />
						</button>
						<button class="dj-npbtn dj-npbtn--sm" title="Equalizer" @click="player.eqOpen = true">
							<DjIcon name="eq" :size="20" />
						</button>
					</div>
				</section>

				<section v-if="showLyrics && !isPhone" class="dj-np__right">
					<DjLyrics variant="full" />
				</section>
			</div>
		</div>
	</Transition>
</template>

<style>
.dj-np {
	position: fixed;
	inset: 0;
	z-index: 60;
	color: #fff;
	overflow: hidden;
	background: #111;
}
.dj-np-enter-active,
.dj-np-leave-active {
	transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.3s;
}
.dj-np-enter-from,
.dj-np-leave-to {
	transform: translateY(100%);
	opacity: 0.6;
}
.dj-np__bg {
	position: absolute;
	inset: 0;
	overflow: hidden;
}
.dj-np__blob {
	position: absolute;
	width: 150vmax;
	height: 150vmax;
	background-size: cover;
	background-position: center;
	filter: blur(90px) saturate(1.6) brightness(0.8);
	opacity: 0.9;
}
.dj-np__blob--a {
	top: -50vmax;
	left: -40vmax;
	animation: dj-drift-a 38s ease-in-out infinite alternate;
}
.dj-np__blob--b {
	bottom: -60vmax;
	right: -50vmax;
	transform: rotate(180deg);
	animation: dj-drift-b 46s ease-in-out infinite alternate;
	opacity: 0.7;
}
@keyframes dj-drift-a {
	to {
		transform: translate(18vmax, 10vmax) rotate(40deg) scale(1.1);
	}
}
@keyframes dj-drift-b {
	to {
		transform: translate(-16vmax, -12vmax) rotate(140deg) scale(1.15);
	}
}
.dj-np__shade {
	position: absolute;
	inset: 0;
	background: rgba(0, 0, 0, 0.32);
}
.dj-np__close {
	position: absolute;
	top: 18px;
	left: 50%;
	transform: translateX(-50%);
	z-index: 2;
	width: 54px;
	height: 30px;
	border-radius: 15px;
	border: 0;
	color: rgba(255, 255, 255, 0.8);
	background: rgba(255, 255, 255, 0.12);
	cursor: pointer;
	display: flex;
	align-items: center;
	justify-content: center;
}
.dj-np__close:hover {
	background: rgba(255, 255, 255, 0.22);
}
.dj-np__layout {
	position: relative;
	z-index: 1;
	height: 100%;
	display: grid;
	grid-template-columns: minmax(320px, 1fr) minmax(320px, 1.1fr);
	gap: 4vw;
	align-items: center;
	padding: 60px 5vw 40px;
}
.dj-np__layout.no-lyrics {
	grid-template-columns: 1fr;
	justify-items: center;
}
.dj-np__left {
	width: 100%;
	max-width: min(520px, 62vh);
	justify-self: end;
	display: flex;
	flex-direction: column;
	gap: 18px;
}
.no-lyrics .dj-np__left {
	justify-self: center;
}
.dj-np__art {
	width: 100%;
	box-shadow: 0 30px 60px rgba(0, 0, 0, 0.45) !important;
	transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.dj-np__art.is-paused {
	transform: scale(0.86);
}
.dj-np__info {
	display: flex;
	align-items: center;
	gap: 12px;
}
.dj-np__text {
	flex: 1;
	min-width: 0;
}
.dj-np__text h2 {
	margin: 0;
	font-size: 22px;
	font-weight: 700;
}
.dj-np__text p {
	margin: 2px 0 0;
	font-size: 18px;
	color: rgba(255, 255, 255, 0.65);
}
.dj-np__lossless {
	color: rgba(255, 255, 255, 0.75) !important;
	border-color: rgba(255, 255, 255, 0.5) !important;
}
.dj-np__scrub {
	--slider-fill: rgba(255, 255, 255, 0.85);
	--slider-track: rgba(255, 255, 255, 0.25);
}
.dj-np__scrub .dj-slider::-webkit-slider-runnable-track {
	height: 6px;
	border-radius: 3px;
}
.dj-np__scrub .dj-slider::-webkit-slider-thumb {
	margin-top: -3px;
}
.dj-np__times {
	display: flex;
	justify-content: space-between;
	font-size: 12px;
	color: rgba(255, 255, 255, 0.55);
	font-variant-numeric: tabular-nums;
	margin-top: 4px;
}
.dj-np__controls {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0 8px;
}
.dj-npbtn {
	border: 0;
	background: transparent;
	color: #fff;
	cursor: pointer;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 8px;
	border-radius: 50%;
	transition: transform 0.12s, background 0.15s, opacity 0.15s;
}
.dj-npbtn:hover:not(:disabled) {
	background: rgba(255, 255, 255, 0.1);
}
.dj-npbtn:active:not(:disabled) {
	transform: scale(0.9);
}
.dj-npbtn:disabled {
	opacity: 0.35;
}
.dj-npbtn--sm {
	color: rgba(255, 255, 255, 0.55);
}
.dj-npbtn--sm.on {
	color: #fff;
}
.dj-npbtn--xl {
	padding: 6px;
}
.dj-np__volume {
	display: flex;
	align-items: center;
	gap: 10px;
	color: rgba(255, 255, 255, 0.6);
	--slider-fill: rgba(255, 255, 255, 0.85);
	--slider-track: rgba(255, 255, 255, 0.25);
}
.dj-np__extras {
	display: flex;
	justify-content: center;
	gap: 24px;
}
.dj-np__right {
	height: 100%;
	max-height: calc(100vh - 100px);
	min-height: 0;
}
@media (max-width: 900px) {
	.dj-np__layout {
		grid-template-columns: 1fr;
		padding: 70px 24px 24px;
		overflow-y: auto;
	}
	.dj-np__left {
		justify-self: center;
	}
	.dj-np__right {
		height: 60vh;
	}
}
/* phones and portrait tablets: one column that fits the screen, lyrics replace the artwork */
@media (max-width: 900px) {
	.dj-np {
		height: 100dvh;
	}
	.dj-np__close {
		top: calc(10px + env(safe-area-inset-top, 0px));
	}
	/* one full-height column: artwork (or lyrics) grows, controls stay at the bottom */
	.dj-np__layout {
		display: flex;
		flex-direction: column;
		padding: calc(52px + env(safe-area-inset-top, 0px)) 22px calc(20px + env(safe-area-inset-bottom, 0px));
		overflow: hidden;
	}
	.dj-np__left {
		flex: 1;
		min-height: 0;
		max-width: min(420px, 100%);
		margin: 0 auto;
		gap: 14px;
		justify-content: flex-end;
		overflow-y: auto;
		scrollbar-width: none;
	}
	.dj-np__left.is-lyrics {
		justify-content: flex-start;
		overflow: hidden;
	}
	.dj-np__head {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-shrink: 0;
	}
	.dj-np__thumb {
		width: 52px;
		height: 52px;
		flex-shrink: 0;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
		border-radius: 6px;
		box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
	}
	.dj-np__thumb .dj-art {
		width: 52px !important;
		height: 52px !important;
	}
	.dj-np__head .dj-np__text h2 {
		font-size: 17px;
	}
	.dj-np__head .dj-np__text p {
		font-size: 14px;
	}
	.dj-np__mlyrics {
		flex: 1;
		min-height: 0;
		margin: 0 -22px;
	}
	.dj-np__mlyrics .dj-lyrics--full {
		padding: 0 22px;
	}
	.dj-np__mlyrics .dj-lyrics--full .dj-lyrics__line {
		font-size: 25px;
		margin-bottom: 20px;
	}
	.dj-np__mlyrics .dj-lyrics--full .dj-lyrics__plain {
		font-size: 20px;
	}
	.dj-np__left > *:not(.dj-np__mlyrics) {
		flex-shrink: 0;
	}
	.dj-np__art {
		width: min(100%, 46vh);
		align-self: center;
	}
	.dj-np__text h2 {
		font-size: 20px;
	}
	.dj-np__text p {
		font-size: 15px;
	}
	/* phones control volume with their own buttons (and iOS ignores page volume) */
	.dj-np__volume {
		display: none;
	}
	.dj-np__extras {
		gap: 10px;
		justify-content: space-between;
	}
	.dj-np__right {
		height: 55vh;
	}
}
/* tablets and narrow desktop windows keep the volume slider */
@media (min-width: 768px) and (max-width: 900px) and (hover: hover) {
	.dj-np__volume {
		display: flex;
	}
}
</style>
