<script setup lang="ts">
import { useAuthStore, type DeejeyUser } from "@/stores/auth";
import { confirmDialog } from "@/stores/dialog";
import { toast } from "@/utils/toasts";
import { onMounted, reactive, ref } from "vue";

const auth = useAuthStore();
const users = ref<DeejeyUser[]>([]);

const pw = reactive({ current: "", next: "", confirm: "", busy: false });
const form = reactive({ username: "", password: "", canDelete: false, busy: false, error: "" });
const resetFor = ref<string | null>(null);
const resetPw = ref("");

async function loadUsers() {
	if (!auth.isMaster) return;
	users.value = await auth.listUsers();
}
onMounted(loadUsers);

const fmtDate = (ms: number | null) => (ms ? new Date(ms).toLocaleString() : "Never");

async function changeOwnPassword() {
	if (pw.next.length < 8) return toast("Use at least 8 characters for the new password.", "error");
	if (pw.next !== pw.confirm) return toast("The new passwords don't match.", "error");
	pw.busy = true;
	try {
		await auth.changePassword(pw.current, pw.next);
		pw.current = pw.next = pw.confirm = "";
		toast("Password changed. Other devices have been signed out.", "done");
	} catch (e: any) {
		toast(e.message, "error");
	} finally {
		pw.busy = false;
	}
}

async function createUser() {
	form.error = "";
	form.busy = true;
	try {
		await auth.createUser(form.username.trim(), form.password, form.canDelete);
		toast(`Account "${form.username.trim()}" created`, "person_add");
		form.username = form.password = "";
		form.canDelete = false;
		await loadUsers();
	} catch (e: any) {
		form.error = e.message;
	} finally {
		form.busy = false;
	}
}

async function toggleDelete(u: DeejeyUser) {
	try {
		await auth.updateUser(u.id, { canDelete: !u.canDelete });
		await loadUsers();
	} catch (e: any) {
		toast(e.message, "error");
	}
}

async function saveReset(u: DeejeyUser) {
	try {
		await auth.updateUser(u.id, { password: resetPw.value });
		toast(`New password set for ${u.username}. They've been signed out.`, "done");
		resetFor.value = null;
		resetPw.value = "";
	} catch (e: any) {
		toast(e.message, "error");
	}
}

async function removeUser(u: DeejeyUser) {
	const ok = await confirmDialog({
		title: `Delete ${u.username}'s account?`,
		message: "They'll be signed out right away and won't be able to sign in again. Their music stays on the drive.",
		confirmLabel: "Delete Account",
		danger: true,
	});
	if (!ok) return;
	try {
		await auth.deleteUser(u.id);
		toast(`Account "${u.username}" deleted`, "person_remove");
		await loadUsers();
	} catch (e: any) {
		toast(e.message, "error");
	}
}
</script>

<template>
	<div class="dj-accounts">
		<h1 class="dj-page-title">Accounts</h1>

		<section class="dj-card">
			<div class="dj-me">
				<div class="dj-avatar">{{ auth.user?.username.slice(0, 1).toUpperCase() }}</div>
				<div>
					<div class="dj-me__name">{{ auth.user?.username }}</div>
					<div class="dj-meta">
						{{ auth.isMaster ? "Master account" : "Member" }} ·
						{{ auth.canDelete ? "Can delete files" : "Can't delete files" }}
					</div>
				</div>
				<button class="dj-btn dj-btn--ghost" style="margin-left: auto" @click="auth.logout()">Sign Out</button>
			</div>
		</section>

		<section class="dj-card">
			<h2 class="dj-card__title">Change Password</h2>
			<form class="dj-form" @submit.prevent="changeOwnPassword">
				<input v-model="pw.current" class="dj-input" type="password" placeholder="Current password" autocomplete="current-password" required />
				<input v-model="pw.next" class="dj-input" type="password" placeholder="New password (8+ characters)" autocomplete="new-password" required />
				<input v-model="pw.confirm" class="dj-input" type="password" placeholder="Confirm new password" autocomplete="new-password" required />
				<button class="dj-btn dj-btn--primary" :disabled="pw.busy">Change Password</button>
			</form>
		</section>

		<template v-if="auth.isMaster">
			<section class="dj-card">
				<h2 class="dj-card__title">Add Account</h2>
				<form class="dj-form" @submit.prevent="createUser">
					<input v-model="form.username" class="dj-input" placeholder="Username" autocomplete="off" required minlength="3" maxlength="32" />
					<input v-model="form.password" class="dj-input" type="password" placeholder="Password (8+ characters)" autocomplete="new-password" required minlength="8" />
					<label class="dj-check">
						<input v-model="form.canDelete" type="checkbox" />
						<span>Allow this account to delete music files from the drive</span>
					</label>
					<p v-if="form.error" class="dj-form__error">{{ form.error }}</p>
					<button class="dj-btn dj-btn--primary" :disabled="form.busy">Create Account</button>
				</form>
			</section>

			<section class="dj-card">
				<h2 class="dj-card__title">All Accounts ({{ users.length }})</h2>
				<div v-for="u in users" :key="u.id" class="dj-user">
					<div class="dj-avatar dj-avatar--sm">{{ u.username.slice(0, 1).toUpperCase() }}</div>
					<div class="dj-user__meta">
						<div class="dj-user__name">
							<b>{{ u.username }}</b>
							<span v-if="u.role === 'master'" class="dj-pill">Master</span>
							<span v-if="u.id === auth.user?.id" class="dj-pill dj-pill--dim">You</span>
						</div>
						<div class="dj-meta">Created {{ fmtDate(u.createdAt) }} · Last sign-in {{ fmtDate(u.lastLogin) }}</div>
						<form v-if="resetFor === u.id" class="dj-inline" @submit.prevent="saveReset(u)">
							<input v-model="resetPw" class="dj-input" type="password" placeholder="New password" minlength="8" required autocomplete="new-password" />
							<button class="dj-btn dj-btn--primary dj-btn--sm">Save</button>
							<button type="button" class="dj-btn dj-btn--ghost dj-btn--sm" @click="resetFor = null">Cancel</button>
						</form>
					</div>
					<template v-if="u.role !== 'master'">
						<label class="dj-check dj-check--sm" title="Can delete music files">
							<input type="checkbox" :checked="u.canDelete" @change="toggleDelete(u)" />
							<span>Can delete files</span>
						</label>
						<button class="dj-btn dj-btn--ghost dj-btn--sm" @click="(resetFor = u.id), (resetPw = '')">Reset Password</button>
						<button class="dj-btn dj-btn--danger dj-btn--sm" @click="removeUser(u)">Delete</button>
					</template>
				</div>
			</section>
		</template>
	</div>
