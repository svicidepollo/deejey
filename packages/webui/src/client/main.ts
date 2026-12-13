/**
 * Deejey bootstrap: nobody gets the app without signing in.
 *
 *  1. ask the server who we are (GET /api/auth/status)
 *  2. not signed in → show the sign-in screen (or "create the master account"
 *     on the very first visit); nothing else is loaded or connected
 *  3. signed in → load the real app (app-main.ts)
 */
import "@/styles/css/global.css";
import "@/styles/vendor/material-icons.css";
import "@/styles/vendor/OpenSans.css";
import "@/styles/css/deejey.css";

import LoginScreen from "@/components/auth/LoginScreen.vue";
import { fetchAuthStatus } from "@/stores/auth";
import { createApp } from "vue";

// If the session ends while the app is open (signed out elsewhere, account
// deleted, password changed) any API call returns 401 → back to the sign-in screen.
const originalFetch = window.fetch.bind(window);
let reloading = false;
window.fetch = async (...args: Parameters<typeof fetch>) => {
	const res = await originalFetch(...args);
	if (res.status === 401 && !reloading) {
		const url = String(args[0] instanceof Request ? args[0].url : args[0]);
		if (url.includes("/api/") && !url.includes("/api/auth/")) {
			reloading = true;
			window.location.reload();
		}
	}
	return res;
};

async function boot() {
	let status;
	try {
		status = await fetchAuthStatus();
	} catch {
		status = null;
	}

	if (status?.user) {
		const { bootApp } = await import("./app-main");
		bootApp(status.user);
		return;
	}

	createApp(LoginScreen, {
		mode: status?.needsSetup ? "setup" : "login",
		offline: !status,
	}).mount("#app");
}

boot();
