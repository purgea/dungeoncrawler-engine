import { pointOnSegment, traceDungeonSegment } from './Combat.js';
import { segmentBodyIntersection } from './EnemyCombat.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const ATTACKS = {
    volley: { name: 'Cinder volley', windup: 0.9 },
    rupture: { name: 'Ashfall', windup: 1.15 },
    cleave: { name: 'Oathbreaker', windup: 0.8 },
};

/** Deterministic simulation shared by the renderer and combat regression tests. */
export class WardenEncounter {
    constructor(layout, onEvent = () => {}) {
        this.layout = layout;
        this.onEvent = onEvent;
        this.position = this.world(layout.encounter.boss);
        this.center = this.world(layout.encounter.center);
        this.maxHealth = layout.encounter.boss.health;
        this.health = this.maxHealth;
        this.phase = 1;
        this.state = 'dormant';
        this.timer = 0;
        this.duration = 0;
        this.time = 0;
        this.sequence = 0;
        this.attack = null;
        this.zones = [];
        this.projectiles = [];
        this.nextProjectile = 0;
        this.facing = 0;
        this.flash = 0;
        this.strafeSide = 1;
        this.dashRemaining = 0;
        this.dashTarget = null;
        this.lastTarget = null;
        this.targetVelocity = { x: 0, z: 0 };
    }
    world(tile) {
        return { x: (tile.x - this.layout.width / 2) * this.layout.tileSize, y: 0, z: (tile.y - this.layout.height / 2) * this.layout.tileSize };
    }
    enter(state, duration) {
        this.state = state;
        this.timer = this.duration = duration;
        if (state !== 'approaching') this.dashRemaining = 0;
        this.onEvent({ type: 'state', state, phase: this.phase });
    }
    start() {
        if (this.state !== 'dormant') return;
        this.enter('awakening', 2.6);
        this.onEvent({ type: 'start' });
    }
    get vulnerable() { return ['approaching', 'windup', 'release', 'recovering'].includes(this.state); }
    trackTarget(dt, target) {
        if (this.lastTarget) {
            const dx = (target.x - this.lastTarget.x) / dt;
            const dz = (target.z - this.lastTarget.z) / dt;
            const scale = Math.min(1, 12 / Math.max(0.01, Math.hypot(dx, dz)));
            const blend = 1 - Math.exp(-dt * 8);
            this.targetVelocity.x += (dx * scale - this.targetVelocity.x) * blend;
            this.targetVelocity.z += (dz * scale - this.targetVelocity.z) * blend;
        }
        this.lastTarget = { x: target.x, z: target.z };
    }
    boundPosition(position) {
        return { x: clamp(position.x, this.center.x - 12, this.center.x + 12), y: 0, z: clamp(position.z, this.center.z - 12, this.center.z + 12) };
    }
    beginApproach(target) {
        this.strafeSide *= -1;
        this.enter('approaching', this.phase === 2 ? 1 : 1.2);
        const d = Math.max(0.01, distance(this.position, target));
        const dx = (target.x - this.position.x) / d, dz = (target.z - this.position.z) / d;
        // Close long distances diagonally; at close range, break the player's
        // firing line with an outward sidestep. Dashes do not deal contact damage.
        const forward = d > 10 ? 0.8 : -0.3;
        const sideways = d > 10 ? 0.6 : Math.sqrt(1 - forward * forward);
        const dashDistance = this.phase === 2 ? 7.36 : 5.04;
        this.dashTarget = this.boundPosition({
            x: this.position.x + (dx * forward + dz * this.strafeSide * sideways) * dashDistance,
            z: this.position.z + (dz * forward - dx * this.strafeSide * sideways) * dashDistance,
        });
        this.dashRemaining = this.phase === 2 ? 0.32 : 0.28;
    }
    moveTowards(destination, speed, dt, target) {
        const d = distance(this.position, destination);
        if (d < 0.001) return;
        const step = Math.min(d, speed * dt);
        const next = this.boundPosition({
            x: this.position.x + (destination.x - this.position.x) / d * step,
            z: this.position.z + (destination.z - this.position.z) / d * step,
        });
        // Sweep the entire body: fast movement must not cross walls or the
        // player. An existing overlap can always separate instead of trapping.
        const from = { ...this.position, y: 1.5 }, to = { ...next, y: 1.5 };
        const wall = traceDungeonSegment(from, to, this.layout, 1.3);
        const body = distance(this.position, target) >= 1.9
            ? segmentBodyIntersection(from, to, { x: target.x, y: 0, z: target.z }, 1.9, 4.4)
            : distance(next, target) < distance(this.position, target) ? 0 : null;
        const t = Math.max(0, Math.min(1, wall ? wall.t - 0.01 : 1, body !== null ? body - 0.01 : 1));
        this.position.x += (next.x - this.position.x) * t;
        this.position.z += (next.z - this.position.z) * t;
    }
    pursue(dt, target) {
        this.facing = Math.atan2(target.x - this.position.x, target.z - this.position.z);
        if (this.dashRemaining > 0) {
            this.moveTowards(this.dashTarget, this.phase === 2 ? 23 : 18, dt, target);
            this.dashRemaining = Math.max(0, this.dashRemaining - dt);
            return;
        }
        const d = distance(this.position, target);
        const lead = this.phase === 2 ? 0.35 : 0.22;
        const dx = Math.sin(this.facing), dz = Math.cos(this.facing);
        const destination = {
            x: target.x + this.targetVelocity.x * lead - dx * 3.8 + dz * this.strafeSide * 2,
            z: target.z + this.targetVelocity.z * lead - dz * 3.8 - dx * this.strafeSide * 2,
        };
        if (d > 3.8) this.moveTowards(destination, this.phase === 2 ? 11.5 : 8.5, dt, target);
    }
    damage(amount) {
        if (!this.vulnerable || !Number.isFinite(amount) || amount <= 0) return 0;
        const previous = this.health;
        const multiplier = this.state === 'recovering' ? 1.4 : 1;
        this.health = Math.max(this.phase === 1 ? this.maxHealth / 2 : 0, this.health - amount * multiplier);
        this.flash = 0.12;
        if (this.health === 0) {
            this.projectiles = [];
            this.zones = [];
            this.enter('dying', 2.2);
        } else if (this.phase === 1 && this.health <= this.maxHealth / 2) {
            this.phase = 2;
            this.projectiles = [];
            this.zones = [];
            this.enter('transition', 2.5);
        }
        return previous - this.health;
    }
    beginAttack(target) {
        const cycle = this.sequence++ % (this.phase === 1 ? 3 : 4);
        this.attack = distance(this.position, target) < 6.5 ? 'cleave' : cycle === 1 || (this.phase === 2 && cycle === 3) ? 'rupture' : 'volley';
        this.aim = { ...target };
        this.facing = Math.atan2(target.x - this.position.x, target.z - this.position.z);
        this.zones = [];
        if (this.attack === 'cleave') this.zones.push({ ...this.position, radius: 6.5 });
        if (this.attack === 'rupture') {
            this.zones.push({ ...target, y: 0, radius: 3.3 });
            if (this.phase === 2) {
                // Flanking marks leave forward/backward escape routes; aim is
                // locked for the entire warning, never dragged after the player.
                for (const side of [-1, 1]) this.zones.push({
                    x: target.x + Math.cos(this.facing) * side * 6.5,
                    y: 0, z: target.z - Math.sin(this.facing) * side * 6.5, radius: 2.8,
                });
            }
        }
        this.enter('windup', ATTACKS[this.attack].windup * (this.phase === 2 ? 0.8 : 1));
        this.onEvent({ type: 'warning', attack: this.attack });
    }
    release(target) {
        if (this.attack === 'volley') {
            const count = this.phase === 2 ? 7 : 5;
            for (let i = 0; i < count; i++) {
                const angle = this.facing + (i - (count - 1) / 2) * 0.19;
                this.projectiles.push({
                    id: this.nextProjectile++, age: 0,
                    position: { x: this.position.x + Math.sin(angle) * 1.6, y: 1.15, z: this.position.z + Math.cos(angle) * 1.6 },
                    direction: { x: Math.sin(angle), z: Math.cos(angle) },
                    speed: this.phase === 2 ? 22 : 18,
                });
            }
        } else if (this.zones.some(zone => distance(zone, target) <= zone.radius + 0.3)) {
            this.onEvent({ type: 'damage', amount: this.attack === 'cleave' ? 26 : 22 });
        }
        this.enter('release', 0.28);
        this.onEvent({ type: 'impact', attack: this.attack });
    }
    updateProjectiles(dt, target) {
        this.projectiles = this.projectiles.filter(bolt => {
            const from = bolt.position;
            const to = { x: from.x + bolt.direction.x * bolt.speed * dt, y: from.y, z: from.z + bolt.direction.z * bolt.speed * dt };
            bolt.age += dt;
            const wall = traceDungeonSegment(from, to, this.layout, 0.22);
            const t = segmentBodyIntersection(from, to, { x: target.x, y: target.y - 1.55, z: target.z }, 0.38, 1.75, 0.22);
            if (t !== null && (!wall || t < wall.t)) {
                this.onEvent({ type: 'damage', amount: 18 });
                this.onEvent({ type: 'spark', position: pointOnSegment(from, to, t) });
                return false;
            }
            if (wall || bolt.age > 5) return false;
            bolt.position = to;
            return true;
        });
    }
    update(dt, target) {
        if (!Number.isFinite(dt) || dt <= 0 || !target) return;
        // Substeps preserve warnings and swept collisions on slow frames.
        let remaining = Math.min(dt, 0.25);
        // Sample player motion once per rendered update, not once per substep.
        this.trackTarget(remaining, target);
        while (remaining > 1e-8) {
            const step = Math.min(remaining, 1 / 60);
            this.tick(step, target);
            remaining -= step;
        }
    }
    tick(dt, target) {
        this.time += dt;
        this.flash = Math.max(0, this.flash - dt);
        if (this.state === 'dormant') {
            if (target.z <= this.world({ x: 12, y: this.layout.encounter.triggerY }).z) this.start();
            return;
        }
        if (this.state === 'defeated') return;
        this.updateProjectiles(dt, target);
        this.timer -= dt;
        if (this.state === 'approaching') this.pursue(dt, target);
        if (this.timer > 0) return;
        switch (this.state) {
            case 'awakening': case 'transition': this.enter('recovering', 0.6); break;
            case 'recovering': this.zones = []; this.beginApproach(target); break;
            case 'approaching': this.beginAttack(target); break;
            case 'windup': this.release(target); break;
            case 'release': this.zones = []; this.enter('recovering', this.phase === 2 ? 0.55 : 0.85); break;
            case 'dying': this.enter('defeated', 0); this.onEvent({ type: 'defeated' }); break;
        }
    }
    snapshot() {
        const attack = ATTACKS[this.attack];
        return {
            name: this.layout.encounter.name, health: Math.ceil(this.health), maxHealth: this.maxHealth,
            phase: this.phase, state: this.state, vulnerable: this.vulnerable,
            dashing: this.dashRemaining > 0,
            progress: this.duration ? clamp(1 - this.timer / this.duration, 0, 1) : 0,
            attack: this.state === 'windup' ? attack?.name : '',
        };
    }
}
