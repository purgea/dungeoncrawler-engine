<script setup>
import { watch, computed, onMounted, onUnmounted, ref } from 'vue';
import painting from '../../menu/pandemonium.jpg';
import { applyPreferences, desktop, settings } from '../game/Preferences.js';
import { bindable, GRAPHICS_QUALITY_OPTIONS, keyLabel, normalizeSettings, ranges } from '../game/RunState.js';

const emit = defineEmits(['close']);
const draft = ref(normalizeSettings(settings.value));
const tab = ref('Display');
const binding = ref('');
const error = ref('');
const saving = ref(false);
const panel = ref(null);
const monitors = ref([]);
const selected = computed(() => monitors.value.find(m => m.id === draft.value.monitor)
    ?? monitors.value.find(m => m.current) ?? monitors.value[0]);
const preview = ref(null);
const seconds = ref(15);
let timer, unsubscribe;
function displayChanged(next) {
    const current = settings.value;
    const monitor = current.monitor || monitors.value.find(m => m.current)?.id;
    return next.monitor !== monitor || next.fullscreen !== current.fullscreen
        || next.resolution !== current.resolution || next.fullResolution !== current.fullResolution
        || next.refreshRate !== current.refreshRate || next.graphics.quality !== current.graphics.quality
        || next.graphics.antialias !== current.graphics.antialias;
}
function validateDisplay() {
    const monitor = selected.value;
    if (!monitor) return;
    const value = draft.value;
    value.monitor = monitor.id;
    if (!monitor.sizes.includes(value.resolution)) value.resolution = 'maximized';
    if (!monitor.modes[value.fullResolution]) value.fullResolution = 'native';
    if (!monitor.canChangeRate || !monitor.modes[monitor.native].includes(value.refreshRate)) value.refreshRate = 0;
}
watch(selected, validateDisplay);
async function loadDisplays() {
    try {
        monitors.value = await window.gameDisplays.list();
        validateDisplay();
    } catch {
        error.value = 'Display detection unavailable. Restart the desktop app.';
    }
}
function resetDefaults() {
    draft.value = normalizeSettings();
    validateDisplay();
}
function undoPreview() {
    clearInterval(timer);
    if (!preview.value) return;
    settings.value = preview.value;
    preview.value = null;
    draft.value = normalizeSettings(settings.value);
    validateDisplay();
}
async function revert() {
    undoPreview();
    await window.gameDisplays.revert();
}
const groups = {
    Display: {
        ...(desktop ? { monitor: 'Monitor', fullscreen: 'Display mode', resolution: 'Resolution', refreshRate: 'Refresh rate' } : {}),
        quality: 'Render scale', antialias: 'Anti-aliasing',
        ...(!desktop ? { brightness: 'Brightness', fov: 'Field of view' } : {}),
    },
    Audio: { muted: 'Mute all', master: 'Master volume', music: 'Music', effects: 'Sound effects' },
    Controls: { sensitivity: 'Mouse sensitivity', invertY: 'Invert vertical look', wheel: 'Scroll to switch weapons' },
    Movement: { forward: 'Move forward', back: 'Move backward', left: 'Strafe left', right: 'Strafe right', interact: 'Use portal' },
    Weapons: { slot1: 'Weapon 1', slot2: 'Weapon 2', slot3: 'Weapon 3', map: 'Dungeon map' },
    HUD: { minimap: 'Minimap', timer: 'Run timer', hudSize: 'Status bar size', crosshair: 'Crosshair', crosshairSize: 'Crosshair size', hitMarker: 'Hit marker' },
    Comfort: { ...(desktop ? { brightness: 'Brightness', fov: 'Field of view' } : {}), bob: 'Weapon bob', flashes: 'Damage, pickup and muzzle flashes', vignette: 'Darkened screen edges' },
};
const hints = {
    Display: desktop ? 'Window sizes fit the work area. Display changes revert after 15 seconds.' : 'Apply updates the current display and saves your preferences.',
    Audio: 'Master volume affects both music and sound effects.',
    Controls: 'Use the mouse to look and the left button to fire. Esc pauses play.',
    Movement: 'Select an action, then press a key. Assigned keys swap places.',
    Weapons: 'Tab always toggles the map. Assigned keys swap places.',
    HUD: 'The expanded map remains available when the minimap is off.',
    Comfort: 'These settings affect the weapon and screen overlays.',
};
const hint = computed(() => error.value || (binding.value
    ? 'Press a letter, number, arrow, Shift or Space. Esc cancels.'
    : desktop && tab.value === 'Display' && draft.value.fullscreen
        ? 'Borderless scales the game image. Refresh rate changes affect the desktop until exit.'
        : hints[tab.value]));
