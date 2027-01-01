<script setup>
import { settings } from '../game/Preferences.js';
import { watch, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw } from 'vue';
import * as pc from 'playcanvas';
import DungeonRenderer from './DungeonRenderer.vue';
import Enemy from './Enemy.vue';
import Loader from './Loader.vue';
import Minimap from './Minimap.vue';
import Player from './Player.vue';
import Weapon from './Weapon.vue';
import GameHud from './GameHud.vue';
import BossHud from './BossHud.vue';
import { WardenScene } from '../game/WardenScene.js';
import { colorFromRgb, fogTypeFromName } from '../lighting';
import { WorldObjects } from '../game/WorldObjects.js';
import { GameAudio } from '../game/Audio.js';
import { graphicsResolutionScale, channelGain } from '../game/RunState.js';

const emit = defineEmits(['lock-change', 'checkpoint', 'complete', 'restart', 'next', 'home']);
const props = defineProps({
    dungeon: { type: Object, required: true }, campaign: { type: Object, default: () => ({}) },
    initialState: { type: Object, default: () => ({}) },
});
const viewport = ref(null), app = shallowRef(null);
const playerComponent = ref(null), enemyComponent = ref(null), dungeonRenderer = ref(null), loaderComponent = ref(null), weaponComponent = ref(null);
const minimapGrid = shallowRef([]), minimapPlayer = ref(null), minimapRevision = ref(0), markers = ref([]);
const startingWeapon = props.dungeon.definitions?.weapon?.find((definition) => definition.starting) || props.dungeon.definitions?.weapon?.[0] || {};
const maxMana = Number(props.dungeon.definitions?.rule?.find((definition) => definition.id === 'gate')?.max_mana) || 100;
const playerHealth = ref(100), playerArmor = ref(0), weaponState = ref({
    id: startingWeapon.id,
    name: startingWeapon.name,
    mana: maxMana * 0.6,
    maxMana,
    unlocked: startingWeapon.id ? [startingWeapon.id] : [],
    weapons: props.dungeon.definitions?.weapon || [],
});
const status = ref('loading'), elapsed = ref(0), kills = ref(0), sigils = ref(0), mapOpen = ref(false);
const message = ref(''), prompt = ref(''), damageFlash = ref(0), pickupFlash = ref(0), hitFlash = ref(0);
const bossState = shallowRef(null);
const exploredTiles = new Set();
const audio = new GameAudio();
let collisionGrid = [], resizeObserver = null, leftMouseHeld = false, world = null, disposed = false;
let messageTimer = 0, hudTimer = 0, playTime = 0;
let boss = null;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

