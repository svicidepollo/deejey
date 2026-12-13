<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";
import DjLyrics from "@/components/player/DjLyrics.vue";
import { usePlayerStore } from "@/stores/player";
import { formatTime } from "@/utils/format";

const player = usePlayerStore();
</script>

<template>
	<aside v-if="player.sidePanel" class="dj-side" :aria-label="player.sidePanel">
		<div class="dj-side__tabs">
			<div class="dj-segmented">
				<button :class="{ 'is-on': player.sidePanel === 'queue' }" @click="player.sidePanel = 'queue'">
					Playing Next
				</button>
				<button :class="{ 'is-on': player.sidePanel === 'lyrics' }" @click="player.toggleSidePanel('lyrics')">
					Lyrics
				</button>
			</div>
			<button class="dj-iconbtn dj-iconbtn--sm" title="Close" @click="player.sidePanel = null">
				<DjIcon name="close" :size="16" />
			</button>
		</div>

		<DjLyrics v-if="player.sidePanel === 'lyrics'" class="dj-side__body" variant="panel" />

		<div v-else class="dj-side__body dj-queue">
			<template v-if="player.current">
				<div class="dj-queue__head">
					<span>Now Playing</span>
				</div>
				<div class="dj-queue__row is-current">
					<DjArtwork :src="player.current.cover" radius="4px" class="dj-queue__art" />
					<div class="dj-queue__meta">
						<div class="truncate dj-queue__title">{{ player.current.title }}</div>
						<div class="truncate dj-queue__artist">{{ player.current.artist }}</div>
					</div>
				</div>
			</template>

			<div class="dj-queue__head">
				<span>Playing Next</span>
				<div class="flex items-center gap-1">
					<button
						class="dj-chip"
						:class="{ 'is-on': player.shuffle }"
						title="Shuffle"
						@click="player.toggleShuffle()"
					>
						<DjIcon name="shuffle" :size="14" />
					</button>
					<button
						class="dj-chip"
						:class="{ 'is-on': player.repeat !== 'off' }"
						title="Repeat"
						@click="player.cycleRepeat()"
					>
						<DjIcon :name="player.repeat === 'one' ? 'repeat1' : 'repeat'" :size="14" />
					</button>
					<button v-if="player.upNext.length" class="dj-textbtn" @click="player.clearUpNext()">
						Clear
					</button>
				</div>
			</div>

			<p v-if="!player.upNext.length" class="dj-queue__empty">Nothing queued.</p>
			<div
				v-for="(t, i) in player.upNext"
				:key="t.key + ':' + i"
				class="dj-queue__row"
				@dblclick="player.jumpTo(player.index + 1 + i)"
			>
				<button class="dj-queue__play" title="Play" @click="player.jumpTo(player.index + 1 + i)">
					<DjArtwork :src="t.cover" radius="4px" class="dj-queue__art" />
					<span class="dj-queue__play-icon"><DjIcon name="play" :size="16" /></span>
				</button>
				<div class="dj-queue__meta">
					<div class="truncate dj-queue__title">
						{{ t.title }}
						<span v-if="t.kind === 'preview'" class="dj-pill" style="margin-left: 4px">Preview</span>
					</div>
					<div class="truncate dj-queue__artist">{{ t.artist }}</div>
				</div>
				<span class="dj-queue__dur">{{ formatTime(t.duration) }}</span>
				<div class="dj-queue__actions">
					<button
						class="dj-iconbtn dj-iconbtn--sm"
						title="Move up"
						:disabled="i === 0"
						@click="player.moveInQueue(player.index + 1 + i, player.index + i)"
					>
						<DjIcon name="up" :size="16" />
					</button>
					<button
						class="dj-iconbtn dj-iconbtn--sm"
						title="Remove"
						@click="player.removeFromQueue(player.index + 1 + i)"
					>
						<DjIcon name="close" :size="14" />
					</button>
				</div>
			</div>
		</div>
	</aside>
</template>

<style>
.dj-side {
	width: 340px;
	flex-shrink: 0;
	display: flex;
	flex-direction: column;
	background: var(--sidepanel-bg);
	border-left: 1px solid var(--hairline);
	min-height: 0;
}
.dj-side__tabs {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 12px 8px 16px;
}
.dj-side__body {
	flex: 1;
	min-height: 0;
}
.dj-segmented {
	flex: 1;
	display: flex;
	padding: 2px;
	border-radius: 8px;
	background: var(--segmented-bg);
}
.dj-segmented button {
	flex: 1;
	border: 0;
	background: transparent;
	color: var(--text-primary);
	font: inherit;
	font-size: 12px;
	font-weight: 500;
	padding: 4px 10px;
	border-radius: 6px;
	cursor: pointer;
}
.dj-segmented button.is-on {
	background: var(--segmented-on);
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
}
.dj-queue {
	overflow-y: auto;
	padding: 0 8px 24px;
}
.dj-queue__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-size: 13px;
	font-weight: 700;
	padding: 14px 8px 6px;
	color: var(--text-primary);
}
.dj-queue__empty {
	padding: 8px;
	font-size: 13px;
	color: var(--text-tertiary);
}
.dj-queue__row {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 6px 8px;
	border-radius: 8px;
}
.dj-queue__row:hover {
	background: var(--hover-bg);
}
.dj-queue__art {
	width: 40px;
	height: 40px;
}
.dj-queue__play {
	position: relative;
	padding: 0;
	border: 0;
	background: none;
	cursor: pointer;
}
.dj-queue__play-icon {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	color: #fff;
	background: rgba(0, 0, 0, 0.45);
	border-radius: 4px;
	opacity: 0;
}
.dj-queue__row:hover .dj-queue__play-icon {
	opacity: 1;
}
.dj-queue__meta {
	flex: 1;
	min-width: 0;
}
.dj-queue__title {
	font-size: 13px;
	color: var(--text-primary);
}
.dj-queue__artist {
	font-size: 12px;
	color: var(--text-secondary);
}
.dj-queue__dur {
	font-size: 12px;
	color: var(--text-tertiary);
	font-variant-numeric: tabular-nums;
}
.dj-queue__actions {
	display: none;
}
.dj-queue__row:hover .dj-queue__actions {
	display: flex;
}
.dj-queue__row:hover .dj-queue__dur {
	display: none;
}
.dj-chip {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 26px;
	height: 22px;
	border-radius: 6px;
	border: 0;
	background: var(--segmented-bg);
	color: var(--text-secondary);
	cursor: pointer;
}
.dj-chip.is-on {
	background: var(--accent);
	color: #fff;
}
.dj-textbtn {
	border: 0;
	background: none;
	color: var(--accent);
	font: inherit;
	font-size: 12px;
	font-weight: 600;
	cursor: pointer;
	padding: 2px 6px;
}
@media (max-width: 1100px) {
	.dj-side {
		position: absolute;
		right: 0;
		top: 0;
		bottom: 0;
		z-index: 15;
		box-shadow: -10px 0 30px rgba(0, 0, 0, 0.25);
	}
}
</style>
