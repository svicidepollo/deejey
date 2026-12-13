<template>
	<button class="dj-backbtn" title="Back" @click="router.back()">
		<i class="material-icons">chevron_left</i>
	</button>
</template>

<script setup lang="ts">
import router from "@/router";
</script>

<style scoped>
.dj-backbtn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 30px;
	height: 30px;
	margin: 4px 0 8px;
	border-radius: 50%;
	border: 0;
	background: var(--hover-bg);
	color: var(--text-primary);
	cursor: pointer;
}
.dj-backbtn:hover {
	background: var(--nav-active-bg);
}
.dj-backbtn i {
	font-size: 22px;
}
</style>