</template>

<style>
.dj-accounts {
	max-width: 820px;
	line-height: 1.4;
}
.dj-accounts .dj-card {
	box-sizing: border-box;
	max-width: 100%;
}
.dj-accounts .dj-card__title {
	line-height: 1.3;
	margin: 0 0 14px;
}
.dj-accounts .dj-meta {
	display: block;
	margin-top: 3px;
	font-size: 12px;
	line-height: 1.4;
	color: var(--text-secondary);
}
.dj-me {
	display: flex;
	align-items: center;
	gap: 14px;
}
.dj-me > div:nth-child(2) {
	min-width: 0;
}
.dj-me__name {
	font-size: 18px;
	font-weight: 700;
	line-height: 1.25;
}
.dj-user__name {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	line-height: 1.3;
}
.dj-user__name b {
	font-size: 14px;
}
.dj-avatar {
	width: 48px;
	height: 48px;
	border-radius: 50%;
	display: flex;
	align-items: center;
	justify-content: center;
	background: linear-gradient(135deg, var(--accent), #7a2cff);
	color: #fff;
	font-weight: 700;
	font-size: 20px;
	flex-shrink: 0;
}
.dj-avatar--sm {
	width: 34px;
	height: 34px;
	font-size: 14px;
}
.dj-form {
	display: flex;
	flex-direction: column;
	gap: 10px;
	max-width: 420px;
}
.dj-form__error {
	color: #ff6b81;
	font-size: 13px;
	margin: 0;
}
.dj-input {
	box-sizing: border-box;
	width: 100%;
	min-width: 0;
	height: 34px;
	padding: 0 11px;
	border-radius: 8px;
	border: 1px solid var(--hairline);
	background: var(--search-bg);
	color: var(--text-primary);
	font-size: 13px;
	outline: none;
}
.dj-input:focus {
	border-color: var(--accent);
	box-shadow: 0 0 0 3px var(--focus-ring);
}
.dj-check {
	display: flex;
	align-items: center;
	gap: 8px;
	font-size: 13px;
	cursor: pointer;
}
.dj-check--sm {
	font-size: 12px;
	color: var(--text-secondary);
	white-space: nowrap;
}
.dj-user {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 10px 0;
	border-top: 1px solid var(--hairline);
	font-size: 13px;
}
.dj-user__meta {
	flex: 1;
	min-width: 0;
}
.dj-inline {
	display: flex;
	gap: 6px;
	margin-top: 8px;
}
.dj-inline .dj-input {
	width: auto;
	flex: 1;
}
.dj-pill {
	display: inline-block;
	padding: 1px 7px;
	line-height: 16px;
	border-radius: 999px;
	background: var(--accent);
	color: #fff;
	font-size: 10px;
	font-weight: 700;
	vertical-align: middle;
}
.dj-pill--dim {
	background: var(--hover-bg);
	color: var(--text-secondary);
}
.dj-btn--sm {
	height: 28px !important;
	padding: 0 10px !important;
	font-size: 12px !important;
}
@media (max-width: 700px) {
	.dj-user {
		flex-wrap: wrap;
	}
}
</style>
