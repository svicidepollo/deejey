<template>
	<i
		class="material-icons preview_controls absolute right-0 top-0 !flex h-full w-full items-center justify-center rounded bg-black bg-opacity-50 text-center text-white opacity-0 transition-opacity duration-200 ease-in-out hover:opacity-100"
		:title="t('globals.play_hint').toString()"
	>
		play_arrow
	</i>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

const { t } = useI18n();
</script>
