<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import painting from '../../menu/isle.webp';

const props = defineProps({
    paused: Boolean, campaign: Object, encounter: Object, requiredSigils: Number,
    muted: Boolean, sensitivity: Number,
});
const emit = defineEmits(['resume', 'mute', 'sensitivity', 'restart', 'home']);
const narrow = ref(false);
const active = ref('resume');
const menu = ref(null);
const title = computed(() => props.paused ? 'Paused' : props.encounter?.title || 'The Ruined Marches');
const actions = computed(() => [
    { id: 'resume', label: props.paused ? 'Resume' : props.encounter ? 'Enter the sanctum' : 'Enter the dungeon' },
    { id: 'mute', label: props.muted ? 'Sound · Off' : 'Sound · On' },
    { id: 'sensitivity', label: 'Mouse sensitivity' },
    ...(props.paused ? [{ id: 'restart', label: 'Restart chapter' }] : []),
    { id: 'home', label: 'Main menu' },
]);

function resize() { narrow.value = window.innerWidth < window.innerHeight * 1.15; }
function setSensitivity(value) {
    emit('sensitivity', Math.max(4, Math.min(28, Math.round(value * 100))) / 100);
}
function slide(event) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - left) / width * 500 - 250;
    setSensitivity(0.16 + x * 0.24 / 320);
}
function navigate(event) {
    const index = actions.value.findIndex(item => item.id === active.value);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const count = actions.value.length;
        const next = (index + count + (event.key === 'ArrowUp' ? -1 : 1)) % count;
        menu.value.querySelectorAll('[tabindex]')[next].focus();
    } else if (active.value === 'sensitivity') {
        if (event.key === 'ArrowLeft') setSensitivity(props.sensitivity - 0.01);
        else if (event.key === 'ArrowRight') setSensitivity(props.sensitivity + 0.01);
        else return;
    } else if (event.key === 'Enter' || event.key === ' ') {
        if (!event.repeat) emit(active.value);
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
    <svg ref="menu" class="absolute inset-0 z-50" width="100%" height="100%" fill="#ffedce"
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
                :role="item.id === 'sensitivity' ? 'slider' : 'button'" tabindex="0" :aria-label="item.label"
                :aria-valuenow="item.id === 'sensitivity' ? sensitivity : undefined"
                :aria-valuemin="item.id === 'sensitivity' ? 0.04 : undefined" :aria-valuemax="item.id === 'sensitivity' ? 0.28 : undefined"
                :cursor="item.id === 'sensitivity' ? 'ew-resize' : 'pointer'"
                @pointerenter="active = item.id" @focus="active = item.id"
                @click="item.id !== 'sensitivity' && emit(item.id)"
                @pointerdown="item.id === 'sensitivity' && ($event.currentTarget.setPointerCapture($event.pointerId), slide($event))"
                @pointermove="item.id === 'sensitivity' && $event.currentTarget.hasPointerCapture($event.pointerId) && slide($event)">
                <rect x="-250" y="-30" width="500" height="60" :fill="active === item.id ? 'url(#pause-focus)' : 'transparent'"/>
                <g pointer-events="none" :fill="active === item.id ? '#fff4da' : '#e1be96'">
                    <path v-if="active === item.id" d="M-224 0l9 -5 9 5 -9 5Z M224 0l-9 -5 -9 5 9 5Z" fill="#ffba64"/>
                    <g v-if="item.id === 'sensitivity'">
                        <text y="-4" font-size="17">{{ item.label }} · {{ sensitivity.toFixed(2) }}</text>
                        <path d="M-160 14H160" stroke="#b38a61" stroke-width="2"/>
                        <path :transform="'translate(' + ((sensitivity - 0.16) * 320 / 0.24) + ' 14)'" d="M-9 0L0 -7L9 0L0 7Z" fill="#ffd28c"/>
                    </g>
                    <text v-else y="8" font-size="23" letter-spacing="1">{{ item.label }}</text>
                </g>
            </g>
            <g font-family="Georgia, serif" font-size="17" fill="#dec7a7">
                <text y="636">WASD  ·  Move　　 Mouse  ·  Look and fire　　 E  ·  Portal</text>
                <text y="663">1–3 or scroll  ·  Weapons　　 Tab  ·  Dungeon map</text>
                <text v-if="!encounter" y="707" font-style="italic" font-size="16">Progress saves at chapter start. Your wand never runs dry.</text>
            </g>
        </svg>
    </svg>
</template>
