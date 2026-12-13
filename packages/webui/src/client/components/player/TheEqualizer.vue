<script setup lang="ts">
import DjIcon from "@/components/player/DjIcon.vue";
import { useEqStore } from "@/stores/eq";
import { usePlayerStore } from "@/stores/player";
import { EQ_FREQUENCIES, EQ_MAX_DB, EQ_MIN_DB } from "@/utils/audio-engine";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

const eq = useEqStore();
const player = usePlayerStore();
const canvas = ref<HTMLCanvasElement | null>(null);
const newPresetName = ref("");
const savingPreset = ref(false);

const labels = EQ_FREQUENCIES.map((f) => (f >= 1000 ? `${f / 1000}k` : String(f)));
const isCustomPreset = computed(() => eq.customPresets.some((p) => p.name === eq.presetName));

/* ----- frequency response curve (computed with an offline context, so it works before playback) ----- */
let offline: OfflineAudioContext | null = null;
let filters: BiquadFilterNode[] = [];
const POINTS = 256;
const freqs = new Float32Array(POINTS).map((_, i) => 20 * Math.pow(1000, i / (POINTS - 1)));

function ensureFilters() {
	if (offline) return;
	offline = new OfflineAudioContext(1, 128, 48000);
	filters = EQ_FREQUENCIES.map((f, i) => {
		const b = offline!.createBiquadFilter();
		b.type = i === 0 ? "lowshelf" : i === EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking";
		b.frequency.value = f;
		b.Q.value = 2.0;
		return b;
	});
}

function draw() {
	const c = canvas.value;
	if (!c) return;
	ensureFilters();
	const dpr = window.devicePixelRatio || 1;
	const w = c.clientWidth;
	const h = c.clientHeight;
	c.width = w * dpr;
	c.height = h * dpr;
	const g = c.getContext("2d")!;
	g.scale(dpr, dpr);
	g.clearRect(0, 0, w, h);

	const styles = getComputedStyle(c);
	const accent = styles.getPropertyValue("--accent").trim() || "#fa2d48";
	const grid = styles.getPropertyValue("--hairline").trim() || "rgba(128,128,128,.25)";

	const y = (db: number) => h / 2 - (db / (EQ_MAX_DB * 1.25)) * (h / 2);
	g.strokeStyle = grid;
	g.lineWidth = 1;
	for (const db of [-12, -6, 0, 6, 12]) {
		g.beginPath();
		g.moveTo(0, y(db) + 0.5);
		g.lineTo(w, y(db) + 0.5);
		g.stroke();
	}

	const total = new Float32Array(POINTS);
	const mag = new Float32Array(POINTS);
	const phase = new Float32Array(POINTS);
	filters.forEach((f, i) => {
		f.gain.value = eq.enabled ? eq.gains[i] : 0;
		f.getFrequencyResponse(freqs, mag, phase);
		for (let k = 0; k < POINTS; k++) total[k] += 20 * Math.log10(mag[k] || 1e-6);
	});
	const pre = eq.enabled ? eq.preamp : 0;

	g.beginPath();
	for (let k = 0; k < POINTS; k++) {
		const px = (k / (POINTS - 1)) * w;
		const py = y(Math.max(-15, Math.min(15, total[k] + pre)));
		if (k === 0) g.moveTo(px, py);
		else g.lineTo(px, py);
	}
	g.strokeStyle = eq.enabled ? accent : grid;
	g.lineWidth = 2;
	g.stroke();
	g.lineTo(w, h);
	g.lineTo(0, h);
	g.closePath();
	const grad = g.createLinearGradient(0, 0, 0, h);
	grad.addColorStop(0, eq.enabled ? accent + "55" : "transparent");
	grad.addColorStop(1, "transparent");
	g.fillStyle = grad;
	g.fill();
}

watch(
	() => [eq.gains.slice(), eq.preamp, eq.enabled, player.eqOpen],
	() => nextTick(draw),
	{ deep: true, immediate: true }
);
window.addEventListener("resize", draw);
onBeforeUnmount(() => window.removeEventListener("resize", draw));

function onBand(i: number, e: Event) {
	eq.setBand(i, Number((e.target as HTMLInputElement).value));
}
function resetBand(i: number) {
	eq.setBand(i, 0);
}
function savePreset() {
	if (eq.savePreset(newPresetName.value)) {
		newPresetName.value = "";
		savingPreset.value = false;
	}
}
function close() {
	player.eqOpen = false;
}
</script>

