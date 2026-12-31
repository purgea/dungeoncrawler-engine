<script setup>
import { settings } from '../game/Preferences.js';
import { channelGain } from '../game/RunState.js';
import { onBeforeUnmount, watch } from 'vue';
const props = defineProps({ musicDefinitions: { type: Array, default: () => [] }, active: Boolean });
let soundtrack = null;
function sync() {
    const gain = channelGain(settings.value, 'music');
    if (!props.active || !gain) { soundtrack?.pause(); return; }
    if (!soundtrack) {
        const choices = props.musicDefinitions.filter((entry) => entry.path_url);
        const definition = choices[Math.floor(Math.random() * choices.length)];
        if (!definition) return;
        soundtrack = new Audio(definition.path_url);
        soundtrack.loop = true;
        soundtrack.preload = 'auto';
    }
    // Browsers may withhold autoplay; retry on the next deliberate resume.
    soundtrack.volume = gain;
    soundtrack.play().catch(() => {});
}
watch(() => [props.active, settings.value, props.musicDefinitions], sync, { deep: true, immediate: true });
onBeforeUnmount(() => { soundtrack?.pause(); if (soundtrack) soundtrack.src = ''; soundtrack = null; });
</script>
<template><div hidden /></template>
