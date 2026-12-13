import { logger } from "@/helpers/logger.js";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import fs from "fs";
import { join } from "path";

/**
 * Deejey accounts. Stored in <config>/users.json:
 *  - passwords are salted scrypt hashes, never stored in plain text
 *  - sessions are random tokens; only their SHA-256 is stored, so the file
 *    alone can't be used to log in
 * The first account ever created is the "master" (admin), who manages the rest.
 */

export type Role = "master" | "user";

export interface User {
	id: string;
	username: string;
	passwordHash: string;
	role: Role;
	canDelete: boolean;
	createdAt: number;
	lastLogin: number | null;
}

export interface PublicUser {
	id: string;
	username: string;
	role: Role;
	canDelete: boolean;
	createdAt: number;
	lastLogin: number | null;
}

interface Session {
	hash: string;
	userId: string;
	created: number;
	expires: number;
}

interface UsersFile {
	version: 1;
	users: User[];
	sessions: Session[];
}

export const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
export const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
export const MIN_PASSWORD = 8;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function hashPassword(password: string): string {
	const salt = randomBytes(16);
	const hash = scryptSync(password, salt, 64);
	return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function verifyPassword(password: string, stored: string): boolean {
	const [algo, saltB64, hashB64] = stored.split("$");
	if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
	const expected = Buffer.from(hashB64, "base64");
	const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length);
	return timingSafeEqual(actual, expected);
}

// Used to make failed logins for unknown usernames take as long as real ones
const DUMMY_HASH = hashPassword(randomBytes(12).toString("hex"));

export class AuthError extends Error {
	constructor(
		message: string,
		public status = 400
	) {
		super(message);
	}
}

export class UserStore {
	private file: string;
	private data: UsersFile;

	constructor(configFolder: string) {
		this.file = join(configFolder, "users.json");
		this.data = this.load();
		this.pruneSessions();
	}

	private load(): UsersFile {
		try {
			const raw = JSON.parse(fs.readFileSync(this.file, "utf-8"));
			return { version: 1, users: raw.users ?? [], sessions: raw.sessions ?? [] };
		} catch {
			return { version: 1, users: [], sessions: [] };
		}
	}

	private save() {
		const tmp = this.file + ".tmp";
		fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
		fs.renameSync(tmp, this.file);
	}

	private pruneSessions() {
		const now = Date.now();
		const before = this.data.sessions.length;
		this.data.sessions = this.data.sessions.filter(
			(s) => s.expires > now && this.data.users.some((u) => u.id === s.userId)
		);
		if (this.data.sessions.length !== before) this.save();
	}

	static toPublic(u: User): PublicUser {
		const { passwordHash: _p, ...rest } = u;
		return rest;
	}

	get needsSetup() {
		return this.data.users.length === 0;
	}

	list(): PublicUser[] {
		return this.data.users.map(UserStore.toPublic);
	}

	get(id: string) {
		return this.data.users.find((u) => u.id === id);
	}

	private validate(username: string, password: string) {
		if (!USERNAME_RE.test(username))
			throw new AuthError("Username must be 3–32 characters: letters, numbers, . _ or -");
		if (typeof password !== "string" || password.length < MIN_PASSWORD)
			throw new AuthError(`Password must be at least ${MIN_PASSWORD} characters`);
		if (password.length > 256) throw new AuthError("Password is too long");
	}

	create(username: string, password: string, opts: { role?: Role; canDelete?: boolean } = {}): PublicUser {
		username = String(username ?? "").trim();
		this.validate(username, password);
		if (this.data.users.some((u) => u.username.toLowerCase() === username.toLowerCase()))
			throw new AuthError("That username is already taken", 409);
		const role: Role = opts.role ?? "user";
		const user: User = {
			id: randomUUID(),
			username,
			passwordHash: hashPassword(password),
			role,
			canDelete: role === "master" ? true : !!opts.canDelete,
			createdAt: Date.now(),
			lastLogin: null,
		};
		this.data.users.push(user);
		this.save();
		logger.info(`Auth: created ${role} account "${username}"`);
		return UserStore.toPublic(user);
	}

	/** Creates the master account. Only possible while no accounts exist. */
	setup(username: string, password: string) {
		if (!this.needsSetup) throw new AuthError("Deejey is already set up", 403);
		return this.create(username, password, { role: "master" });
	}

	update(id: string, patch: { password?: string; canDelete?: boolean }) {
		const user = this.get(id);
		if (!user) throw new AuthError("Account not found", 404);
		if (patch.password !== undefined) {
			this.validate(user.username, patch.password);
			user.passwordHash = hashPassword(patch.password);
			// Changing a password signs that account out everywhere
			this.data.sessions = this.data.sessions.filter((s) => s.userId !== id);
		}
		if (typeof patch.canDelete === "boolean" && user.role !== "master") user.canDelete = patch.canDelete;
		this.save();
		return UserStore.toPublic(user);
	}

	remove(id: string) {
		const user = this.get(id);
		if (!user) throw new AuthError("Account not found", 404);
		if (user.role === "master") throw new AuthError("The master account can't be deleted", 403);
		this.data.users = this.data.users.filter((u) => u.id !== id);
		this.data.sessions = this.data.sessions.filter((s) => s.userId !== id);
		this.save();
		logger.info(`Auth: deleted account "${user.username}"`);
	}

	checkPassword(username: string, password: string): User | null {
		const user = this.data.users.find((u) => u.username.toLowerCase() === String(username ?? "").trim().toLowerCase());
		const ok = verifyPassword(String(password ?? ""), user?.passwordHash ?? DUMMY_HASH);
		return user && ok ? user : null;
	}

	/* ----- sessions ----- */

	createSession(userId: string): { token: string; expires: number } {
		const token = randomBytes(32).toString("base64url");
		const expires = Date.now() + SESSION_MS;
		this.data.sessions.push({ hash: sha256(token), userId, created: Date.now(), expires });
		const user = this.get(userId);
		if (user) user.lastLogin = Date.now();
		this.save();
		return { token, expires };
	}

	userForToken(token: string | undefined): User | null {
		if (!token) return null;
		const hash = sha256(token);
		const s = this.data.sessions.find((x) => x.hash === hash);
		if (!s || s.expires < Date.now()) return null;
		return this.get(s.userId) ?? null;
	}

	endSession(token: string | undefined) {
		if (!token) return;
		const hash = sha256(token);
		const before = this.data.sessions.length;
		this.data.sessions = this.data.sessions.filter((s) => s.hash !== hash);
		if (before !== this.data.sessions.length) this.save();
	}
}
