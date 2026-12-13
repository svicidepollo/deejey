<script setup lang="ts">
import DjArtwork from "@/components/player/DjArtwork.vue";
import DjIcon from "@/components/player/DjIcon.vue";

defineProps<{
	title: string;
	subtitle?: string;
	cover?: string | null;
	to?: any;
	round?: boolean;
	badge?: string;
}>();
const emit = defineEmits<{ (e: "play"): void }>();
</script>

<template>
	<div class="dj-card" :class="{ 'dj-card--round': round }">
		<router-link :to="to ?? ''" class="dj-card__art-link">
			<DjArtwork :src="cover" :round="round" radius="8px" class="dj-card__art" />
			<button v-if="!round" class="dj-card__play" title="Play" @click.prevent.stop="emit('play')">
				<DjIcon name="play" :size="18" />
			</button>
		</router-link>
		<router-link :to="to ?? ''" class="dj-card__title truncate" :title="title">
			{{ title }}
		</router-link>
		<div v-if="subtitle || badge" class="dj-card__sub truncate">
			<span v-if="badge" class="dj-card__badge">{{ badge }}</span>{{ subtitle }}
		</div>
	</div>
</template>

<style>
.dj-card {
	min-width: 0;
}
.dj-card__art-link {
	display: block;
	position: relative;
}
.dj-card__art {
	width: 100%;
	transition: filter 0.2s;
}
.dj-card__art-link:hover .dj-card__art {
	filter: brightness(0.8);
}
.dj-card__play {
	position: absolute;
	left: 10px;
	bottom: 10px;
	width: 34px;
	height: 34px;
	border-radius: 50%;
	border: 0;
	background: var(--accent);
	color: #fff;
	display: flex;
	align-items: center;
	justify-content: center;
	cursor: pointer;
	opacity: 0;
	transform: translateY(4px);
	transition: opacity 0.15s, transform 0.15s;
	box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}
.dj-card__art-link:hover .dj-card__play {
	opacity: 1;
	transform: translateY(0);
}
/* no hover on touch screens: keep the play button visible */
@media (hover: none) {
	.dj-card__play {
		opacity: 1;
		transform: none;
		left: auto;
		right: 8px;
		bottom: 8px;
	}
}
.dj-card__title {
	display: block;
	margin-top: 8px;
	font-size: 13px;
	font-weight: 500;
	color: var(--text-primary) !important;
	text-decoration: none;
}
.dj-card--round .dj-card__title {
	text-align: center;
}
.dj-card__sub {
	font-size: 12.5px;
	color: var(--text-secondary);
	margin-top: 1px;
}
.dj-card__badge {
	display: inline-block;
	font-size: 9px;
	font-weight: 700;
	text-transform: uppercase;
	color: var(--text-secondary);
	border: 1px solid var(--text-tertiary);
	border-radius: 3px;
	padding: 0 3px;
	margin-right: 5px;
	vertical-align: 1px;
}
.dj-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
	gap: 26px 20px;
}
</style>
