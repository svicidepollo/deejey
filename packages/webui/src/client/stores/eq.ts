import { BUILT_IN_PRESETS, type EqPreset } from "@/data/eq-presets";
import { EQ_FREQUENCIES, EQ_MAX_DB, EQ_MIN_DB, engine } from "@/utils/audio-engine";
import { defineStore } from "pinia";

const STORAGE_KEY = "deejey-eq";

interface EqState {
	enabled: boolean;
	preamp: number;
	gains: number[];
	presetName: string;
	customPresets: EqPreset[];
}

function load(): EqState {
	const defaults: EqState = {
		enabled: true,
		preamp: 0,
		gains: EQ_FREQUENCIES.map(() => 0),
		presetName: "Flat",
		customPresets: [],
	};
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
		if (saved && Array.isArray(saved.gains) && saved.gains.length === EQ_FREQUENCIES.length)
			return { ...defaults, ...saved };
	} catch {
		/* ignore */
	}
	return defaults;
}

const clamp = (v: number) => Math.min(EQ_MAX_DB, Math.max(EQ_MIN_DB, Math.round(v * 10) / 10));

export const useEqStore = defineStore("eq", {
	state: (): EqState => load(),
	getters: {
		presets: (state): EqPreset[] => [...BUILT_IN_PRESETS, ...state.customPresets],
	},
	actions: {
		persist() {
			localStorage.setItem(
				STORAGE_KEY,
				JSON.stringify({
					enabled: this.enabled,
					preamp: this.preamp,
					gains: this.gains,
					presetName: this.presetName,
					customPresets: this.customPresets,
				})
			);
			engine.setEq(this.gains, this.preamp, this.enabled);
		},
		apply() {
			engine.setEq(this.gains, this.preamp, this.enabled);
		},
		setBand(index: number, db: number) {
			this.gains[index] = clamp(db);
			this.presetName = "Custom";
			this.persist();
		},
		setPreamp(db: number) {
			this.preamp = clamp(db);
			this.persist();
		},
		setEnabled(enabled: boolean) {
			this.enabled = enabled;
			this.persist();
		},
		loadPreset(name: string) {
			const p = this.presets.find((x) => x.name === name);
			if (!p) return;
			this.gains = [...p.gains];
			this.preamp = p.preamp;
			this.presetName = p.name;
			this.persist();
		},
		reset() {
			this.loadPreset("Flat");
		},
		savePreset(name: string) {
			name = name.trim();
			if (!name || BUILT_IN_PRESETS.some((p) => p.name === name)) return false;
			const preset = { name, gains: [...this.gains], preamp: this.preamp };
			const i = this.customPresets.findIndex((p) => p.name === name);
			if (i >= 0) this.customPresets[i] = preset;
			else this.customPresets.push(preset);
			this.presetName = name;
			this.persist();
			return true;
		},
		deletePreset(name: string) {
			this.customPresets = this.customPresets.filter((p) => p.name !== name);
			if (this.presetName === name) this.presetName = "Custom";
			this.persist();
		},
	},
});