function keydown(event) {
    if (saving.value) return;
    if (preview.value) {
        if (event.key === 'Escape') revert();
        return;
    }
    if (binding.value) {
        event.preventDefault();
        if (event.key === 'Escape') binding.value = '';
        else if (bindable(event.code) && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const keys = draft.value.keys;
            const previous = Object.keys(keys).find(key => keys[key] === event.code);
            if (previous) keys[previous] = keys[binding.value];
            keys[binding.value] = event.code;
            binding.value = '';
        }
    } else if (event.key === 'Escape') emit('close');
}
async function apply() {
    saving.value = true;
    try {
        error.value = '';
        const next = normalizeSettings(draft.value);
        if (desktop && selected.value && !preview.value && displayChanged(next)) {
            const deadline = await window.gameDisplays.preview(next);
            preview.value = settings.value;
            settings.value = next;
            seconds.value = Math.ceil((deadline - Date.now()) / 1000);
            timer = setInterval(() => {
                seconds.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
                if (!seconds.value) undoPreview();
            }, 200);
            return;
        }
        if (preview.value) clearInterval(timer);
        await applyPreferences(next);
        preview.value = null;
        emit('close');
    } catch {
        if (preview.value) await revert();
        error.value = 'Could not apply preferences. Please try again.';
    } finally { saving.value = false; }
}
onMounted(() => {
    if (desktop) {
        unsubscribe = window.gameDisplays?.subscribe(reason => {
            if (reason === 'reverted') undoPreview();
            else loadDisplays();
        });
        loadDisplays();
    }
    panel.value.querySelector('button').focus();
    window.addEventListener('keydown', keydown, true);
});
onUnmounted(() => {
    window.removeEventListener('keydown', keydown, true);
    unsubscribe?.();
    if (preview.value) revert();
});
</script>

