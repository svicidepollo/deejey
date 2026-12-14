<script setup lang="ts">
import DjIcon from "@/components/player/DjIcon.vue";
import { ref, watch } from "vue";

const props = withDefaults(
	defineProps<{ src?: string | null; alt?: string; radius?: string; round?: boolean; lazy?: boolean }>(),
	{ radius: "6px", round: false, lazy: true }
);

const failed = ref(false);
watch(
	() => props.src,
	() => (failed.value = false)
);
</script>

<template>
	<div class="dj-art" :style="{ borderRadius: round ? '50%' : radius }">
		<img
			v-if="src && !failed"
			:src="src"
			:alt="alt ?? ''"
			:loading="lazy ? 'lazy' : 'eager'"
			decoding="async"
			draggable="false"
			@error="failed = true"
		/>
		<div v-else class="dj-art__placeholder"><DjIcon name="note" size="40%" /></div>
		<slot />
	</div>
</template>

<style scoped>
.dj-art {
	position: relative;
	overflow: hidden;
	aspect-ratio: 1 / 1;
	background: var(--art-placeholder);
	box-shadow: var(--art-shadow);
	flex-shrink: 0;
}
.dj-art img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	display: block;
}
.dj-art__placeholder {
	width: 100%;
	height: 100%;
	display: flex;
	align-items: center;
	justify-content: center;
	color: var(--text-tertiary);
	background: linear-gradient(135deg, var(--art-placeholder), var(--art-placeholder-2));
}
</style>
