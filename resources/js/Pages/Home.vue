<script setup>
import { router } from '@inertiajs/vue3';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import painting from '../../menu/pandemonium.jpg';
import { GRAPHICS_QUALITY_OPTIONS, readCheckpoint, readSettings, saveSettings, clearCheckpoint } from '../game/RunState.js';

const props = defineProps({ mainMenuMusicUrl: { type: String, default: null }, firstLevelUrl: { type: String, default: '/game?new=1' } });
const checkpoint = ref(readCheckpoint());
const settings = ref(readSettings());
const optionsOpen = ref(false);
const draftGraphics = ref({ ...settings.value.graphics });
function newGame() { clearCheckpoint(); router.visit(props.firstLevelUrl || '/game?new=1'); }
function continueGame() { if (checkpoint.value) router.visit(checkpoint.value.url); }
function openOptions() { draftGraphics.value = { ...settings.value.graphics }; optionsOpen.value = true; }
function closeOptions() { optionsOpen.value = false; }
function applyOptions() {
    settings.value = { ...settings.value, graphics: { ...draftGraphics.value } };
    saveSettings(settings.value);
    optionsOpen.value = false;
}

watch(() => props.mainMenuMusicUrl, (url, _, onCleanup) => {
    if (!url || settings.value.muted) return;

    const music = new Audio(url);
    music.loop = true;
    music.volume = 0.35;
    const gestures = new AbortController();

    // Browsers can block playback until the first user interaction.
    function play() {
        music.play().then(() => gestures.abort()).catch(error => {
            if (error.name !== 'NotAllowedError') gestures.abort();
        });
    }
    for (const event of ['click', 'keydown']) {
        window.addEventListener(event, play, { signal: gestures.signal });
    }
    play();

    onCleanup(() => {
        gestures.abort();
        music.pause();
        music.removeAttribute('src');
        music.load();
    });
}, { immediate: true });

const aspect = ref(window.innerWidth / window.innerHeight);
const narrow = computed(() => aspect.value < 1.12);
const active = ref(0);
const menu = ref(null);
function resize() { aspect.value = window.innerWidth / window.innerHeight; }
onMounted(() => {
    window.addEventListener('resize', resize);
});
onUnmounted(() => {
    window.removeEventListener('resize', resize);
});

function cycleQuality(direction) {
    const choices = GRAPHICS_QUALITY_OPTIONS;
    const index = choices.findIndex(item => item.id === draftGraphics.value.quality);
    draftGraphics.value.quality = choices[(index + direction + choices.length) % choices.length].id;
}
const actions = computed(() => optionsOpen.value ? [
    { label: 'Render scale', value: GRAPHICS_QUALITY_OPTIONS.find(item => item.id === draftGraphics.value.quality).label, run: cycleQuality },
    { label: 'Anti-aliasing', value: draftGraphics.value.antialias ? 'On' : 'Off',
        run: () => { draftGraphics.value.antialias = !draftGraphics.value.antialias; } },
    { label: 'Save options', run: applyOptions },
    { label: 'Back', run: closeOptions },
] : [
    ...(checkpoint.value ? [{ label: 'Continue your journey', run: continueGame }] : []),
    { label: 'New journey', run: newGame },
    { label: 'Options', run: openOptions },
]);

function focusAction(index) {
    active.value = (index + actions.value.length) % actions.value.length;
    menu.value.querySelectorAll('[role=button]')[active.value].focus();
}
async function activate(index, direction = 1) {
    const wasOpen = optionsOpen.value;
    actions.value[index].run(direction);
    if (wasOpen !== optionsOpen.value) {
        await nextTick();
        focusAction(optionsOpen.value ? 0 : actions.value.length - 1);
    }
}
function clickAction(index, event) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    activate(index, event.clientX < left + width / 2 ? -1 : 1);
}
function navigate(event) {
    switch (event.key) {
        case 'ArrowUp': focusAction(active.value - 1); break;
        case 'ArrowDown': focusAction(active.value + 1); break;
        case 'ArrowLeft':
        case 'ArrowRight':
            if (actions.value[active.value].value) activate(active.value, event.key === 'ArrowLeft' ? -1 : 1);
            break;
        case 'Enter':
        case ' ':
            if (!event.repeat) activate(active.value);
            break;
        case 'Escape':
            if (optionsOpen.value) activate(actions.value.length - 1);
            break;
        default: return;
    }
    event.preventDefault();
}
onMounted(() => window.addEventListener('keydown', navigate));
onUnmounted(() => window.removeEventListener('keydown', navigate));
</script>

