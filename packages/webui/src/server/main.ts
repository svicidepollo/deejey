import { configFolder, DeemixApp } from "@/deemixApp.js";
import { registerAuth, userForUpgrade } from "@/auth/index.js";
import { UserStore } from "@/auth/users.js";
import { Library } from "@/library/library.js";
import { proxyAudio, registerLibraryApis } from "@/library/routes.js";
import { registerUserDataApis } from "@/userdata/routes.js";
import { UserDataStore } from "@/userdata/store.js";
import { logger, removeOldLogs } from "@/helpers/logger.js";
import { loadLoginCredentials } from "@/helpers/loginStorage.js";
import cookieParser from "cookie-parser";
import { setOwnedTrackChecker, utils, type Listener } from "deemix";
import express, { type Express } from "express";
import session from "express-session";
import memorystore from "memorystore";
import morgan from "morgan";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import ViteExpress from "vite-express";
import { WebSocket, WebSocketServer } from "ws";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { normalizePort } from "./helpers/port.js";
import { getErrorCb, getListeningCb } from "./helpers/server-callbacks.js";
import { registerApis } from "./routes/api/register.js";
import indexRouter from "./routes/index.js";
import type { Arguments } from "./types.js";
import { registerWebsocket } from "./websocket/index.js";

const MemoryStore = memorystore(session);

// TODO: Remove type assertion while keeping correct types
const argv = yargs(hideBin(process.argv)).options({
	port: { type: "string", default: "6595" },
	host: { type: "string", default: "0.0.0.0" },
	locationbase: { type: "string", default: "/" },
	singleuser: { type: "boolean", default: false },
}).argv as Arguments;

const env = (name: string) => process.env[`DEEJEY_${name}`] ?? process.env[`DEEMIX_${name}`];
const serverPort = env("SERVER_PORT") ?? argv.port;
const deemixHost = env("HOST") ?? argv.host;
const isSingleUser =
	env("SINGLE_USER") === undefined ? !!argv.singleuser : env("SINGLE_USER") === "true";

const app: Express = express();

if (isSingleUser) loadLoginCredentials();

app.set("isSingleUser", isSingleUser);

/* === Deemix App === */
const listener: Listener = {
	send: (key: string, data?: any) => {
		const logLine = utils.formatListener(key, data);
		if (logLine) logger.info(logLine);
		if (["downloadInfo", "downloadWarn"].includes(key)) return;
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send(JSON.stringify({ key, data }));
			}
		});
	},
};
const deemixApp = new DeemixApp(listener);

/* === Deejey Library === */
const library = new Library(
	configFolder,
	process.env.DEEJEY_MUSIC_DIR ?? deemixApp.settings.downloadLocation,
	(key, data) => listener.send(key, data)
);
setOwnedTrackChecker((track) => library.findTrack(track)?.path ?? null);

// Re-scan (incrementally) after each finished download so new files show up
let rescanTimer: NodeJS.Timeout | null = null;
const originalSend = listener.send;
listener.send = (key: string, data?: any) => {
	originalSend(key, data);
	if (key === "finishDownload") {
		if (rescanTimer) clearTimeout(rescanTimer);
		rescanTimer = setTimeout(() => library.scan().catch(() => {}), 3000);
	}
};

/* === Middlewares === */
// Behind a reverse proxy (Nginx, Caddy, Cloudflare tunnel…) trust X-Forwarded-* from
// private-network proxies so cookies get the Secure flag on HTTPS and IPs are logged right.
app.set("trust proxy", env("TRUST_PROXY") ?? "loopback, linklocal, uniquelocal");
app.disable("x-powered-by");
// Playlists can hold thousands of songs, so allow bigger JSON bodies than the 100 KB default
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(
	// @ts-expect-error
	session({
		store: new MemoryStore({
			checkPeriod: 86400000, // prune expired entries every 24h
		}),
		secret: "U2hoLCBpdHMgYSBzZWNyZXQh",
		resave: true,
		saveUninitialized: true,
	})
);

if (process.env.NODE_ENV === "development") {
	app.use(morgan("dev"));
}

/* === Sign-in wall (Deejey accounts) — must come before every other API === */
const users = new UserStore(configFolder);
const userData = new UserDataStore(configFolder);
registerAuth(app, users, {
	onSessionsRevoked: (userId) => {
		// Drop live connections of a deleted account / changed password
		wss?.clients.forEach((client) => {
			if ((client as any).deejeyUserId === userId) client.close(4001, "Signed out");
		});
	},
	onUserDeleted: (userId) => userData.remove(userId),
});
for (const sig of ["SIGINT", "SIGTERM"] as const) {
	process.once(sig, () => {
		userData.flushAll();
		process.exit(0);
	});
}

/* === Routes === */
app.use("/", indexRouter);

/* === APIs === */
registerApis(app);
registerLibraryApis(app, library, { onTracksDeleted: (ids) => userData.forgetLibraryTracks(new Set(ids)) });
registerUserDataApis(app, userData, library, proxyAudio);

/* === Config === */
app.set("port", serverPort);
app.set("deemix", deemixApp);

/* === Server port === */
const server = app.listen({
	port: normalizePort(serverPort),
	host: deemixHost,
});
const wss: WebSocketServer = new WebSocketServer({
	server,
	// Only signed-in browsers may open the live connection
	verifyClient: (info, done) => {
		const user = userForUpgrade(users, info.req);
		if (!user) return done(false, 401, "Not signed in");
		(info.req as any).deejeyUserId = user.id;
		(info.req as any).deejeyRole = user.role;
		done(true);
	},
});
wss.on("connection", (ws, req) => {
	(ws as any).deejeyUserId = (req as any).deejeyUserId;
	(ws as any).deejeyRole = (req as any).deejeyRole;
});

if (process.env.NODE_ENV === "production") {
	const publicPath = join(dirname(fileURLToPath(import.meta.url)), "public");
	app.use(express.static(publicPath));
	app.get("*", (_, res) => {
		res.sendFile(join(publicPath, "index.html"));
	});
} else {
	ViteExpress.bind(app, server);
}

/* === Server callbacks === */
server.on("error", getErrorCb(serverPort));
server.on("listening", getListeningCb(server));
registerWebsocket(wss, deemixApp);
server.on("listening", () => {
	library.scan().catch(() => {});
});

/* === Remove Old logs files === */
removeOldLogs(5);

export { app, deemixApp, library, server, users };