<template>
	<Transition name="dj-modal">
		<div v-if="player.eqOpen" class="dj-modal-backdrop" @mousedown.self="close">
			<div class="dj-eq" role="dialog" aria-label="Equalizer">
				<header class="dj-eq__head">
					<div class="dj-eq__title">
						<label class="dj-switch">
							<input type="checkbox" :checked="eq.enabled" @change="eq.setEnabled(($event.target as HTMLInputElement).checked)" />
							<span></span>
						</label>
						<h3>Equalizer</h3>
						<span class="dj-eq__bands">18-band</span>
					</div>
					<div class="dj-eq__presets">
						<select :value="eq.presetName" @change="eq.loadPreset(($event.target as HTMLSelectElement).value)">
							<option v-if="eq.presetName === 'Custom'" value="Custom">Custom</option>
							<optgroup label="Presets">
								<option v-for="p in eq.presets.filter((p) => p.builtIn)" :key="p.name" :value="p.name">{{ p.name }}</option>
							</optgroup>
							<optgroup v-if="eq.customPresets.length" label="My Presets">
								<option v-for="p in eq.customPresets" :key="p.name" :value="p.name">{{ p.name }}</option>
							</optgroup>
						</select>
						<template v-if="savingPreset">
							<input
								v-model="newPresetName"
								class="dj-eq__name"
								type="text"
								placeholder="Preset name"
								autofocus
								@keyup.enter="savePreset"
								@keyup.esc="savingPreset = false"
							/>
							<button class="dj-btn dj-btn--small" @click="savePreset">Save</button>
						</template>
						<button v-else class="dj-btn dj-btn--small dj-btn--ghost" @click="savingPreset = true">Save as…</button>
						<button v-if="isCustomPreset" class="dj-btn dj-btn--small dj-btn--ghost" @click="eq.deletePreset(eq.presetName)">
							Delete
						</button>
						<button class="dj-btn dj-btn--small dj-btn--ghost" @click="eq.reset()">Reset</button>
					</div>
					<button class="dj-iconbtn dj-iconbtn--sm" title="Close" @click="close">
						<DjIcon name="close" :size="16" />
					</button>
				</header>

				<canvas ref="canvas" class="dj-eq__curve"></canvas>

				<div class="dj-eq__sliders" :class="{ 'is-off': !eq.enabled }">
					<div class="dj-eq__band dj-eq__band--pre">
						<span class="dj-eq__val">{{ eq.preamp > 0 ? "+" : "" }}{{ eq.preamp.toFixed(1) }}</span>
						<input
							type="range"
							class="dj-vslider"
							:min="EQ_MIN_DB"
							:max="EQ_MAX_DB"
							step="0.5"
							:value="eq.preamp"
							aria-label="Preamp"
							@input="eq.setPreamp(Number(($event.target as HTMLInputElement).value))"
							@dblclick="eq.setPreamp(0)"
						/>
						<span class="dj-eq__freq">Preamp</span>
					</div>
					<div class="dj-eq__scale">
						<span>+12 dB</span><span>0 dB</span><span>-12 dB</span>
					</div>
					<div v-for="(f, i) in EQ_FREQUENCIES" :key="f" class="dj-eq__band">
						<span class="dj-eq__val">{{ eq.gains[i] > 0 ? "+" : "" }}{{ eq.gains[i].toFixed(1) }}</span>
						<input
							type="range"
							class="dj-vslider"
							:min="EQ_MIN_DB"
							:max="EQ_MAX_DB"
							step="0.5"
							:value="eq.gains[i]"
							:aria-label="`${labels[i]} Hz`"
							:style="{ '--fill': ((eq.gains[i] - EQ_MIN_DB) / (EQ_MAX_DB - EQ_MIN_DB)) * 100 + '%' }"
							@input="onBand(i, $event)"
							@dblclick="resetBand(i)"
						/>
						<span class="dj-eq__freq">{{ labels[i] }}</span>
					</div>
				</div>
				<p class="dj-eq__hint">Double-click a slider to reset it. Settings are saved in this browser and apply to everything you play.</p>
			</div>
		</div>
	</Transition>
</template>

