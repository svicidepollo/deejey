<script setup lang="ts">
import { pinia } from "@/stores";
import { useAppInfoStore } from "@/stores/appInfo";
import { useTheme } from "@/use/theme";
import { computed } from "vue";

const { THEMES, currentTheme } = useTheme();
const appInfoStore = useAppInfoStore(pinia);

const hasSlimSidebar = computed(() => appInfoStore.hasSlimSidebar);
</script>

<template>
	<div
		class="flex items-center gap-2 pt-1"
		:class="{ 'h-auto flex-col': hasSlimSidebar }"
		aria-label="theme selector"
		role="link"
	>
		<span class="mr-auto text-[11px] font-semibold" style="color: var(--text-tertiary)">Appearance</span>
		<div
			v-for="theme of THEMES"
			:key="theme"
			:title="theme"
			class="size-4 cursor-pointer rounded-full border border-solid transition-shadow"
			style="border-color: var(--hairline)"
			:class="{
				'bg-white': theme === 'light',
				'bg-[#1c1c1e]': theme === 'dark',
				'bg-[#460eaf]': theme === 'purple',
			}"
			:style="currentTheme === theme ? 'box-shadow: 0 0 0 2px var(--accent)' : ''"
			@click="currentTheme = theme"
		/>
	</div>
</template>