<template>
    <svg ref="menu" width="100%" height="100%" role="group" :aria-label="optionsOpen ? 'Graphics options' : 'The Ashen Realms main menu'"
        font-family="Cinzel, Georgia, serif" text-anchor="middle" fill="#ffeed1">
        <defs>
            <linearGradient id="shade">
                <stop stop-color="#090504" stop-opacity=".94"/>
                <stop offset=".32" stop-color="#0d0604" stop-opacity=".79"/>
                <stop offset=".69" stop-color="#100503" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="gold" x2="0" y2="1">
                <stop stop-color="#fff6db"/>
                <stop offset=".55" stop-color="#edc18a"/>
                <stop offset="1" stop-color="#aa633a"/>
            </linearGradient>
            <linearGradient id="selection">
                <stop stop-color="#a1370b" stop-opacity="0"/>
                <stop offset=".5" stop-color="#ad4118" stop-opacity=".55"/>
                <stop offset="1" stop-color="#a1370b" stop-opacity="0"/>
            </linearGradient>
            <g id="rule" fill="#e5ab69">
                <path d="M-186 0H-13 M13 0H186 M-9 0L0 -6 9 0 0 6Z" stroke="#bc8048" fill="none"/>
                <path d="M-4 0L0 -3 4 0 0 3Z"/>
            </g>
        </defs>
        <image :href="painting" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/>
        <rect width="100%" height="100%" :fill="narrow ? '#090402a8' : 'url(#shade)'"/>
        <svg :x="narrow ? '0%' : '3%'" :width="narrow ? '100%' : '50%'" height="100%" viewBox="-280 0 560 740">
            <g v-if="!optionsOpen">
                <text y="172" font-size="56" letter-spacing="5">The Ashen</text>
                <text y="260" font-size="99" font-weight="600" fill="url(#gold)" letter-spacing="4">Realms</text>
                <use href="#rule" y="290"/>
                <text y="328" font-size="16" letter-spacing="4" fill="#e1be96">The Ruined Marches</text>
                <text v-if="checkpoint" y="625" font-size="15" fill="#e1be96">Checkpoint · {{ new Date(checkpoint.savedAt).toLocaleDateString() }}</text>
            </g>
            <g v-else>
                <text y="178" font-size="44">Graphics options</text>
                <use href="#rule" y="210"/>
                <text y="253" font-size="17" font-family="Georgia, serif">Changes take effect when you enter the dungeon.</text>
            </g>
            <g v-for="(item, index) in actions" :key="item.label"
                :transform="'translate(0 ' + ((optionsOpen ? 335 : 435) + index * 68) + ')'"
                role="button" tabindex="0" cursor="pointer" :aria-label="[item.label, item.value].join(' ').trim()"
                @focus="active = index" @pointerenter="active = index"
                @click="clickAction(index, $event)">
                <rect x="-240" y="-31" width="480" height="62" :fill="active === index ? 'url(#selection)' : 'transparent'"/>
                <g pointer-events="none" :fill="active === index ? '#fff4da' : '#deb993'">
                    <path v-if="active === index" d="M-235 0l10 -6 10 6 -10 6Z M235 0l-10 -6 -10 6 10 6Z" fill="#ffba64"/>
                    <text v-if="item.value" y="7" font-size="19">‹　{{ item.label }} · {{ item.value }}　›</text>
                    <text v-else y="8" font-size="24" letter-spacing="1">{{ item.label }}</text>
                </g>
            </g>
        </svg>
    </svg>
</template>
