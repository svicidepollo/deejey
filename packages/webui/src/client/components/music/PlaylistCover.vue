<script setup lang="ts">
/** Playlist artwork: a 2×2 mosaic of its covers (or one cover / a placeholder) */
withDefaults(defineProps<{ covers: string[]; size?: number | string; icon?: string; gradient?: string }>(), {
	size: "100%",
	icon: "queue_music",
});
</script>

<template>
	<div
		class="dj-plcover"
		:style="{
			width: typeof size === 'number' ? `${size}px` : size,
			height: typeof size === 'number' ? `${size}px` : undefined,
			background: gradient,
		}"
	>
		<template v-if="!gradient && covers.length >= 4">
			<img v-for="c in covers.slice(0, 4)" :key="c" :src="c" alt="" loading="lazy" />
		</template>
		<img v-else-if="!gradient && covers.length" :src="covers[0]" alt="" class="is-single" loading="lazy" />
		<i v-else class="material-icons">{{ icon }}</i>
	</div>
</template>

<style>
.dj-plcover {
	aspect-ratio: 1;
	border-radius: var(--radius-art);
	overflow: hidden;
	display: grid;
	grid-template-columns: 1fr 1fr;
	background: linear-gradient(135deg, var(--art-placeholder), var(--art-placeholder-2));
	flex-shrink: 0;
	place-items: center;
	box-shadow: var(--art-shadow);
	container-type: inline-size;
}
.dj-plcover img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	display: block;
}
.dj-plcover img.is-single {
	grid-column: 1 / -1;
	grid-row: 1 / -1;
}
.dj-plcover i {
	grid-column: 1 / -1;
	grid-row: 1 / -1;
	color: rgba(255, 255, 255, 0.85);
	font-size: 42cqw;
}
</style>
