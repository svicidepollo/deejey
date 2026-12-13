<script setup lang="ts">
import { login, setupMaster } from "@/stores/auth";
import { computed, onMounted, ref } from "vue";

const props = defineProps<{ mode: "login" | "setup"; offline?: boolean }>();

const username = ref("");
const password = ref("");
const confirm = ref("");
const busy = ref(false);
const error = ref(props.offline ? "Can't reach the Deejey server. Check that it's running, then reload." : "");
const userInput = ref<HTMLInputElement | null>(null);
const logoUrl = "favicon.svg";

const isSetup = computed(() => props.mode === "setup");

onMounted(() => userInput.value?.focus());

async function submit() {
	error.value = "";
	if (isSetup.value) {
		if (password.value.length < 8) return (error.value = "Use at least 8 characters for your password.");
		if (password.value !== confirm.value) return (error.value = "The passwords don't match.");
	}
	busy.value = true;
	try {
		if (isSetup.value) await setupMaster(username.value.trim(), password.value);
		else await login(username.value.trim(), password.value);
		window.location.reload();
	} catch (e: any) {
		error.value = e?.message || "Something went wrong";
		password.value = isSetup.value ? password.value : "";
		busy.value = false;
	}
}
</script>

<template>
	<div class="dj-auth">
		<div class="dj-auth__bg"></div>
		<form class="dj-auth__card" @submit.prevent="submit">
			<img :src="logoUrl" alt="" class="dj-auth__logo" />
			<h1 class="dj-auth__title">{{ isSetup ? "Welcome to Deejey" : "Sign in to Deejey" }}</h1>
			<p class="dj-auth__sub">
				<template v-if="isSetup">
					Create the <b>master account</b>. It can add and remove other people's accounts, and
					decide who can delete music from the drive.
				</template>
				<template v-else>Sign in with the account you were given.</template>
			</p>

			<label class="dj-auth__field">
				<span>Username</span>
				<input
					ref="userInput"
					v-model="username"
					autocomplete="username"
					autocapitalize="off"
					spellcheck="false"
					required
					minlength="3"
					maxlength="32"
					:disabled="busy || offline"
				/>
			</label>
			<label class="dj-auth__field">
				<span>Password</span>
				<input
					v-model="password"
					type="password"
					:autocomplete="isSetup ? 'new-password' : 'current-password'"
					required
					:minlength="isSetup ? 8 : 1"
					:disabled="busy || offline"
				/>
			</label>
			<label v-if="isSetup" class="dj-auth__field">
				<span>Confirm password</span>
				<input v-model="confirm" type="password" autocomplete="new-password" required :disabled="busy" />
			</label>

			<p v-if="error" class="dj-auth__error" role="alert">{{ error }}</p>

			<button type="submit" class="dj-auth__btn" :disabled="busy || offline">
				{{ busy ? "Please wait…" : isSetup ? "Create master account" : "Sign In" }}
			</button>
			<p v-if="!isSetup" class="dj-auth__hint">No account? Ask the person who runs this Deejey server.</p>
		</form>
	</div>
</template>

<style>
.dj-auth {
	position: fixed;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
	font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
	color: var(--text-primary, #f5f5f7);
	background: var(--main-background, #1e1e1e);
	overflow: auto;
}
.dj-auth__bg {
	position: fixed;
	inset: 0;
	background:
		radial-gradient(40% 40% at 25% 30%, rgba(250, 45, 72, 0.35), transparent 70%),
		radial-gradient(35% 35% at 75% 70%, rgba(120, 60, 255, 0.28), transparent 70%);
	filter: blur(40px);
	pointer-events: none;
}
.dj-auth__card {
	position: relative;
	width: 100%;
	max-width: 380px;
	padding: 34px 30px 26px;
	border-radius: 18px;
	background: var(--panel-bg, rgba(40, 40, 42, 0.82));
	backdrop-filter: blur(30px) saturate(160%);
	-webkit-backdrop-filter: blur(30px) saturate(160%);
	border: 1px solid var(--hairline, rgba(255, 255, 255, 0.1));
	box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
	display: flex;
	flex-direction: column;
	gap: 12px;
}
.dj-auth__logo {
	width: 56px;
	height: 56px;
	border-radius: 14px;
	margin: 0 auto 4px;
	box-shadow: 0 6px 18px rgba(232, 19, 47, 0.4);
}
.dj-auth__title {
	margin: 0;
	text-align: center;
	font-size: 22px;
	font-weight: 700;
	letter-spacing: -0.02em;
}
.dj-auth__sub {
	margin: 0 0 6px;
	text-align: center;
	font-size: 13px;
	line-height: 1.45;
	color: var(--text-secondary, #a1a1a6);
}
.dj-auth__field {
	display: flex;
	flex-direction: column;
	gap: 5px;
	font-size: 12px;
	font-weight: 600;
	color: var(--text-secondary, #a1a1a6);
}
.dj-auth__field input {
	height: 38px;
	padding: 0 12px;
	border-radius: 9px;
	border: 1px solid var(--hairline, rgba(255, 255, 255, 0.14));
	background: var(--search-bg, rgba(255, 255, 255, 0.06));
	color: var(--text-primary, #f5f5f7);
	font-size: 14px;
	font-weight: 400;
	outline: none;
}
.dj-auth__field input:focus {
	border-color: var(--accent, #fa2d48);
	box-shadow: 0 0 0 3px rgba(250, 45, 72, 0.25);
}
.dj-auth__error {
	margin: 0;
	padding: 8px 10px;
	border-radius: 8px;
	background: rgba(250, 45, 72, 0.14);
	color: #ff6b81;
	font-size: 13px;
}
.dj-auth__btn {
	height: 40px;
	margin-top: 6px;
	border: 0;
	border-radius: 10px;
	background: var(--accent, #fa2d48);
	color: #fff;
	font-size: 14px;
	font-weight: 600;
	cursor: pointer;
}
.dj-auth__btn:disabled {
	opacity: 0.6;
	cursor: default;
}
.dj-auth__hint {
	margin: 4px 0 0;
	text-align: center;
	font-size: 12px;
	color: var(--text-tertiary, #6e6e73);
}
</style>
