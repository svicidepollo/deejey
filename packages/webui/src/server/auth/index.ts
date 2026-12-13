import { logger } from "@/helpers/logger.js";
import type { Application, NextFunction, Request, Response } from "express";
import type { IncomingMessage } from "http";
import { AuthError, SESSION_DAYS, UserStore, type PublicUser, type User } from "./users.js";

export const SESSION_COOKIE = "deejey_session";

const api = (path: string) => `*/api${path}`;

/** API calls that work without being signed in */
const PUBLIC_API = /\/api\/auth\/(status|login|setup)\/?$/;
const API_PATH = /\/api(\/|$)/;
/**
 * Master account only: Deezer login, server-wide download settings, and the
 * connected Deezer account's own favourites/playlists (they belong to the master).
 */
const MASTER_ONLY_API =
	/\/api\/(loginArl|logout|changeAccount|saveSettings|getUserTracks|getUserAlbums|getUserArtists|getUserPlaylists|getUserFavorites)\/?$/;

/* ----- simple brute-force protection: 8 failures per IP+username → 15 min lock ----- */
const MAX_FAILURES = 8;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

function lockKey(req: Request, username: string) {
	return `${req.ip}|${String(username ?? "").toLowerCase()}`;
}
function isLocked(key: string) {
	const f = failures.get(key);
	if (!f) return false;
	if (f.until && f.until < Date.now()) {
		failures.delete(key);
		return false;
	}
	return f.count >= MAX_FAILURES;
}
function recordFailure(key: string) {
	const f = failures.get(key) ?? { count: 0, until: 0 };
	f.count++;
	if (f.count >= MAX_FAILURES) f.until = Date.now() + LOCK_MS;
	failures.set(key, f);
}

/* ----- helpers ----- */

export function currentUser(req: Request): User | null {
	return ((req as any).deejeyUser as User) ?? null;
}

export function canDeleteFiles(user: User | null) {
	return !!user && (user.role === "master" || user.canDelete);
}

function tokenFromCookieHeader(header: string | undefined): string | undefined {
	if (!header) return undefined;
	for (const part of header.split(";")) {
		const [k, ...v] = part.trim().split("=");
		if (k === SESSION_COOKIE) return decodeURIComponent(v.join("="));
	}
	return undefined;
}

function setSessionCookie(req: Request, res: Response, token: string) {
	res.cookie(SESSION_COOKIE, token, {
		httpOnly: true,
		sameSite: "lax",
		secure: req.secure,
		path: "/",
		maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
	});
}

function sendError(res: Response, e: unknown) {
	if (e instanceof AuthError) return res.status(e.status).send({ error: e.message });
	logger.error(e);
	res.status(500).send({ error: "Something went wrong" });
}

function requireMaster(req: Request, res: Response, next: NextFunction) {
	if (currentUser(req)?.role !== "master") return res.status(403).send({ error: "Only the master account can do that" });
	next();
}

/* ----- wiring ----- */

export interface AuthHooks {
	/** Called when an account is deleted or its password changes (drop its live connections) */
	onSessionsRevoked?: (userId: string) => void;
	/** Called after an account is deleted (remove its playlists and history) */
	onUserDeleted?: (userId: string) => void;
}

/**
 * Installs the sign-in wall. Must run before any other API route is registered.
 */
export function registerAuth(app: Application, users: UserStore, hooks: AuthHooks = {}) {
	// Every API call (except signing in) needs a valid session cookie.
	app.use((req, res, next) => {
		if (!API_PATH.test(req.path) || PUBLIC_API.test(req.path)) return next();
		const user = users.userForToken(req.cookies?.[SESSION_COOKIE]);
		if (!user) return res.status(401).send({ error: "Not signed in" });
		(req as any).deejeyUser = user;
		if (MASTER_ONLY_API.test(req.path) && user.role !== "master") {
			return res.status(403).send({ error: "Only the master account can do that" });
		}
		next();
	});

	app.get(api("/auth/status"), (req, res) => {
		const user = users.userForToken(req.cookies?.[SESSION_COOKIE]);
		res.setHeader("Cache-Control", "no-store");
		res.send({ needsSetup: users.needsSetup, user: user ? UserStore.toPublic(user) : null });
	});

	app.post(api("/auth/setup"), (req, res) => {
		try {
			const { username, password } = req.body ?? {};
			const user = users.setup(username, password);
			const { token } = users.createSession(user.id);
			setSessionCookie(req, res, token);
			logger.info(`Auth: master account "${user.username}" set up from ${req.ip}`);
			res.send({ user });
		} catch (e) {
			sendError(res, e);
		}
	});

	app.post(api("/auth/login"), (req, res) => {
		const { username, password } = req.body ?? {};
		const key = lockKey(req, username);
		if (isLocked(key))
			return res.status(429).send({ error: "Too many failed attempts. Try again in 15 minutes." });
		const user = users.checkPassword(username, password);
		if (!user) {
			recordFailure(key);
			logger.warn(`Auth: failed sign-in for "${String(username ?? "").slice(0, 40)}" from ${req.ip}`);
			return res.status(401).send({ error: "Wrong username or password" });
		}
		failures.delete(key);
		const { token } = users.createSession(user.id);
		setSessionCookie(req, res, token);
		res.send({ user: UserStore.toPublic(user) });
	});

	app.post(api("/auth/logout"), (req, res) => {
		users.endSession(req.cookies?.[SESSION_COOKIE]);
		res.clearCookie(SESSION_COOKIE, { path: "/" });
		res.send({ ok: true });
	});

	app.post(api("/auth/password"), (req, res) => {
		try {
			const me = currentUser(req)!;
			const { currentPassword, newPassword } = req.body ?? {};
			if (!users.checkPassword(me.username, currentPassword))
				throw new AuthError("Your current password is wrong", 403);
			users.update(me.id, { password: newPassword });
			hooks.onSessionsRevoked?.(me.id);
			// keep this browser signed in
			const { token } = users.createSession(me.id);
			setSessionCookie(req, res, token);
			res.send({ ok: true });
		} catch (e) {
			sendError(res, e);
		}
	});

	/* ----- account management (master only) ----- */

	app.get(api("/auth/users"), requireMaster, (_req, res) => {
		res.send(users.list());
	});

	app.post(api("/auth/users"), requireMaster, (req, res) => {
		try {
			const { username, password, canDelete } = req.body ?? {};
			res.send(users.create(username, password, { canDelete: !!canDelete }));
		} catch (e) {
			sendError(res, e);
		}
	});

	app.patch(api("/auth/users/:id"), requireMaster, (req, res) => {
		try {
			const { password, canDelete } = req.body ?? {};
			const id = String(req.params.id);
			const updated: PublicUser = users.update(id, { password, canDelete });
			if (password !== undefined) hooks.onSessionsRevoked?.(id);
			res.send(updated);
		} catch (e) {
			sendError(res, e);
		}
	});

	app.delete(api("/auth/users/:id"), requireMaster, (req, res) => {
		try {
			const id = String(req.params.id);
			if (id === currentUser(req)!.id) throw new AuthError("You can't delete your own account", 403);
			users.remove(id);
			hooks.onSessionsRevoked?.(id);
			hooks.onUserDeleted?.(id);
			res.send({ ok: true });
		} catch (e) {
			sendError(res, e);
		}
	});
}

/** For the WebSocket upgrade: returns the signed-in user, or null to reject the connection */
export function userForUpgrade(users: UserStore, req: IncomingMessage): User | null {
	return users.userForToken(tokenFromCookieHeader(req.headers.cookie));
}
