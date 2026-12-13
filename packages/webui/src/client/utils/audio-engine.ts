/**
 * Deejey audio engine.
 *
 * <audio> -> MediaElementSource -> preamp -> 18 x BiquadFilter -> volume -> analyser -> speakers
 *
 * All sources are same-origin (local library stream or the /api/preview proxy),
 * so Web Audio can process them without CORS tainting.
 */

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
		this.audio.preload = "auto";
		this.audio.crossOrigin = "anonymous";
	}

	/** Must be called from a user gesture the first time (autoplay policy) */
	ensureGraph() {
		if (this.ctx) {
			if (this.ctx.state === "suspended") this.ctx.resume();
			return;
		}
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
