<script setup>
import Options from '../Components/Options.vue';
import { desktop, settings } from '../game/Preferences.js';
import { router } from '@inertiajs/vue3';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import painting from '../../menu/pandemonium.jpg';
import { channelGain, readCheckpoint, clearCheckpoint } from '../game/RunState.js';

const props = defineProps({ mainMenuMusicUrl: { type: String, default: null }, firstLevelUrl: { type: String, default: '/game?new=1' } });
const checkpoint = ref(readCheckpoint());
const optionsOpen = ref(false);
const leaving = ref(false);
function enter(url) {
    leaving.value = true;
    router.visit(url, { onFinish: () => { leaving.value = false; } });
}
function newGame() { clearCheckpoint(); enter(props.firstLevelUrl || '/game?new=1'); }
function continueGame() { if (checkpoint.value) enter(checkpoint.value.url); }
function openOptions() { optionsOpen.value = true; }

const exitFailed = ref(false);
async function exitGame() {
    if (leaving.value) return;
    leaving.value = true;
    exitFailed.value = false;
    try {
        const response = await fetch('/quit', {
            method: 'POST',
            headers: { 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content },
        });
        exitFailed.value = response.status !== 204;
    } catch {
        exitFailed.value = true;
    } finally {
        if (exitFailed.value) leaving.value = false;
    }
}

const gain = computed(() => channelGain(settings.value, 'music'));
watch(() => leaving.value || !gain.value ? null : props.mainMenuMusicUrl, (url, _, onCleanup) => {
    if (!url) return;

    const music = new Audio(url);
    music.loop = true;
    const stopVolume = watch(gain, value => { music.volume = 0.35 * value; }, { immediate: true });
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
        stopVolume();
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

const actions = computed(() => [
    ...(checkpoint.value ? [{ label: 'Continue your journey', run: continueGame }] : []),
    { label: 'New journey', run: newGame },
    { label: 'Options', run: openOptions },
    ...(desktop ? [{ label: 'Exit Game', run: exitGame }] : []),
]);

function focusAction(index) {
    active.value = (index + actions.value.length) % actions.value.length;
    menu.value.querySelectorAll('[role=button]')[active.value].focus();
}
function navigate(event) {
    if (optionsOpen.value) return;
    switch (event.key) {
        case 'ArrowUp': focusAction(active.value - 1); break;
        case 'ArrowDown': focusAction(active.value + 1); break;
        case 'Enter':
        case ' ':
            if (!event.repeat) actions.value[active.value].run();
            break;
        default: return;
    }
    event.preventDefault();
}
onMounted(() => window.addEventListener('keydown', navigate));
onUnmounted(() => window.removeEventListener('keydown', navigate));
</script>

<template>
    <Options v-if="optionsOpen" @close="optionsOpen = false"/>
    <svg v-else ref="menu" width="100%" height="100%" role="group" aria-label="The Ashen Realms main menu"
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
            <g>
                <text y="172" font-size="56" letter-spacing="5">The Ashen</text>
                <text y="260" font-size="99" font-weight="600" fill="url(#gold)" letter-spacing="4">Realms</text>
                <use href="#rule" y="290"/>
                <text y="328" font-size="16" letter-spacing="4" fill="#e1be96">The Ruined Marches</text>
                <text v-if="exitFailed" y="703" font-size="15" role="alert">Could not exit. Please try again.</text>
                <text v-if="checkpoint" y="665" font-size="15" fill="#e1be96">Checkpoint · {{ new Date(checkpoint.savedAt).toLocaleDateString() }}</text>
            </g>
            <g v-for="(item, index) in actions" :key="item.label"
                :transform="'translate(0 ' + ((actions.length === 4 ? 400 : 435) + index * 68) + ')'"
                role="button" tabindex="0" cursor="pointer" style="outline: none" :aria-label="item.label"
                @focus="active = index" @pointerenter="active = index"
                @click="item.run()">
                <rect x="-240" y="-31" width="480" height="62" :fill="active === index ? 'url(#selection)' : 'transparent'"/>
                <g pointer-events="none" :fill="active === index ? '#fff4da' : '#deb993'">
                    <text y="8" font-size="24" letter-spacing="1">{{ item.label }}</text>
                </g>
            </g>
        </svg>
    </svg>
</template>
