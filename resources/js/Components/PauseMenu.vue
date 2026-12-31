<script setup>
import { settings } from '../game/Preferences.js';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import painting from '../../menu/isle.webp';

import Options from './Options.vue';
import { keyLabel } from '../game/RunState.js';

const props = defineProps({
    paused: Boolean, campaign: Object, encounter: Object, requiredSigils: Number,
});
const optionsOpen = ref(false);
function activate(id) {
    if (id === 'options') optionsOpen.value = true;
    else emit(id);
}
const emit = defineEmits(['resume', 'restart', 'home']);
const narrow = ref(false);
const active = ref('resume');
const menu = ref(null);
const title = computed(() => props.paused ? 'Paused' : props.encounter?.title || 'The Ruined Marches');
const actions = computed(() => [
    { id: 'resume', label: props.paused ? 'Resume' : props.encounter ? 'Enter the sanctum' : 'Enter the dungeon' },
    { id: 'options', label: 'Options' },
    ...(props.paused ? [{ id: 'restart', label: 'Restart chapter' }] : []),
    { id: 'home', label: 'Main menu' },
]);

function resize() { narrow.value = window.innerWidth < window.innerHeight * 1.15; }
function navigate(event) {
    if (optionsOpen.value) return;
    const index = actions.value.findIndex(item => item.id === active.value);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const count = actions.value.length;
        const next = (index + count + (event.key === 'ArrowUp' ? -1 : 1)) % count;
        menu.value.querySelectorAll('[tabindex]')[next].focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
        if (!event.repeat) activate(active.value);
    } else return;
    event.preventDefault();
}
onMounted(() => {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', navigate);
});
onUnmounted(() => {
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', navigate);
});
</script>

<template>
    <Options v-if="optionsOpen" @close="optionsOpen = false"/>
    <svg v-else ref="menu" class="absolute inset-0 z-50" width="100%" height="100%" fill="#ffedce"
        font-family="Cinzel, Georgia, serif" text-anchor="middle" role="group" :aria-label="title">
        <defs>
            <linearGradient id="island-shade">
                <stop stop-color="#0a0908" stop-opacity="0"/>
                <stop offset=".36" stop-color="#100b08" stop-opacity=".12"/>
                <stop offset=".64" stop-color="#0b0806" stop-opacity=".86"/>
                <stop offset="1" stop-color="#080604" stop-opacity=".97"/>
            </linearGradient>
            <linearGradient id="pause-focus">
                <stop stop-color="#ca6f2b" stop-opacity="0"/>
                <stop offset=".5" stop-color="#ca6f2b" stop-opacity=".34"/>
                <stop offset="1" stop-color="#ca6f2b" stop-opacity="0"/>
            </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="#100b08"/>
        <image :href="painting" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/>
        <rect width="100%" height="100%" :fill="narrow ? '#080503bf' : 'url(#island-shade)'"/>
        <svg :x="narrow ? '0%' : '49%'" :width="narrow ? '100%' : '50%'" height="100%" viewBox="-300 0 600 760">
            <text y="93" fill="#e7bd87" font-size="17" letter-spacing="4">Chapter {{ campaign?.levelNumber || 1 }} / {{ campaign?.totalLevels || 4 }}</text>
            <text y="169" :font-size="paused ? 73 : Math.min(43, 750 / title.length)">{{ title }}</text>
            <path d="M-208 201H-15 M15 201H208 M0 194L10 201L0 208L-10 201Z" stroke="#cf995e" fill="none"/>
            <text y="248" font-family="Georgia, serif" font-size="19">{{ encounter ? 'The last oathkeeper waits beyond the final threshold.' : `Recover the ${requiredSigils} sigils. Unseal the gate. Survive the descent.` }}</text>
            <g v-for="(item, i) in actions" :key="item.id" :transform="'translate(0 ' + (316 + i * 62) + ')'"
                role="button" tabindex="0" :aria-label="item.label" cursor="pointer"
                @pointerenter="active = item.id" @focus="active = item.id"
                @click="activate(item.id)">
                <rect x="-250" y="-30" width="500" height="60" :fill="active === item.id ? 'url(#pause-focus)' : 'transparent'"/>
                <g pointer-events="none" :fill="active === item.id ? '#fff4da' : '#e1be96'">
                    <text y="8" font-size="23" letter-spacing="1">{{ item.label }}</text>
                </g>
            </g>
            <g font-family="Georgia, serif" font-size="17" fill="#dec7a7">
                <text y="636">{{ ['forward','left','back','right'].map(k => keyLabel(settings.keys[k])).join(' ') }} · Move　　 Mouse · Look and fire　　 {{ keyLabel(settings.keys.interact) }} · Portal</text>
                <text y="663">{{ ['slot1','slot2','slot3'].map(k => keyLabel(settings.keys[k])).join(' ') }}{{ settings.wheel ? ' or scroll' : '' }} · Weapons　　 Tab · Dungeon map</text>
                <text v-if="!encounter" y="707" font-style="italic" font-size="16">Progress saves at chapter start. Your wand never runs dry.</text>
            </g>
        </svg>
    </svg>
</template>
