import test from 'node:test';
import assert from 'node:assert/strict';
import { WardenEncounter } from '../../resources/js/game/WardenEncounter.js';

function fixture() {
    const events = [];
    const cell = () => ({ walkable: true, floor: 0, elevation: 0, type: 'floor' });
    const layout = {
        width: 25, height: 29, tileSize: 2, wallHeight: 12,
        grid: Array.from({ length: 29 }, () => Array.from({ length: 25 }, cell)),
        encounter: { name: 'The Ashen Warden', boss: { x: 12, y: 10, health: 2400 }, center: { x: 12, y: 14 }, triggerY: 23 },
    };
    const boss = new WardenEncounter(layout, event => events.push(event));
    return { boss, events, layout };
}
function advance(boss, seconds, target = { x: -1, y: 1.55, z: 12 }) {
    for (let t = 0; t < seconds - 1e-8; t += 1 / 60) boss.update(1 / 60, target);
}
function until(boss, state, target, limit = 20) {
    for (let t = 0; t < limit; t += 1 / 60) {
        if (boss.state === state) return;
        boss.update(1 / 60, target);
    }
    assert.fail(`Expected ${state}; got ${boss.state}`);
}

test('entrance is safe and crossing the threshold starts exactly one intro', () => {
    const { boss, events } = fixture();
    advance(boss, 20, { x: -1, y: 1.55, z: 25 });
    assert.equal(boss.state, 'dormant');
    assert.equal(boss.damage(9999), 0);
    advance(boss, 1);
    assert.equal(boss.state, 'awakening');
    assert.equal(events.filter(e => e.type === 'start').length, 1);
    assert.equal(events.filter(e => e.type === 'damage').length, 0);
});

test('attacks warn before release, lock aim, and expose a recovery window', () => {
    const { boss, events } = fixture();
    const target = { x: -1, y: 1.55, z: 12 };
    until(boss, 'windup', target);
    assert.equal(boss.attack, 'volley');
    const facing = boss.facing;
    const changed = { x: 12, y: 1.55, z: 5 };
    advance(boss, 0.8, changed);
    assert.equal(boss.state, 'windup');
    assert.equal(boss.facing, facing);
    assert.equal(boss.projectiles.length, 0);
    until(boss, 'release', changed);
    assert.equal(boss.projectiles.length, 5);
    until(boss, 'recovering', changed);
    assert.equal(boss.damage(100), 140);
    assert.ok(events.some(e => e.type === 'warning'));
});

test('ashfall marks stay fixed, can be escaped, and damage at most once', () => {
    const { boss, events } = fixture();
    boss.phase = 2;
    boss.sequence = 1;
    boss.beginAttack({ x: -1, y: 1.55, z: 12 });
    assert.equal(boss.attack, 'rupture');
    assert.equal(boss.zones.length, 3);
    const marks = structuredClone(boss.zones);
    advance(boss, 1, { x: -1, y: 1.55, z: 4 });
    assert.deepEqual(boss.zones, marks);
    advance(boss, 0.8, { x: -1, y: 1.55, z: 4 });
    assert.equal(events.filter(e => e.type === 'damage').length, 0);
    boss.sequence = 1;
    boss.beginAttack({ x: -1, y: 1.55, z: 12 });
    advance(boss, 2);
    assert.equal(events.filter(e => e.type === 'damage').length, 1);
});

test('close attacks have an escapable radius and do not track fleeing players', () => {
    const { boss, events } = fixture();
    const near = { x: -1, y: 1.55, z: -5 };
    boss.beginAttack(near);
    assert.equal(boss.attack, 'cleave');
    advance(boss, 1.6, { x: -1, y: 1.55, z: 3 });
    assert.equal(events.filter(e => e.type === 'damage').length, 0);
});

test('phase transition cannot be skipped and cancels all queued hazards', () => {
    const { boss } = fixture();
    boss.enter('recovering', 2);
    boss.projectiles.push({ id: 1 }); boss.zones.push({ radius: 3 });
    boss.damage(99999);
    assert.equal(boss.health, 1200);
    assert.equal(boss.phase, 2);
    assert.equal(boss.state, 'transition');
    assert.equal(boss.damage(99999), 0);
    assert.equal(boss.projectiles.length, 0);
    assert.equal(boss.zones.length, 0);
    advance(boss, 2.6);
    assert.equal(boss.state, 'recovering');
});

test('defeat is emitted exactly once after the death animation; attacks stop immediately', () => {
    const { boss, events } = fixture();
    boss.phase = 2;
    boss.enter('recovering', 2);
    boss.damage(99999);
    assert.equal(boss.state, 'dying');
    assert.equal(events.filter(e => e.type === 'defeated').length, 0);
    advance(boss, 2.3);
    assert.equal(boss.state, 'defeated');
    advance(boss, 30);
    assert.equal(events.filter(e => e.type === 'defeated').length, 1);
    assert.equal(events.filter(e => e.type === 'damage').length, 0);
});

test('zero time freezes warnings, projectiles, and health', () => {
    const { boss } = fixture();
    boss.beginAttack({ x: 0, y: 1.55, z: 12 });
    const before = boss.snapshot();
    for (let i = 0; i < 600; i++) boss.update(0, { x: 0, y: 1.55, z: 12 });
    assert.deepEqual(boss.snapshot(), before);
});

