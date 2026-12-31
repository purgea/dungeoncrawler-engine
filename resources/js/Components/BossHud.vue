<script setup>
import { computed } from 'vue';
const props = defineProps({ boss: { type: Object, required: true }, encounter: { type: Object, required: true } });
const active = computed(() => !['dormant', 'defeated'].includes(props.boss.state));
const percent = computed(() => Math.max(0, props.boss.health / props.boss.maxHealth * 100));
</script>

<template>
    <div class="encounter-ui" :class="{ kindled: boss.phase === 2, exposed: boss.state === 'recovering' }">
        <div class="arena-controls">TAB <span>MAP</span> <i /> ESC <span>PAUSE</span></div>
        <div class="chapter-caption"><span>THE RUINED MARCHES</span><strong>IV <i /> {{ encounter.title }}</strong></div>
        <section v-if="active" class="boss-health" aria-label="Boss status">
            <div class="boss-heading"><span class="boss-crest" aria-hidden="true">◇</span><div><p>{{ encounter.subtitle }}</p><h2>{{ boss.name }}</h2></div><span class="boss-phase">{{ boss.phase === 1 ? 'I · OATHBOUND' : 'II · UNKINDLED' }}</span></div>
            <div class="boss-meter" role="progressbar" :aria-valuenow="boss.health" :aria-valuemax="boss.maxHealth" :aria-valuemin="0" :aria-label="`${boss.name} health`"><div :style="{ width: `${percent}%` }" /><i /><b /></div>
            <div class="boss-meter-label"><span>{{ Math.ceil(percent) }}%</span></div>
        </section>
        <div v-if="boss.state === 'defeated'" class="arena-objective"><span class="objective-line" />ENTER THE DAWN GATE<span class="objective-line" /></div>
    </div>
</template>

<style scoped>
.encounter-ui{position:absolute;inset:0;pointer-events:none;z-index:12;color:#ece1c6;font-family:Georgia,serif;text-shadow:0 2px 8px #000}.arena-controls{position:absolute;top:34px;right:30px;display:flex;align-items:center;gap:7px;font:9px system-ui;letter-spacing:.09em;color:#ccbd98}.arena-controls span{color:#859799;font-size:8px}.arena-controls i{width:1px;height:10px;background:#50605c;margin:0 5px}.chapter-caption{position:absolute;top:30px;left:30px;display:flex;flex-direction:column;gap:7px}.chapter-caption>span{font:8px system-ui;letter-spacing:.26em;color:#adb7b6}.chapter-caption strong{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:400}.chapter-caption i{width:17px;height:1px;background:#ad8856}.boss-health{position:absolute;top:30px;left:50%;transform:translateX(-50%);width:min(520px,48vw)}.boss-heading{display:flex;align-items:center;gap:13px;margin-bottom:13px}.boss-crest{font-size:35px;color:#b89865}.boss-heading p{margin:0 0 4px;font:8px system-ui;letter-spacing:.18em;text-transform:uppercase;color:#b2ae9e}.boss-heading h2{font:25px Georgia;margin:0;letter-spacing:.03em;color:#f0e3c7}.boss-phase{margin-left:auto;font:8px system-ui;letter-spacing:.14em;color:#d5b484;white-space:nowrap}.boss-meter{height:8px;background:#060b10df;border:1px solid #b79b655e;box-shadow:0 0 0 3px #090e1380,0 6px 24px #000a;position:relative}.boss-meter>div{height:100%;background:linear-gradient(90deg,#622f30,#b46848,#dfac6d);transition:width .15s linear}.boss-meter>i{position:absolute;top:0;left:50%;width:1px;height:100%;background:#090c0ec0}.boss-meter>b{position:absolute;right:-4px;top:0;width:6px;height:6px;transform:rotate(45deg);background:#c5ac76}.boss-meter-label{display:flex;justify-content:flex-end;margin-top:9px;font:7px system-ui;letter-spacing:.18em;color:#b9b5a6}.exposed .boss-meter>div{background:linear-gradient(90deg,#315965,#80c6d5,#d4f6ed)}.exposed .boss-meter-label{color:#a5e2e7}.kindled .boss-phase{color:#f4a277}.arena-objective{position:absolute;top:52px;left:50%;transform:translateX(-50%);display:flex;gap:16px;align-items:center;font:9px system-ui;letter-spacing:.2em;color:#d5c293;white-space:nowrap}.objective-line{width:35px;height:1px;background:#a0844f77}@media(max-width:1100px){.chapter-caption{top:22px;left:20px}.chapter-caption strong{font-size:12px}.chapter-caption>span{font-size:7px}.boss-health{top:70px;width:min(560px,80vw)}.arena-objective{top:90px}}@media(max-width:600px){.arena-controls{top:20px;right:18px;font-size:8px}.arena-controls span{display:none}.boss-health{width:88vw;top:78px}.boss-heading h2{font-size:20px}.boss-phase{font-size:7px}.boss-heading p{font-size:6px}.chapter-caption{top:16px}.arena-objective{font-size:7px}}@media(prefers-reduced-motion:reduce){.boss-meter>div{transition:none}}
</style>
