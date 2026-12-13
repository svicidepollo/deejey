<script setup lang="ts">
import { closeDialog, dialogState } from "@/stores/dialog";
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

const cancelBtn = ref<HTMLButtonElement | null>(null);

watch(
	() => dialogState.open,
	async (open) => {
		if (open) {
			await nextTick();
			cancelBtn.value?.focus(); // safe default for destructive actions
		}
	}
);

function onKey(e: KeyboardEvent) {
	if (!dialogState.open) return;
	if (e.key === "Escape") {
		e.stopImmediatePropagation();
		closeDialog(false);
	}
}
onMounted(() => window.addEventListener("keydown", onKey, true));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey, true));
</script>

<template>
	<Transition name="dj-fade">
		<div v-if="dialogState.open" class="dj-dialog" role="alertdialog" aria-modal="true" @click.self="closeDialog(false)">
			<div class="dj-dialog__card">
				<div v-if="dialogState.options.danger" class="dj-dialog__icon"><i class="material-icons">delete_forever</i></div>
				<h2 class="dj-dialog__title">{{ dialogState.options.title }}</h2>
				<p v-if="dialogState.options.message" class="dj-dialog__msg">{{ dialogState.options.message }}</p>
				<pre v-if="dialogState.options.detail" class="dj-dialog__detail">{{ dialogState.options.detail }}</pre>
				<div class="dj-dialog__actions">
					<button ref="cancelBtn" class="dj-btn dj-btn--ghost" @click="closeDialog(false)">
						{{ dialogState.options.cancelLabel ?? "Cancel" }}
					</button>
					<button
						class="dj-btn"
						:class="{ 'dj-btn--danger-solid': dialogState.options.danger }"
						@click="closeDialog(true)"
					>
						{{ dialogState.options.confirmLabel ?? "OK" }}
					</button>
				</div>
			</div>
		</div>
	</Transition>
</template>

<style>
.dj-dialog {
	position: fixed;
	inset: 0;
	z-index: 1200;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
	background: rgba(0, 0, 0, 0.45);
}
.dj-dialog__card {
	width: 100%;
	max-width: 420px;
	padding: 22px 22px 18px;
	border-radius: 14px;
	background: var(--popover-bg, var(--sidebar-bg-solid, #2a2a2c));
	border: 1px solid var(--hairline);
	box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
	color: var(--text-primary);
	text-align: center;
}
.dj-dialog__icon i {
	font-size: 34px;
	color: #ff4d64;
}
.dj-dialog__title {
	margin: 4px 0 8px;
	font-size: 16px;
	font-weight: 700;
}
.dj-dialog__msg {
	margin: 0 0 10px;
	font-size: 13px;
	line-height: 1.45;
	color: var(--text-secondary);
}
.dj-dialog__detail {
	max-height: 140px;
	overflow: auto;
	margin: 0 0 12px;
	padding: 8px 10px;
	border-radius: 8px;
	background: var(--search-bg);
	font-size: 11px;
	text-align: left;
	white-space: pre-wrap;
	word-break: break-all;
	color: var(--text-secondary);
}
.dj-dialog__actions {
	display: flex;
	gap: 10px;
	justify-content: center;
	margin-top: 6px;
}
.dj-dialog__actions .dj-btn {
	flex: 1;
}
.dj-fade-enter-active,
.dj-fade-leave-active {
	transition: opacity 0.15s ease;
}
.dj-fade-enter-from,
.dj-fade-leave-to {
	opacity: 0;
}
</style>