function notify(text, duration = 3) { message.value = text; messageTimer = duration; }
function snapshot() { return { health: playerHealth.value, armor: playerArmor.value, weapon: weaponComponent.value?.getState?.() || weaponState.value }; }
function tileFromPosition(position) {
    const { tileSize, width, height } = props.dungeon;
    const x = Math.floor(position.x / tileSize + width / 2 + 0.5), y = Math.floor(position.z / tileSize + height / 2 + 0.5);
    return { x, y, floor: collisionGrid[y]?.[x]?.floor ?? 0, yaw: playerComponent.value?.getRotation?.().yaw ?? 0 };
}
function graphicsPixelRatio() {
    return Math.min(window.devicePixelRatio || 1, 1) * graphicsResolutionScale(settings.value.graphics.quality);
}
function revealAroundPlayer(force = false) {
    const camera = playerComponent.value?.getCamera?.();
    if (!camera || !collisionGrid.length) return;
    const tile = tileFromPosition(camera.getPosition());
    const previous = minimapPlayer.value;
    if (!force && previous?.x === tile.x && previous?.y === tile.y && previous?.floor === tile.floor) {
        minimapPlayer.value = { ...previous, yaw: tile.yaw };
        return;
    }
    minimapPlayer.value = tile;
    for (let y = tile.y - 3; y <= tile.y + 3; y++) for (let x = tile.x - 3; x <= tile.x + 3; x++) {
        const cell = collisionGrid[y]?.[x];
        if (Math.hypot(x - tile.x, y - tile.y) <= 3.25 && cell?.walkable && cell.floor === tile.floor) exploredTiles.add(`${cell.floor}:${x}:${y}`);
    }
    minimapRevision.value++;
}
function resizeCanvasToViewport() {
    if (!app.value || !viewport.value) return;
    const width = Math.max(1, viewport.value.clientWidth);
    const height = Math.max(1, viewport.value.clientHeight);
    app.value.resizeCanvas(width, height);
    // PlayCanvas clamps maxPixelRatio to the browser DPR. Set the backing
    // resolution explicitly so Quality can exceed 1x on DPR-1 displays.
    const { fullscreen, fullResolution } = settings.value;
    const ratio = graphicsPixelRatio();
    let baseWidth = width, baseHeight = height;
    if (fullscreen) {
        const dpr = window.devicePixelRatio || 1;
        [baseWidth, baseHeight] = fullResolution === 'native'
            ? [width * dpr, height * dpr] : fullResolution.split('x').map(Number);
    }
    const device = app.value.graphicsDevice;
    device.canvas.style.objectFit = fullscreen ? 'contain' : 'fill';
    device.setResolution(Math.max(1, Math.floor(baseWidth * ratio)), Math.max(1, Math.floor(baseHeight * ratio)));
}
function onPlayerPointerDown(event) {
    if (event.button !== pc.MOUSEBUTTON_LEFT || status.value !== 'playing') return;
    leftMouseHeld = true;
    weaponComponent.value?.fire?.(playerComponent.value?.getCamera?.());
}
function pause() {
    if (status.value === 'playing') status.value = 'paused';
    if (app.value) app.value.gamePaused = true;
    leftMouseHeld = false;
    playerComponent.value?.clearInput?.();
    emit('lock-change', false);
}
function onPlayerLockChange(locked) {
    if (locked && ['ready', 'paused'].includes(status.value)) {
        status.value = 'playing';
        app.value.gamePaused = false;
        emit('lock-change', true);
    } else if (!locked) pause();
}
function resume() {
    if (!['ready', 'paused'].includes(status.value)) return;
    audio.unlock();
    playerComponent.value?.requestLock?.();
}
function releasePointer() {
    leftMouseHeld = false;
    if (app.value) app.value.gamePaused = true;
    playerComponent.value?.clearInput?.();
    if (document.pointerLockElement) document.exitPointerLock?.();
    emit('lock-change', false);
}
function onDeath() {
    status.value = 'dead';
    releasePointer();
}
function completeLevel() {
    if (status.value !== 'playing' || !world?.nearPortal(playerComponent.value.getCamera())) return;
    if (boss && boss.snapshot().state !== 'defeated') {
        notify('The Warden holds the dawn gate. Break his oath to open it.');
        return;
    }
    if (sigils.value < props.dungeon.requiredSigils) {
        notify(`The gate requires ${props.dungeon.requiredSigils - sigils.value} more sigil${props.dungeon.requiredSigils - sigils.value === 1 ? '' : 's'}.`);
        return;
    }
    status.value = 'complete';
    elapsed.value = Math.floor(playTime);
    audio.play('portal');
    releasePointer();
    emit('complete', { ...snapshot(), kills: kills.value, elapsed: playTime });
}
function onPickup(item) {
    let accepted = false, text = '';
    switch (item.type) {
        case 'health': accepted = playerComponent.value.heal(item.amount || 0); text = `+${item.amount || 0} vitality`; break;
        case 'armor': accepted = playerComponent.value.addArmor(item.amount || 0); text = `+${item.amount || 0} armor`; break;
        case 'mana': accepted = Boolean(weaponComponent.value.addMana(item.amount || 0)); text = `+${item.amount || 0} mana`; break;
        case 'weapon':
            accepted = weaponComponent.value.unlockWeapon(item.weapon);
            if (!accepted) accepted = Boolean(weaponComponent.value.addMana(20));
            else weaponComponent.value.addMana(15);
            text = `${item.name || item.weapon} · weapon unlocked`;
            break;
        case 'sigil':
            sigils.value++;
            accepted = true;
            text = `Sigil recovered · ${sigils.value} / ${props.dungeon.requiredSigils}`;
            if (sigils.value >= props.dungeon.requiredSigils) {
                world.openPortal();
                text = 'All sigils recovered. The gate is unsealed.';
            }
            break;
    }
    if (!accepted) return false;
    audio.play(item.type === 'sigil' ? 'sigil' : 'pickup');
    pickupFlash.value = 0.6;
    notify(text, item.type === 'sigil' ? 4 : 2.8);
    // Markers are refreshed after WorldObjects marks the pickup as collected.
    return true;
}
function onEnemyKill() {
    kills.value++;
    audio.play('kill');
    // A small on-kill return rewards aggressive play without a forced ammo grind.
    weaponComponent.value?.addMana?.(3);
}
function onHit() { hitFlash.value = 0.18; audio.play('hit'); }
function onDamage() { damageFlash.value = 0.9; audio.play('hurt'); }
function onBossEvent(event) {
    if (event.type === 'damage') playerComponent.value?.takeDamage(event.amount);
    if (event.type === 'warning') audio.play('boss-warning');
    if (event.type === 'impact') audio.play('boss-impact');
    if (event.type === 'start') audio.play('boss-awaken');
    if (event.type === 'state' && event.state === 'transition') audio.play('boss-awaken');
    if (event.type === 'defeated') {
        onEnemyKill();
        world.openPortal();
        audio.play('portal');
        notify('The Ashen Warden has fallen. Enter the dawn gate.', 6);
    }
}
watch(settings, value => {
    audio.volume = channelGain(value, 'effects');
    if (app.value) {
        const device = app.value.graphicsDevice;
        const { antialias } = value.graphics;
        if (device.backBufferAntialias !== antialias) {
            // PlayCanvas allocates WebGL multisampling on the back buffer.
            // Invalidate its size so frameStart rebuilds it even at the same resolution.
            device.backBufferAntialias = antialias;
            device.samples = antialias ? device.maxSamples : 1;
            device.backBufferSize.set(0, 0);
        }
        device.maxPixelRatio = graphicsPixelRatio();
        resizeCanvasToViewport();
    }
}, { immediate: true });

