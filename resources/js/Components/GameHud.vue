<script setup>
import { settings } from '../game/Preferences.js';
import PauseMenu from './PauseMenu.vue';
import { computed } from 'vue';
import { formatTime, keyLabel } from '../game/RunState.js';
const props = defineProps({
    status: String, campaign: Object, health: Number, armor: Number, weapon: Object,
    kills: Number, enemyCount: Number, sigils: Number, requiredSigils: Number,
    elapsed: Number, message: String, prompt: String, damageFlash: Number,
    hitFlash: Number, pickupFlash: Number, encounter: Object, boss: Object,
});
const emit = defineEmits(['resume', 'restart', 'next', 'home']);
const overlay = computed(() => ['dead', 'complete'].includes(props.status));
const finished = computed(() => props.status === 'complete' && !props.campaign?.nextLevelUrl);
const title = computed(() => props.status === 'dead' ? 'Claimed by the dark' : finished.value ? 'The curse is broken' : 'The seal is broken');
const subtitle = computed(() => props.status === 'dead' ? 'The stones remember. Rise, and try again.' : finished.value ? 'The final gate stands open. Dawn returns to the Ashen Realms.' : 'Another threshold crossed. The darkness retreats.');
const selectedWeapon = computed(() => props.weapon?.weapons?.find((entry) => entry.id === props.weapon?.id) || props.weapon || {});
const infiniteWeapon = computed(() => Number(selectedWeapon.value.cost ?? 0) === 0);
</script>

<template>
    <PauseMenu v-if="status === 'ready' || status === 'paused'" :paused="status === 'paused'"
        :campaign="campaign" :encounter="encounter" :required-sigils="requiredSigils"
        @resume="emit('resume')" @restart="emit('restart')"
        @home="emit('home')" />
    <div v-else-if="status !== 'loading'" class="game-hud" :class="{ 'low-health': health <= 25 }">
        <div v-if="settings.timer && status === 'playing'" class="absolute top-4 left-1/2 -translate-x-1/2">{{ formatTime(elapsed) }}</div>
        <div v-if="settings.vignette" class="screen-vignette" />
        <div v-if="settings.flashes" class="damage-veil" :style="{ opacity: damageFlash }" />
        <div v-if="settings.flashes" class="pickup-veil" :style="{ opacity: pickupFlash }" />
        <div v-if="status === 'playing' && settings.crosshair" class="crosshair" :style="{ zoom: settings.crosshairSize / 100 }" :class="{ 'crosshair-hit': settings.hitMarker && hitFlash > 0 }"><i /><i /><i /><i /><b /></div>
        <Transition name="notice"><div v-if="message && status === 'playing'" :key="message" class="game-notice" role="status">{{ message }}</div></Transition>
        <div v-if="prompt && status === 'playing'" class="interaction-prompt"><kbd>{{ keyLabel(settings.keys.interact) }}</kbd> {{ prompt }}</div>
        <footer class="status-bar" :style="{ zoom: settings.hudSize / 100 }">
            <div class="vitals-block">
                <div class="vital health"><span class="vital-symbol">✚</span><div class="vital-content"><div class="vital-reading"><span>VITALITY</span><strong>{{ health }}<small>/100</small></strong></div><div class="meter"><i :style="{ width: `${health}%` }" /></div></div></div>
                <div class="armor-reading"><span>◇</span> {{ armor }} <small>ARMOR</small></div>
            </div>
            <div class="sigil-block">
                <div v-if="encounter" class="sigil-row"><span class="sigil-gem" :class="{ collected: boss?.state === 'defeated' }">◇</span></div>
                <div v-else class="sigil-row"><span v-for="n in requiredSigils" :key="n" class="sigil-gem" :class="{ collected: n <= sigils }">◆</span></div>
                <p>{{ encounter ? boss?.state === 'defeated' ? 'DAWN GATE OPEN' : 'DEFEAT THE WARDEN' : sigils === requiredSigils ? 'GATE UNSEALED' : `${sigils} / ${requiredSigils} SIGILS` }}</p>
            </div>
            <div class="weapon-block">
                <div class="weapon-reading"><span>{{ weapon?.name || 'Unknown relic' }}</span><strong>{{ infiniteWeapon ? '∞' : weapon?.mana ?? 0 }}<small>{{ infiniteWeapon ? 'AETHER' : 'MANA' }}</small></strong></div>
            </div>
        </footer>
    </div>
    <section v-if="overlay" class="game-overlay" :class="{ 'death-overlay': status === 'dead' }" aria-labelledby="overlay-title">
        <div class="overlay-panel">
            <div class="ornament" aria-hidden="true"><span />✦<span /></div>
            <p class="eyebrow">{{ status === 'dead' ? 'Your journey is not over' : finished ? 'Campaign complete' : `Chapter ${campaign?.levelNumber} complete` }}</p>
            <h2 id="overlay-title">{{ title }}</h2>
            <p class="overlay-subtitle">{{ subtitle }}</p>
            <div class="results-row"><div><strong>{{ kills }} / {{ enemyCount }}</strong><span>ENEMIES SLAIN</span></div><div v-if="!encounter"><strong>{{ sigils }} / {{ requiredSigils }}</strong><span>SIGILS RECOVERED</span></div><div v-else><strong>{{ boss?.phase === 2 ? 'II' : 'I' }}</strong><span>PHASE REACHED</span></div><div><strong>{{ formatTime(elapsed) }}</strong><span>TIME IN THE DEEP</span></div></div>
            <button v-if="status === 'dead'" class="game-button primary" @click="emit('restart')">Rise again <span>↻</span></button>
            <button v-else-if="!finished" class="game-button primary" @click="emit('next')">Descend to chapter {{ (campaign?.levelNumber || 1) + 1 }} <span>→</span></button>
            <button v-else class="game-button primary" @click="emit('home')">Return to the surface <span>→</span></button>
            <div v-if="!finished" class="overlay-links"><button @click="emit('home')">Main menu</button></div>
        </div>
    </section>
