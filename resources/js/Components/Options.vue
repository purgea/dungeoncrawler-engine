<script setup>
import { windowSizes } from '../../../nativephp/electron/src/main/windowSize.js';
import { computed, onMounted, onUnmounted, ref } from 'vue';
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
const groups = {
    Display: {
        ...(desktop ? { fullscreen: 'Fullscreen', resolution: 'Window resolution' } : {}),
        quality: 'Render scale', antialias: 'Anti-aliasing', brightness: 'Brightness', fov: 'Field of view',
    },
    Audio: { muted: 'Mute all', master: 'Master volume', music: 'Music', effects: 'Sound effects' },
    Controls: { sensitivity: 'Mouse sensitivity', invertY: 'Invert vertical look', wheel: 'Scroll to switch weapons' },
    Movement: { forward: 'Move forward', back: 'Move backward', left: 'Strafe left', right: 'Strafe right', interact: 'Use portal' },
    Weapons: { slot1: 'Weapon 1', slot2: 'Weapon 2', slot3: 'Weapon 3', map: 'Dungeon map' },
    HUD: { minimap: 'Minimap', timer: 'Run timer', hudSize: 'Status bar size', crosshair: 'Crosshair', crosshairSize: 'Crosshair size', hitMarker: 'Hit marker' },
    Comfort: { bob: 'Weapon bob', flashes: 'Damage, pickup and muzzle flashes', vignette: 'Darkened screen edges' },
};
const hints = {
    Display: desktop ? 'Fullscreen uses the display size. Oversized windows open maximized.' : 'Apply updates the current display and saves your preferences.',
    Audio: 'Master volume affects both music and sound effects.',
    Controls: 'Use the mouse to look and the left button to fire. Esc pauses play.',
    Movement: 'Select an action, then press a key. Assigned keys swap places.',
    Weapons: 'Tab always toggles the map. Assigned keys swap places.',
    HUD: 'The expanded map remains available when the minimap is off.',
    Comfort: 'These settings affect the weapon and screen overlays.',
};
const hint = computed(() => error.value || (binding.value
    ? 'Press a letter, number, arrow, Shift or Space. Esc cancels.'
    : hints[tab.value]));
function keydown(event) {
    if (saving.value) return;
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
        await applyPreferences(draft.value);
        emit('close');
    } catch {
        error.value = 'Could not save preferences. Please try again.';
    } finally { saving.value = false; }
}
onMounted(() => {
    panel.value.querySelector('button').focus();
    window.addEventListener('keydown', keydown, true);
});
onUnmounted(() => window.removeEventListener('keydown', keydown, true));
</script>

<template>
    <svg class="absolute inset-0 z-50" width="100%" height="100%" role="dialog" aria-label="Options">
        <image :href="painting" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/>
        <rect width="100%" height="100%" fill="#100704" opacity=".77"/>
        <svg width="100%" height="100%" viewBox="0 0 960 640">
            <text x="480" y="81" text-anchor="middle" font-family="Cinzel, Georgia" font-size="54" letter-spacing="7" fill="#ffdfad">Options</text>
            <path d="M50 110H910 M50 520H910 M268 134V454" stroke="#b88a58"/>
            <foreignObject x="50" y="128" width="860" height="500">
                <div ref="panel" class="panel" @pointerdown="binding = ''">
                    <nav>
                        <button v-for="(_, name) in groups" :key="name" :aria-pressed="tab === name"
                            @click="tab = name">{{ name }}</button>
                    </nav>
                    <section :key="tab">
                        <label v-for="(label, key) in groups[tab]" :key="key">
                            {{ label }}
                            <select v-if="key === 'resolution'" v-model="draft.resolution" :disabled="draft.fullscreen">
                                <option value="maximized">Maximized</option>
                                <option v-for="size in windowSizes" :key="size" :value="size">{{ size.replace('x', ' × ') }}</option>
                            </select>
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
                        <button @click="draft = normalizeSettings()">Restore defaults</button>
                        <button :disabled="saving" @click="emit('close')">Cancel</button>
                        <button :disabled="saving" @click="apply">{{ saving ? 'Saving…' : 'Apply' }}</button>
                    </footer>
                </div>
            </foreignObject>
        </svg>
    </svg>
</template>

<style scoped>
.panel { color:#f7e7d1; font:22px Georgia,serif; display:grid; grid-template-columns:218px 1fr; grid-template-rows:333px 60px 85px; accent-color:#eab273 }
button,select { cursor:pointer; color:#f3c78e; font:20px Cinzel,Georgia,serif; padding:6px 12px }
button:hover,button[aria-pressed=true],button:focus-visible { color:#fff5d6; background:#a44a2159 }
nav button { display:block; width:95%; text-align:left; height:47px }
section { padding:0 14px 0 43px }
label { display:flex; align-items:center; height:55px; border-bottom:1px solid #bd926841 }
label > :first-child { margin-left:auto }
label button, select { font:21px Georgia; background:#251309; border:1px solid #95623d; min-width:130px }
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
