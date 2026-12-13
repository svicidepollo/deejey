import { apiUrl } from "@/utils/media-urls";
import { defineStore } from "pinia";

export interface DeejeyUser {
	id: string;
	username: string;
	role: "master" | "user";
	canDelete: boolean;
	createdAt: number;
	lastLogin: number | null;
}

export interface AuthStatus {
	needsSetup: boolean;
	user: DeejeyUser | null;
}

async function call<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
	const res = await fetch(apiUrl(path), {
		method,
		headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
		body: body !== undefined ? JSON.stringify(body) : undefined,
		credentials: "same-origin",
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data?.error || `${res.status} ${res.statusText}`);
	return data as T;
}

export const fetchAuthStatus = () => call<AuthStatus>("auth/status");
export const login = (username: string, password: string) =>
	call<{ user: DeejeyUser }>("auth/login", "POST", { username, password });
export const setupMaster = (username: string, password: string) =>
	call<{ user: DeejeyUser }>("auth/setup", "POST", { username, password });

export const useAuthStore = defineStore("auth", {
	state: () => ({
		user: null as DeejeyUser | null,
	}),
	getters: {
		isMaster: (s) => s.user?.role === "master",
		canDelete: (s) => !!s.user && (s.user.role === "master" || s.user.canDelete),
	},
	actions: {
		setUser(user: DeejeyUser | null) {
			this.user = user;
		},
		async logout() {
			await call("auth/logout", "POST", {}).catch(() => {});
			window.location.reload();
		},
		changePassword(currentPassword: string, newPassword: string) {
			return call("auth/password", "POST", { currentPassword, newPassword });
		},
		listUsers() {
			return call<DeejeyUser[]>("auth/users");
		},
		createUser(username: string, password: string, canDelete: boolean) {
			return call<DeejeyUser>("auth/users", "POST", { username, password, canDelete });
		},
		updateUser(id: string, patch: { password?: string; canDelete?: boolean }) {
			return call<DeejeyUser>(`auth/users/${id}`, "PATCH", patch);
		},
		deleteUser(id: string) {
			return call(`auth/users/${id}`, "DELETE");
		},
	},
});