</template>

<style>
.game-hud{position:absolute;inset:0;pointer-events:none;color:#e4dfcc;font-family:Georgia,'Times New Roman',serif;z-index:10;font-variant-numeric:tabular-nums}.screen-vignette{position:absolute;inset:0;box-shadow:inset 0 0 150px 45px #0006;background:linear-gradient(#04070855,transparent 25%,transparent 65%,#03070777)}.low-health .screen-vignette{box-shadow:inset 0 0 150px 35px #610d1655}.damage-veil,.pickup-veil{position:absolute;inset:0;pointer-events:none}.damage-veil{background:radial-gradient(ellipse,transparent 30%,#bd152cbf)}.pickup-veil{background:radial-gradient(ellipse,transparent 40%,#77d5aa60)}.eyebrow{font:10px/1.5 system-ui,sans-serif;text-transform:uppercase;letter-spacing:.23em;color:#b89c66}.crosshair{position:absolute;left:50%;top:50%;width:22px;height:22px;transform:translate(-50%,-50%);filter:drop-shadow(0 0 2px #000)}.crosshair i{position:absolute;background:#e5e3ce99}.crosshair i:nth-child(1){width:1px;height:5px;left:10px;top:0}.crosshair i:nth-child(2){width:1px;height:5px;left:10px;bottom:0}.crosshair i:nth-child(3){height:1px;width:5px;left:0;top:10px}.crosshair i:nth-child(4){height:1px;width:5px;right:0;top:10px}.crosshair b{position:absolute;left:10px;top:10px;width:2px;height:2px;background:#f3ebd3}.crosshair-hit{transform:translate(-50%,-50%) rotate(45deg)}.crosshair-hit i{background:#efa18a}.game-notice{position:absolute;left:50%;top:23%;transform:translateX(-50%);font-size:20px;color:#d8e9c5;text-shadow:0 2px 8px #000;text-align:center;width:80%}.notice-enter-active,.notice-leave-active{transition:opacity .25s}.notice-enter-from,.notice-leave-to{opacity:0}.interaction-prompt{position:absolute;left:50%;top:61%;transform:translateX(-50%);padding:12px 20px;background:#08100dde;border:1px solid #5a77574d;font:13px system-ui;white-space:nowrap}.interaction-prompt kbd{margin-right:9px;color:#d4bb7c}.status-bar{position:absolute;bottom:18px;left:18px;right:18px;display:flex;align-items:flex-end;justify-content:space-between;gap:10px}.vitals-block,.sigil-block,.weapon-block{border:1px solid #b6995e44;background:#07100ddd;box-shadow:0 8px 30px #0008;backdrop-filter:blur(8px)}.vitals-block{display:flex;align-items:center;padding:12px 18px;gap:16px;min-width:280px;max-width:34vw}.vital{display:flex;gap:10px;align-items:center;flex:1;max-width:210px}.vital-symbol{font-size:26px;color:#a65449;text-shadow:0 0 20px #ac3b3140}.vital-content{flex:1}.vital-reading{display:flex;align-items:center;justify-content:space-between;gap:20px}.vital-reading>span,.armor-reading small{font:9px system-ui;letter-spacing:.12em;color:#b4a88b}.vital-reading strong{font:25px Georgia;color:#f0dbb6;line-height:1}.vital-reading small{font:11px system-ui;color:#8a8e7f;margin-left:4px}.meter{height:4px;background:#050807;margin-top:10px;box-shadow:0 0 0 1px #766f5233}.meter i{display:block;height:100%;background:linear-gradient(90deg,#702a31,#b7614c);transition:width .2s}.armor-reading{font-size:22px;display:grid;grid-template-columns:auto auto;align-items:center;gap:2px 6px;color:#9bb9b5}.armor-reading>span{font-size:25px}.armor-reading small{grid-column:1/-1;text-align:center;font-size:8px;color:#8d9f96}.sigil-block{text-align:center;padding:8px 18px;min-width:150px}.sigil-row{height:22px;display:flex;justify-content:center;gap:10px}.sigil-gem{font-size:17px;color:#354940;text-shadow:0 1px #020503}.sigil-gem.collected{color:#b1dfb4;text-shadow:0 0 14px #88ffbd66}.sigil-block p{font:9px system-ui;letter-spacing:.2em;color:#c1b489;margin:3px 0 5px}.weapon-block{padding:10px 18px;min-width:190px;max-width:28vw}.weapon-reading{display:flex;justify-content:space-between;align-items:center;gap:12px}.weapon-reading>span{font-size:16px;color:#ded4b9}.weapon-reading strong{font:25px Georgia;color:#90bbd2;display:flex;gap:7px;align-items:baseline}.weapon-reading small{font:8px system-ui;letter-spacing:.1em;color:#98acb1}.game-overlay{position:absolute;inset:0;z-index:30;background:radial-gradient(ellipse at 50% 35%,#162520e8,#050a09ed 70%);display:flex;justify-content:center;align-items:center;color:#e5d8b7;backdrop-filter:blur(7px);overflow:auto;padding:32px 20px}.overlay-panel{max-width:570px;width:100%;text-align:center}.ornament{display:flex;align-items:center;justify-content:center;gap:18px;color:#b5a171;font-size:30px;margin-bottom:23px}.ornament span{height:1px;width:68px;background:linear-gradient(90deg,transparent,#958152)}.ornament span:last-child{transform:rotate(180deg)}.overlay-panel h2{font:46px/1.1 Georgia;margin:13px 0 18px;letter-spacing:-.03em;color:#efe3c4;text-shadow:0 4px 40px #b69d5322}.overlay-subtitle{font:13px/1.8 system-ui;color:#99aa9c;max-width:410px;margin:0 auto}.game-button{border:1px solid #bfa56b77;display:flex;align-items:center;justify-content:center;gap:30px;padding:17px 24px;font:11px system-ui;text-transform:uppercase;letter-spacing:.16em;cursor:pointer;transition:background .2s,color .2s}.game-button.primary{background:linear-gradient(110deg,#bda16b,#d1b780);color:#1d241b;max-width:420px;width:100%;margin:25px auto 0;box-shadow:0 0 40px #9d864016}.game-button.primary:hover{background:#e0c992}.game-button:focus-visible,.overlay-links button:focus-visible,.game-button span{font-size:19px;line-height:1}.overlay-links{display:flex;gap:30px;justify-content:center;margin-top:27px}.overlay-links button{font:10px system-ui;color:#96a78e;cursor:pointer;letter-spacing:.08em;text-transform:uppercase;padding:5px}.overlay-links button:hover{color:#e4d7b3}.results-row{display:flex;justify-content:center;gap:40px;margin:35px 0}.results-row>div{display:flex;flex-direction:column;gap:10px}.results-row strong{font:27px Georgia;color:#d5c396}.results-row span{font:8px system-ui;letter-spacing:.08em;color:#8f9d8f}.death-overlay{background:radial-gradient(ellipse at 50% 35%,#2e1719ec,#090708f2 75%)}.death-overlay .overlay-panel h2{color:#e5b8a2}
@media(max-width:800px){.status-bar{left:12px;right:12px;bottom:12px;gap:6px}.vitals-block{padding:9px;gap:8px;min-width:0;max-width:none;flex:1}.vital{gap:8px}.vital-symbol{font-size:23px}.vital-reading>span{display:none}.vital-reading strong{font-size:24px}.armor-reading{font-size:16px}.weapon-block{padding:9px;min-width:0;max-width:none;flex:1}.weapon-reading>span{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.weapon-reading strong{font-size:24px}.sigil-block{min-width:0;padding-left:10px;padding-right:10px;flex:0 0 auto}.sigil-row{gap:8px}.overlay-panel h2{font-size:37px}.game-notice{font-size:17px}.results-row{gap:22px}}
@media(max-height:650px){.game-overlay{padding:18px}.ornament{margin-bottom:10px;font-size:20px}.overlay-panel h2{font-size:34px;margin:7px 0 10px}.game-button.primary{margin-top:16px;padding:13px}.overlay-links{margin-top:15px}.results-row{margin:22px 0}}
</style>
