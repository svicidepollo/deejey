<script setup lang="ts">
import { useTheme } from "@/use/theme";

const { THEMES, currentTheme } = useTheme();
</script>

<template>
	<div
		class="dj-theme flex items-center gap-2 pt-1"
		aria-label="theme selector"
		role="link"
	>
		<span class="dj-theme-label mr-auto text-[11px] font-semibold" style="color: var(--text-tertiary)">Appearance</span>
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
