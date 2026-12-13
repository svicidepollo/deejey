/**
 * Deejey audio engine.
 *
 * <audio> -> MediaElementSource -> preamp -> 18 x BiquadFilter -> volume -> analyser -> speakers
 *
 * All sources are same-origin (local library stream or the /api/preview proxy),
 * so Web Audio can process them without CORS tainting.
 *
 * Phones and tablets play straight from the <audio> element until the equalizer
 * is actually used: on iOS, sound routed through Web Audio is muted by the
 * silent switch and stops when the screen locks, and mobile browsers suspend
 * the AudioContext in the background. Once the EQ is switched on, the graph is
 * built (that can't be undone for an <audio> element, so it stays on).
 */

/** Phones / tablets (incl. iPadOS, which reports itself as a Mac) */
export const isMobileDevice = (() => {
	if (typeof navigator === "undefined") return false;
	const ua = navigator.userAgent;
	const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
	return iPadOS || /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua);
})();

export const EQ_FREQUENCIES = [
	55, 77, 110, 156, 220, 311, 440, 622, 880, 1250, 1750, 2500, 3500, 5000,
	7000, 10000, 14000, 20000,
] as const;

export const EQ_MIN_DB = -12;
export const EQ_MAX_DB = 12;
const BAND_Q = 2.0;

class AudioEngine {
	readonly audio: HTMLAudioElement;
	ctx: AudioContext | null = null;
	private source: MediaElementAudioSourceNode | null = null;
	private preampNode: GainNode | null = null;
	private volumeNode: GainNode | null = null;
	filters: BiquadFilterNode[] = [];
	analyser: AnalyserNode | null = null;

	private gains: number[] = EQ_FREQUENCIES.map(() => 0);
	private preampDb = 0;
	private enabled = true;
	private volume = 1;

	constructor() {
		this.audio = new Audio();
		this.audio.preload = isMobileDevice ? "metadata" : "auto";
		this.audio.crossOrigin = "anonymous";
		this.audio.setAttribute("playsinline", "");
		// Safari 17+: treat Deejey as a music player (plays with the silent switch on)
		const session = (navigator as any).audioSession;
		if (session) {
			try {
				session.type = "playback";
			} catch {
				/* ignore */
			}
		}
	}

	/** True when the equalizer would change the sound */
	get eqActive() {
		return this.enabled && (this.preampDb !== 0 || this.gains.some((g) => g !== 0));
	}

	/** Whether this device should route audio through Web Audio */
	get wantsGraph() {
		return !isMobileDevice || this.eqActive;
	}

	/** Must be called from a user gesture the first time (autoplay policy) */
	ensureGraph() {
		if (this.ctx) {
			if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
			return;
		}
		if (!this.wantsGraph) return;
		const Ctx = window.AudioContext || (window as any).webkitAudioContext;
		this.ctx = new Ctx();
		this.source = this.ctx.createMediaElementSource(this.audio);
		this.preampNode = this.ctx.createGain();
		this.volumeNode = this.ctx.createGain();
		this.analyser = this.ctx.createAnalyser();
		this.analyser.fftSize = 2048;
		this.analyser.smoothingTimeConstant = 0.8;

		this.filters = EQ_FREQUENCIES.map((freq, i) => {
			const f = this.ctx!.createBiquadFilter();
			f.type =
				i === 0 ? "lowshelf" : i === EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking";
			f.frequency.value = freq;
			f.Q.value = BAND_Q;
			f.gain.value = 0;
			return f;
		});

		let node: AudioNode = this.source;
		node.connect(this.preampNode);
		node = this.preampNode;
		for (const f of this.filters) {
			node.connect(f);
			node = f;
		}
		node.connect(this.volumeNode);
		this.volumeNode.connect(this.analyser);
		this.analyser.connect(this.ctx.destination);

		this.applyEq();
		this.applyVolume();
	}

	setEq(gains: number[], preampDb: number, enabled: boolean) {
		this.gains = gains.slice(0, EQ_FREQUENCIES.length);
		this.preampDb = preampDb;
		this.enabled = enabled;
		// On phones the graph is only built once the EQ is really used (from the EQ panel, a user gesture)
		if (!this.ctx && isMobileDevice && this.eqActive && this.audio.src) this.ensureGraph();
		this.applyEq();
	}

	setVolume(v: number) {
		this.volume = Math.min(1, Math.max(0, v));
		this.applyVolume();
	}

	private applyEq() {
		if (!this.ctx || !this.preampNode) return;
		const t = this.ctx.currentTime;
		this.filters.forEach((f, i) => {
			f.gain.setTargetAtTime(this.enabled ? this.gains[i] ?? 0 : 0, t, 0.02);
		});
		const pre = this.enabled ? Math.pow(10, this.preampDb / 20) : 1;
		this.preampNode.gain.setTargetAtTime(pre, t, 0.02);
	}

	private applyVolume() {
		// Perceptual (squared) volume curve
		const g = this.volume * this.volume;
		if (this.volumeNode && this.ctx) {
			this.volumeNode.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02);
			this.audio.volume = 1;
		} else {
			this.audio.volume = g;
		}
	}
}

export const engine = new AudioEngine();
