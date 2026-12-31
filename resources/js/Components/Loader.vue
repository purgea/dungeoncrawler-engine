<script setup>
import { computed, ref } from 'vue';
import painting from '../../menu/wrath.webp';

const isVisible = ref(true);
const message = ref('Preparing dungeon engine...');
const error = ref('');

const lines = computed(() => String(error.value).match(/.{1,54}(?:\s|$)|.{1,54}/g) || []);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function setMessage(nextMessage) {
    message.value = nextMessage;
    error.value = '';
    isVisible.value = true;
}

function hide() {
    isVisible.value = false;
}

function fail(nextError) {
    message.value = 'Dungeon generation failed';
    error.value = nextError?.message || nextError || 'The dungeon could not be generated.';
    isVisible.value = true;
}

defineExpose({
    setMessage,
    hide,
    fail,
});
</script>

<template>
    <svg v-if="isVisible" class="absolute inset-0 z-50" width="100%" height="100%" role="status"
        aria-live="polite" font-family="Cinzel, Georgia, serif" text-anchor="middle" fill="#ffebc9" @click.stop>
        <defs>
            <linearGradient id="descent" x2="0" y2="1">
                <stop stop-color="#100906" stop-opacity=".2"/>
                <stop offset=".46" stop-color="#100906" stop-opacity=".05"/>
                <stop offset=".8" stop-color="#080403" stop-opacity=".92"/>
                <stop offset="1" stop-color="#080403"/>
            </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="#080403"/>
        <image :href="painting" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"/>
        <rect width="100%" height="100%" :fill="error ? '#090403db' : 'url(#descent)'"/>
        <svg v-if="!error" y="60%" height="40%" width="100%" viewBox="-300 0 600 240">
            <g transform="translate(0 82)" stroke="#e6af71" fill="none" aria-hidden="true">
                <path d="M-200 0H-40L-33 -4L-26 0L-33 4L-40 0 M200 0H40L33 -4L26 0L33 4L40 0"/>
                <g>
                    <animateTransform v-if="!reducedMotion" attributeName="transform" type="rotate"
                        from="0" to="360" dur="6s" repeatCount="indefinite"/>
                    <path d="M0 -20L20 0L0 20L-20 0Z M-12 -12H12V12H-12Z"/>
                </g>
                <path d="M0 -8L4 0L0 8L-4 0Z" fill="#ffda9a"/>
            </g>
            <text y="148" font-size="24" letter-spacing="2">{{ message }}</text>
        </svg>
        <svg v-else width="100%" height="100%" :viewBox="'-320 -70 640 ' + Math.max(160, lines.length * 26 + 100)">
            <text font-size="28" fill="#ffa584">{{ message }}</text>
            <text v-for="(line, i) in lines" :key="i" :y="42 + i * 26" font-family="Georgia, serif" font-size="19">{{ line }}</text>
        </svg>
    </svg>
</template>