<template>
    <svg class="absolute inset-0 z-50" width="100%" height="100%" role="dialog" aria-label="Options">
        <image :href="painting" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/>
        <rect width="100%" height="100%" fill="#100704" opacity=".77"/>
        <svg width="100%" height="100%" viewBox="0 0 960 640">
            <text x="480" y="81" text-anchor="middle" font-family="Cinzel, Georgia" font-size="54" letter-spacing="7" fill="#ffdfad">Options</text>
            <path d="M50 110H910 M50 520H910 M268 134V454" stroke="#b88a58"/>
            <foreignObject x="50" y="128" width="860" height="500">
                <div v-if="preview" class="confirm">
                    <p role="alert">Keep these display settings?</p>
                    <p>Reverting in {{ seconds }} seconds</p>
                    <button :disabled="saving" @click="revert">Revert</button>
                    <button :disabled="saving" @click="apply">Keep changes</button>
                </div>
                <div v-else ref="panel" class="panel" @pointerdown="binding = ''">
                    <nav>
                        <button v-for="(_, name) in groups" :key="name" :aria-pressed="tab === name"
                            @click="tab = name">{{ name }}</button>
                    </nav>
                    <section :key="tab">
                        <label v-for="(label, key) in groups[tab]" :key="key">
                            {{ label }}
                            <select v-if="key === 'monitor'" v-model="draft.monitor" :disabled="!selected">
                                <option v-for="(monitor, index) in monitors" :key="monitor.id" :value="monitor.id">{{ index + 1 }} · {{ monitor.label }}</option>
                            </select>
                            <select v-else-if="key === 'fullscreen'" v-model="draft.fullscreen" :disabled="!selected">
                                <option :value="false">Windowed</option>
                                <option :value="true">Borderless fullscreen</option>
                            </select>
                            <select v-else-if="key === 'resolution' && draft.fullscreen" v-model="draft.fullResolution" :disabled="!selected">
                                <option value="native">Native · {{ selected?.native }}</option>
                                <option v-for="size in Object.keys(selected?.modes ?? {}).filter(s => s !== selected.native)" :key="size" :value="size">{{ size.replace('x', ' × ') }}</option>
                            </select>
                            <select v-else-if="key === 'resolution'" v-model="draft.resolution" :disabled="!selected">
                                <option value="maximized">Maximized</option>
                                <option v-for="size in selected?.sizes" :key="size" :value="size">{{ size.replace('x', ' × ') }}</option>
                            </select>
                            <template v-else-if="key === 'refreshRate'">
                                <select v-if="draft.fullscreen && draft.fullResolution === 'native' && selected?.canChangeRate" v-model="draft.refreshRate">
                                    <option :value="0">Desktop default</option>
                                    <option v-for="rate in selected.modes[selected.native]" :key="rate" :value="rate">{{ rate }} Hz</option>
                                </select>
                                <small v-else>Desktop {{ selected?.rate ? '· ' + selected.rate + ' Hz' : '' }}</small>
                            </template>
                            <select v-else-if="key === 'quality'" v-model="draft.graphics.quality">
                                <option v-for="choice in GRAPHICS_QUALITY_OPTIONS" :key="choice.id" :value="choice.id">
                                    {{ choice.label }} · {{ choice.scale * 100 }}%
                                </option>
                            </select>
                            <input v-else-if="key === 'antialias'" type="checkbox" v-model="draft.graphics.antialias">
                            <button v-else-if="key in draft.keys" :aria-label="label" @click="binding = key">
                                {{ binding === key ? 'Press key…' : keyLabel(draft.keys[key]) }}
                            </button>
                            <template v-else-if="ranges[key]">
                                <input type="range" :aria-label="label" v-model.number="draft[key]"
                                    :min="ranges[key][1]" :max="ranges[key][2]" :step="ranges[key][3]">
                                <span>{{ key === 'sensitivity' ? draft[key].toFixed(2) : draft[key] + (key === 'fov' ? '°' : '%') }}</span>
                            </template>
                            <input v-else type="checkbox" v-model="draft[key]">
                        </label>
                    </section>
                    <p role="status">{{ hint }}</p>
                    <footer>
                        <button :disabled="saving" @click="resetDefaults">Restore defaults</button>
                        <button :disabled="saving" @click="emit('close')">Cancel</button>
                        <button :disabled="saving" @click="apply">{{ saving ? 'Saving…' : 'Apply' }}</button>
                    </footer>
                </div>
            </foreignObject>
        </svg>
    </svg>
</template>

<style scoped>
.confirm { text-align:center; padding-top:110px }
.confirm p { font:28px Georgia; margin-bottom:26px }
.confirm button { margin:20px; border:1px solid #d99954 }
.panel { color:#f7e7d1; font:22px Georgia,serif; display:grid; grid-template-columns:218px 1fr; grid-template-rows:333px 60px 85px; accent-color:#eab273 }
button,select { cursor:pointer; color:#f3c78e; font:20px Cinzel,Georgia,serif; padding:6px 12px }
button:hover,button[aria-pressed=true],button:focus-visible { color:#fff5d6; background:#a44a2159 }
nav button { display:block; width:95%; text-align:left; height:47px }
section { padding:0 14px 0 43px }
label { display:flex; align-items:center; height:55px; border-bottom:1px solid #bd926841 }
label > :first-child { margin-left:auto }
label button, select { max-width:350px; font:21px Georgia; background:#251309; border:1px solid #95623d; min-width:130px }
select:disabled { opacity:.55; cursor:default }
input { cursor:pointer; width:205px }
input[type=checkbox] { width:24px; height:24px }
span { width:74px; text-align:right; color:#ffd597 }
p,footer { grid-column:1/-1; display:flex; align-items:center; justify-content:center }
p { font:italic 19px Georgia; color:#edcfaa }
footer { gap:32px }
footer button:first-child { margin-right:auto }
footer button:last-child { border:1px solid #d99954; padding:8px 38px }
</style>
