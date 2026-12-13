<script setup lang="ts">
import { computed, useAttrs } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();

interface Props {
	cover: string;
	isRounded?: boolean;
	isCircle?: boolean;
	link: string;
}

defineProps<Props>();
defineOptions({ inheritAttrs: false });

// class/style size the container; everything else (the @click that queues a
// download) belongs to the download button only.
const attrs = useAttrs();
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }) as Record<string, any>);
const buttonAttrs = computed(() => {
	const { class: _c, style: _s, ...rest } = attrs;
	return rest;
});
</script>

<template>
	<!--
		Deejey: clicking the artwork opens the item (the parent's router-link).
		Downloading is a small button in the corner instead of covering the whole
		picture, so a click on an artist no longer queues their entire discography.
	-->
	<div class="cover-container group relative" v-bind="rootAttrs">
		<img
			aria-hidden="true"
			class="coverart block w-full opacity-100"
			:class="{ rounded: isRounded, 'rounded-full': isCircle }"
			:src="cover"
			loading="lazy"
		/>

		<button
			type="button"
			:aria-label="t('globals.download_hint')"
			:title="t('globals.download_hint')"
			:data-link="link"
			class="download_overlay"
			:class="{ 'download_overlay--circle': isCircle }"
			v-bind="buttonAttrs"
		>
			<i class="material-icons">get_app</i>
		</button>
	</div>
</template>

<style scoped>
.cover-container {
	width: 156px;
	height: 156px;
	margin: 0px auto 10px;
}
.cover-container .coverart {
	backface-visibility: hidden;
	transition: filter 0.2s ease;
	height: auto;
}
.cover-container:hover .coverart {
	filter: brightness(0.85);
}
.download_overlay {
	position: absolute;
	right: 8px;
	bottom: 8px;
	width: 34px;
	height: 34px;
	display: flex;
	align-items: center;
	justify-content: center;
	border: 0;
	border-radius: 50%;
	background: var(--accent, #fa2d48);
	color: #fff;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
	opacity: 0;
	transform: scale(0.9);
	transition:
		opacity 0.15s ease,
		transform 0.15s ease;
	cursor: pointer;
}
.download_overlay--circle {
	right: 14px;
	bottom: 14px;
}
.download_overlay i {
	font-size: 20px;
}
.cover-container:hover .download_overlay,
.download_overlay:focus-visible {
	opacity: 1;
	transform: scale(1);
}
.download_overlay:hover {
	transform: scale(1.08);
}
@media (hover: none) {
	.download_overlay {
		opacity: 1;
		transform: scale(1);
	}
}
</style>
