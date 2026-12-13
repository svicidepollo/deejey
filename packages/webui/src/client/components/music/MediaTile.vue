<script setup lang="ts">
/** Album / artist / playlist tile for shelves and grids */
import DjIcon from "@/components/player/DjIcon.vue";
import type { RouteLocationRaw } from "vue-router";

defineProps<{
	to: RouteLocationRaw;
	image?: string;
	title: string;
	sub?: string;
	round?: boolean;
	/** shows a download button on the artwork */
	downloadable?: boolean;
}>();
const emit = defineEmits<{ (e: "download"): void }>();
</script>

<template>
	<router-link :to="to" class="dj-tile" :class="{ 'dj-tile--round': round }">
		<div class="dj-tile__art">
			<img v-if="image" :src="image" alt="" loading="lazy" />
			<button
				v-if="downloadable"
				class="dj-tile__play dj-tile__dl"
				title="Download to library"
				@click.prevent.stop="emit('download')"
			>
				<DjIcon name="download" :size="18" />
			</button>
		</div>
		<div class="dj-tile__title" :title="title">{{ title }}</div>
		<div v-if="sub" class="dj-tile__sub">{{ sub }}</div>
	</router-link>
</template>

<style>
.dj-tile__dl {
	width: 32px;
	height: 32px;
	background: rgba(0, 0, 0, 0.55);
	backdrop-filter: blur(8px);
}
.dj-tile__dl:hover {
	background: var(--accent);
}
</style>