<style>
.dj-modal-backdrop {
	position: fixed;
	inset: 0;
	z-index: 70;
	background: rgba(0, 0, 0, 0.35);
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 20px;
}
.dj-modal-enter-active,
.dj-modal-leave-active {
	transition: opacity 0.2s;
}
.dj-modal-enter-active .dj-eq,
.dj-modal-leave-active .dj-eq {
	transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.dj-modal-enter-from,
.dj-modal-leave-to {
	opacity: 0;
}
.dj-modal-enter-from .dj-eq,
.dj-modal-leave-to .dj-eq {
	transform: scale(0.96);
}
.dj-eq {
	width: min(980px, 100%);
	max-height: 100%;
	overflow: auto;
	background: var(--popover-bg);
	backdrop-filter: blur(30px) saturate(180%);
	-webkit-backdrop-filter: blur(30px) saturate(180%);
	border: 1px solid var(--hairline);
	border-radius: 14px;
	box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
	padding: 16px 20px 14px;
	color: var(--text-primary);
}
.dj-eq__head {
	display: flex;
	align-items: center;
	gap: 16px;
	flex-wrap: wrap;
}
.dj-eq__title {
	display: flex;
	align-items: center;
	gap: 10px;
}
.dj-eq__title h3 {
	margin: 0;
	font-size: 17px;
	font-weight: 700;
}
.dj-eq__bands {
	font-size: 11px;
	color: var(--text-tertiary);
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.05em;
}
.dj-eq__presets {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 8px;
}
.dj-eq__presets select {
	width: 190px !important;
	min-height: 30px !important;
	line-height: 30px !important;
	border-radius: 7px !important;
	font-size: 13px;
}
.dj-eq__name {
	width: 150px !important;
	min-height: 30px !important;
	line-height: 30px !important;
	font-size: 13px;
	border-radius: 7px !important;
	padding: 0 10px !important;
}
.dj-eq__curve {
	display: block;
	width: 100%;
	height: 110px;
	margin: 14px 0 6px;
	border-radius: 8px;
	background: var(--lcd-bg);
}
.dj-eq__sliders {
	display: flex;
	align-items: stretch;
	justify-content: space-between;
	gap: 2px;
	padding: 8px 0 0;
	transition: opacity 0.2s;
}
.dj-eq__sliders.is-off {
	opacity: 0.45;
}
.dj-eq__band {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	flex: 1;
	min-width: 32px;
}
.dj-eq__band--pre {
	margin-right: 4px;
	padding-right: 8px;
	border-right: 1px solid var(--hairline);
}
.dj-eq__scale {
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	font-size: 9px;
	color: var(--text-tertiary);
	padding: 22px 4px 24px 0;
	text-align: right;
	white-space: nowrap;
}
.dj-eq__val {
	font-size: 10px;
	color: var(--text-secondary);
	font-variant-numeric: tabular-nums;
	height: 14px;
}
.dj-eq__freq {
	font-size: 10.5px;
	font-weight: 600;
	color: var(--text-secondary);
}
.dj-vslider {
	-webkit-appearance: none;
	appearance: none;
	writing-mode: vertical-lr;
	direction: rtl;
	width: 22px;
	height: 190px;
	background: transparent;
	cursor: pointer;
	margin: 0;
	min-height: 0 !important;
	padding: 0 !important;
}
.dj-vslider::-webkit-slider-runnable-track {
	width: 4px;
	border-radius: 2px;
	background: linear-gradient(to top, var(--slider-track) 0%, var(--slider-track) 100%);
}
.dj-vslider::-moz-range-track {
	width: 4px;
	border-radius: 2px;
	background: var(--slider-track);
}
.dj-vslider::-webkit-slider-thumb {
	-webkit-appearance: none;
	width: 20px;
	height: 12px;
	margin-left: -8px;
	border-radius: 4px;
	background: #fff;
	border: 0;
	box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.25), 0 2px 5px rgba(0, 0, 0, 0.35);
}
.dj-vslider::-moz-range-thumb {
	width: 20px;
	height: 12px;
	border-radius: 4px;
	background: #fff;
	border: 0;
	box-shadow: 0 2px 5px rgba(0, 0, 0, 0.35);
}
.dj-vslider:focus {
	outline: none;
}
.dj-vslider:focus-visible::-webkit-slider-thumb {
	box-shadow: 0 0 0 3px var(--accent);
}
.dj-eq__hint {
	margin: 12px 0 0;
	font-size: 11px;
	color: var(--text-tertiary);
}

/* switch */
.dj-switch {
	position: relative;
	width: 38px;
	height: 22px;
	display: inline-block;
	flex-shrink: 0;
}
.dj-switch input {
	opacity: 0;
	width: 0;
	height: 0;
	position: absolute;
}
.dj-switch span {
	position: absolute;
	inset: 0;
	border-radius: 11px;
	background: var(--slider-track);
	cursor: pointer;
	transition: background 0.2s;
}
.dj-switch span::before {
	content: "";
	position: absolute;
	width: 18px;
	height: 18px;
	left: 2px;
	top: 2px;
	border-radius: 50%;
	background: #fff;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
	transition: transform 0.2s;
}
.dj-switch input:checked + span {
	background: #34c759;
}
.dj-switch input:checked + span::before {
	transform: translateX(16px);
}
@media (max-width: 767px) {
	.dj-eq__sliders {
		overflow-x: auto;
	}
	.dj-eq__scale {
		display: none;
	}
}
</style>