test('swept cinder bolts hit a body and stop at walls', () => {
    const { boss, events, layout } = fixture();
    const bolt = () => ({ id: 1, age: 0, position: { x: -1, y: 1.15, z: 0 }, direction: { x: 0, z: 1 }, speed: 40 });
    boss.projectiles = [bolt()];
    boss.updateProjectiles(0.25, { x: -1, y: 1.55, z: 7 });
    assert.equal(events.filter(e => e.type === 'damage').length, 1);
    assert.equal(boss.projectiles.length, 0);
    boss.projectiles = [bolt()];
    layout.grid[16][12] = null; // wall at z = 3, before the player
    boss.updateProjectiles(0.25, { x: -1, y: 1.55, z: 7 });
    assert.equal(events.filter(e => e.type === 'damage').length, 1);
    assert.equal(boss.projectiles.length, 0);
});

test('a full wand-only battle is winnable through both phases', () => {
    const { boss, events } = fixture();
    let nextShot = 0;
    const target = { x: -1, y: 1.55, z: 12 };
    for (let t = 0; t < 120 && boss.state !== 'defeated'; t += 1 / 60) {
        boss.update(1 / 60, target);
        if (t >= nextShot) { boss.damage(22); nextShot = t + 0.3; }
    }
    assert.equal(boss.state, 'defeated');
    assert.ok(boss.time > 20 && boss.time < 60, `Encounter lasted ${boss.time}`);
    assert.equal(events.filter(e => e.type === 'defeated').length, 1);
});

test('each approach opens with a lateral dash, changes side, and accelerates in phase II', () => {
    const target = { x: -1, y: 1.55, z: 12 };
    const distances = [];
    for (const phase of [1, 2]) {
        const { boss } = fixture();
        boss.phase = phase;
        const origin = { ...boss.position };
        boss.beginApproach(target);
        assert.equal(boss.snapshot().dashing, true);
        advance(boss, 0.2, target);
        const offset = { x: boss.position.x - origin.x, z: boss.position.z - origin.z };
        assert.ok(Math.abs(offset.x) > 2, 'The dash must break a straight firing line');
        assert.ok(offset.z > 2, 'The dash must close distance');
        distances.push(Math.hypot(offset.x, offset.z));
        const side = boss.strafeSide;
        boss.beginApproach(target);
        assert.equal(boss.strafeSide, -side);
    }
    assert.ok(distances[0] > 3.5);
    assert.ok(distances[1] > distances[0] * 1.2);
});

test('rapid movement cannot pass through the player or a dungeon wall', () => {
    const { boss, layout } = fixture();
    const target = { x: -1, y: 1.55, z: -4 };
    const destination = { x: -1, y: 0, z: 8 };
    boss.moveTowards(destination, 23, 1, target);
    assert.ok(boss.position.z < target.z - 1.9);
    boss.position = { x: -1, y: 0, z: -9 };
    layout.grid[12][12] = null; // wall centered at z = -5
    boss.moveTowards(destination, 23, 1, { x: 15, y: 1.55, z: 8 });
    assert.ok(boss.position.z < -7.3, 'The complete 1.3m body stays before the wall');
});

test('aggressive movement remains inside the arena and can separate an existing overlap', () => {
    const { boss } = fixture();
    boss.position = { x: -1, y: 0, z: 0 };
    boss.moveTowards({ x: 100, z: 100 }, 1000, 1, { x: -1, y: 1.55, z: 0 });
    assert.ok(boss.position.x <= boss.center.x + 12 && boss.position.z <= boss.center.z + 12);
    assert.ok(Math.hypot(boss.position.x + 1, boss.position.z) > 1.9);
});

test('pausing freezes a dash and a phase transition cancels it', () => {
    const { boss } = fixture();
    const target = { x: -1, y: 1.55, z: 12 };
    boss.beginApproach(target);
    const position = { ...boss.position }, remaining = boss.dashRemaining;
    boss.update(0, target);
    assert.deepEqual(boss.position, position);
    assert.equal(boss.dashRemaining, remaining);
    boss.damage(9999);
    assert.equal(boss.state, 'transition');
    assert.equal(boss.dashRemaining, 0);
    advance(boss, 1, target);
    assert.deepEqual(boss.position, position);
});

test('attack cadence sustains pressure in both phases while retaining a reaction window', () => {
    const warnings = [];
    for (const phase of [1, 2]) {
        const { boss, events } = fixture();
        boss.phase = phase;
        boss.enter('recovering', 0.6);
        for (let frame = 0; frame < 30 * 60; frame++) {
            boss.update(1 / 60, { x: 14, y: 1.55, z: 14 });
            if (boss.state === 'windup') assert.ok(boss.duration >= 0.64);
        }
        warnings.push(events.filter(event => event.type === 'warning').length);
    }
    assert.ok(warnings[0] >= 8, `Only ${warnings[0]} attacks in phase I`);
    assert.ok(warnings[1] > warnings[0], 'Phase II should put more attacks into the same time');
});
