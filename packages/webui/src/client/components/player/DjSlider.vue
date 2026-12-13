<script setup lang="ts">
import { computed, ref } from "vue";

const props = withDefaults(
	defineProps<{ value: number; max?: number; step?: number; label?: string; thin?: boolean }>(),
	{ max: 1, step: 0.001, label: "", thin: false }
);
const emit = defineEmits<{ (e: "input", v: number): void; (e: "change", v: number): void }>();

const dragging = ref(false);
const dragValue = ref(0);
const shown = computed(() => (dragging.value ? dragValue.value : props.value));
const pct = computed(() => (props.max ? Math.min(100, Math.max(0, (shown.value / props.max) * 100)) : 0));

function onInput(e: Event) {
	dragging.value = true;
	dragValue.value = Number((e.target as HTMLInputElement).value);
	emit("input", dragValue.value);
}
function onChange(e: Event) {
	const v = Number((e.target as HTMLInputElement).value);
	dragging.value = false;
	emit("change", v);
}
</script>

<template>
	<input
		class="dj-slider"
		:class="{ 'dj-slider--thin': thin }"
		type="range"
		min="0"
		:max="max"
		:step="step"
		:value="shown"
		:aria-label="label"
		:style="{ '--pct': pct + '%' }"
		@input="onInput"
		@change="onChange"
	/>
</template>

<style>
.dj-slider {
	-webkit-appearance: none;
	appearance: none;
	width: 100%;
	height: 14px;
	background: transparent;
	cursor: pointer;
	margin: 0;
	padding: 0;
	min-height: 0 !important;
	line-height: normal !important;
}
.dj-slider::-webkit-slider-runnable-track {
	height: 4px;
	border-radius: 2px;
	background: linear-gradient(
		to right,
		var(--slider-fill) 0%,
		var(--slider-fill) var(--pct),
		var(--slider-track) var(--pct)
	);
}
.dj-slider::-moz-range-track {
	height: 4px;
	border-radius: 2px;
	background: var(--slider-track);
}
.dj-slider::-moz-range-progress {
	height: 4px;
	border-radius: 2px;
	background: var(--slider-fill);
}
.dj-slider::-webkit-slider-thumb {
	-webkit-appearance: none;
	width: 12px;
	height: 12px;
	margin-top: -4px;
	border-radius: 50%;
	background: #fff;
	box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.2), 0 1px 3px rgba(0, 0, 0, 0.35);
	opacity: 0;
	transition: opacity 0.15s;
}
.dj-slider::-moz-range-thumb {
	width: 12px;
	height: 12px;
	border: 0;
	border-radius: 50%;
	background: #fff;
	opacity: 0;
}
.dj-slider:hover::-webkit-slider-thumb,
.dj-slider:active::-webkit-slider-thumb {
	opacity: 1;
}
.dj-slider:hover::-moz-range-thumb {
	opacity: 1;
}
.dj-slider--thin::-webkit-slider-runnable-track {
	height: 3px;
}
.dj-slider--thin::-webkit-slider-thumb {
	margin-top: -4.5px;
}
.dj-slider:focus {
	outline: none;
}
</style>