function onKeyDown(event) {
    if (status.value !== 'playing') return;
    const keys = settings.value.keys;
    if (event.code === 'Tab' || Object.values(keys).includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Tab' || event.code === keys.map) mapOpen.value = !mapOpen.value;
    if (event.code === keys.interact) completeLevel();
    const slot = [keys.slot1, keys.slot2, keys.slot3].indexOf(event.code) + 1;
    if (slot) {
        if (!weaponComponent.value.selectWeapon(slot) && !(weaponState.value.weapons || []).find(w => w.slot === slot)?.unlocked) notify('Find this weapon in the dungeon.', 1.5);
    }
}
function onWheel(event) {
    if (status.value !== 'playing') return;
    event.preventDefault();
    if (settings.value.wheel) weaponComponent.value?.cycleWeapon(event.deltaY < 0 ? -1 : 1);
}
function onVisibilityChange() { if (document.hidden) { pause(); releasePointer(); } }
function onBlur() { pause(); releasePointer(); }
function updateWorld(rawDt) {
    if (disposed || !app.value || app.value.gamePaused || status.value !== 'playing') return;
    const dt = Math.min(rawDt, 0.05);
    const camera = playerComponent.value?.getCamera?.();
    if (!camera) return;
    playTime += dt;
    dungeonRenderer.value.updateDecorations(playerComponent.value.getRotation().yaw);
    dungeonRenderer.value.updateLighting(dt);
    weaponComponent.value.setMoving(playerComponent.value.isMoving());
    if (leftMouseHeld) weaponComponent.value.fire(camera);
    boss?.update(dt, camera);
    if (status.value !== 'playing') return;
    world.update(dt, camera, {
        onPickup,
        onTrap: trap => { playerComponent.value.takeDamage(trap.damage || 0); },
        onWarning: () => audio.play('warning'),
    });
    damageFlash.value = Math.max(0, damageFlash.value - dt * 2.2);
    pickupFlash.value = Math.max(0, pickupFlash.value - dt * 1.3);
    hitFlash.value = Math.max(0, hitFlash.value - dt);
    messageTimer -= dt;
    if (messageTimer <= 0) message.value = '';
    prompt.value = '';
    if (world.nearPortal(camera)) {
        if (boss) prompt.value = boss.snapshot().state === 'defeated' ? 'Enter the dawn gate' : 'Defeat the Ashen Warden to open the gate';
        else prompt.value = sigils.value >= props.dungeon.requiredSigils ? 'Enter the unsealed gate' : `${props.dungeon.requiredSigils - sigils.value} more sigils needed`;
    }
    hudTimer -= dt;
    if (hudTimer <= 0) {
        elapsed.value = Math.floor(playTime);
        revealAroundPlayer();
        markers.value = world.markers();
        bossState.value = boss?.snapshot() ?? null;
        hudTimer = 0.1;
    }
}

async function start() {
    loaderComponent.value.setMessage('Awakening the ruins…');
    const graphics = settings.value.graphics;
    const canvas = document.createElement('canvas');
    canvas.className = 'dungeon-canvas';
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    canvas.setAttribute('aria-label', 'First-person dungeon. Enter the dungeon to play.');
    viewport.value.appendChild(canvas);
    const instance = new pc.Application(canvas, {
        keyboard: new pc.Keyboard(window),
        mouse: new pc.Mouse(canvas),
        graphicsDeviceOptions: {
            antialias: graphics.antialias,
            powerPreference: 'high-performance',
        },
    });
    app.value = instance;
    instance.gamePaused = true;
    instance.maxDeltaTime = 0.05;
    // Balanced uses a 1x backing buffer; the selected quality scale is applied
    // explicitly below so it also works on DPR-1 displays.
    instance.graphicsDevice.maxPixelRatio = graphicsPixelRatio();
    instance.setCanvasFillMode(pc.FILLMODE_NONE);
    instance.setCanvasResolution(pc.RESOLUTION_FIXED, 1, 1);
    instance.start();
    resizeCanvasToViewport();
    resizeObserver = new ResizeObserver(resizeCanvasToViewport);
    resizeObserver.observe(viewport.value);
    const layout = toRaw(props.dungeon), lighting = layout.lighting;
    instance.scene.ambientLight = colorFromRgb(lighting.scene.ambient);
    instance.scene.exposure = lighting.scene.exposure;
    instance.scene.fog.type = fogTypeFromName(lighting.scene.fog.type);
    instance.scene.fog.color = colorFromRgb(lighting.scene.fog.color);
    instance.scene.fog.density = lighting.scene.fog.density;
    instance.scene.fog.start = lighting.scene.fog.start;
    instance.scene.fog.end = lighting.scene.fog.end;
    await nextFrame();
    if (disposed) return;
    const renderer = dungeonRenderer.value;
    collisionGrid = layout.grid;
    minimapGrid.value = layout.grid;
    loaderComponent.value.setMessage('Carving the halls…');
    const stoneMaterial = await renderer.loadStoneMaterial(instance);
    if (disposed) { stoneMaterial.destroy(); return; }
    if (layout.encounter?.id === 'ashen-warden') {
        boss = new WardenScene(instance, layout, stoneMaterial, { onEvent: onBossEvent, onHit });
        bossState.value = boss.snapshot();
    } else {
        const material = renderer.createMaterial(renderer.createDungeonTexture(instance));
        await renderer.buildDungeon(instance, layout.grid, material, stoneMaterial, layout.decorations || []);
    }
    if (disposed) return;
    const config = { grid: collisionGrid, width: layout.width, height: layout.height, tileSize: layout.tileSize, wallHeight: layout.wallHeight, lighting, definitions: layout.definitions || {} };
    const spawn = renderer.worldPosition(layout.spawn.x, layout.spawn.y, layout.spawn.floor);
    playerComponent.value.setupPlayer(instance, canvas, { ...spawn, y: spawn.y + 1.55 }, config);
    playerComponent.value.restoreState(toRaw(props.initialState));
    dungeonRenderer.value.updateLighting(0);
    loaderComponent.value.setMessage('Summoning the restless…');
    if (!boss) enemyComponent.value.setupEnemies(instance, playerComponent.value, layout.enemies || [], config);
    playerComponent.value.setEnemySystem(boss || enemyComponent.value);
    const manaLimit = layout.definitions?.rule?.find((definition) => definition.id === 'gate')?.max_mana;
    const weaponDefinitions = (layout.definitions?.weapon || []).filter((definition) => definition.path_url);
    await weaponComponent.value.setupWeapon(instance, playerComponent.value.getCamera(), toRaw(weaponDefinitions), lighting, { definitions: layout.definitions?.weapon || [], maxMana: manaLimit });
    if (disposed) return;
    weaponComponent.value.setCollisionGrid(collisionGrid, layout.width, layout.height, layout.tileSize, layout.wallHeight);
    weaponComponent.value.setEnemySystem(boss || enemyComponent.value);
    if (props.initialState.weapon) weaponComponent.value.restoreState(toRaw(props.initialState.weapon));
    weaponState.value = weaponComponent.value.getState();
    world = new WorldObjects(instance, layout);
    markers.value = world.markers();
    if (boss) {
        // The single open arena is visible from its entrance. Its map identifies
        // supplies immediately instead of requiring a room-by-room survey.
        collisionGrid.forEach((row, y) => row.forEach((cell, x) => {
            if (cell?.walkable) exploredTiles.add(`${cell.floor}:${x}:${y}`);
        }));
    }
    revealAroundPlayer(true);
    dungeonRenderer.value.updateDecorations(playerComponent.value.getRotation().yaw);
    instance.on('update', updateWorld);
    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    loaderComponent.value.hide();
    status.value = 'ready';
    emit('checkpoint', snapshot());
}
function cleanup() {
    if (disposed) return;
    disposed = true;
    releasePointer();
    resizeObserver?.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    app.value?.graphicsDevice?.canvas?.removeEventListener('wheel', onWheel);
    app.value?.off('update', updateWorld);
    weaponComponent.value?.cleanup?.();
    enemyComponent.value?.cleanup?.();
    boss?.dispose();
    boss = null;
    world?.dispose();
    playerComponent.value?.dispose?.();
    audio.dispose();
    app.value?.destroy?.();
    app.value = null;
}
onMounted(async () => {
    await nextTick();
    try { await start(); } catch (error) {
        if (disposed) return;
        loaderComponent.value?.fail(error);
        console.error('Unable to initialize dungeon.', error);
    }
});
onBeforeUnmount(cleanup);
defineExpose({ cleanup });
</script>

<template>
    <div class="absolute inset-0 h-full w-full">
        <div ref="viewport" :style="{ filter: settings.brightness === 100 ? 'none' : 'brightness(' + settings.brightness + '%)' }" class="absolute inset-0 h-full w-full" />
        <Player ref="playerComponent" :player-radius="0.48" @lock-change="onPlayerLockChange" @pointer-down="onPlayerPointerDown" @pointer-up="leftMouseHeld = false" @health-change="playerHealth = $event" @armor-change="playerArmor = $event" @damage="onDamage" @death="onDeath" />
        <Enemy ref="enemyComponent" @kill="onEnemyKill" @hit="onHit" />
        <Weapon ref="weaponComponent" @state-change="weaponState = $event" @shot="audio.play($event.id)" @empty="audio.play('empty'); notify('Mana depleted. Aether Wand equipped.', 2)" />
        <DungeonRenderer ref="dungeonRenderer" :layout="dungeon" />
        <Minimap v-if="status === 'playing' && ((settings.minimap && !bossState) || mapOpen)" :grid="minimapGrid" :explored="exploredTiles" :player="minimapPlayer" :revision="minimapRevision" :markers="markers" :exit="dungeon.exit" :expanded="mapOpen" :encounter="Boolean(bossState)" />
        <GameHud :status="status" :campaign="campaign" :encounter="dungeon.encounter" :boss="bossState" :health="playerHealth" :armor="playerArmor" :weapon="weaponState" :kills="kills" :enemy-count="dungeon.encounter ? 1 : dungeon.enemies?.length || 0" :sigils="sigils" :required-sigils="dungeon.requiredSigils" :elapsed="elapsed" :message="message" :prompt="prompt" :damage-flash="damageFlash" :pickup-flash="pickupFlash" :hit-flash="hitFlash" @resume="resume" @restart="emit('restart')" @next="emit('next')" @home="emit('home')" />
        <BossHud v-if="bossState && status === 'playing'" :boss="bossState" :encounter="dungeon.encounter" />
        <Loader ref="loaderComponent" />
    </div>
</template>
