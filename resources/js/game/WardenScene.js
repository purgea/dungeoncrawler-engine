import * as pc from 'playcanvas';
import { WardenEncounter } from './WardenEncounter.js';
import { segmentBodyIntersection } from './EnemyCombat.js';
import { pointOnSegment } from './Combat.js';

/** Authored architecture and articulated boss. Every resource belongs to this scene. */
export class WardenScene {
    constructor(app, layout, stoneMaterial, callbacks = {}) {
        this.app = app;
        this.layout = layout;
        this.callbacks = callbacks;
        this.root = new pc.Entity('cinder-sanctum');
        app.root.addChild(this.root);
        this.materials = [stoneMaterial];
        this.meshes = [];
        this.bolts = new Map();
        this.motes = [];
        this.flames = [];
        this.zoneMeshes = [];
        this.simulation = new WardenEncounter(layout, event => this.onEvent(event));
        this.center = this.simulation.center;
        // The procedural dungeon's texture is owned by the application's
        // asset registry; the scene owns its cloned masonry materials.
        stoneMaterial.diffuseMap.addressU = pc.ADDRESS_REPEAT;
        stoneMaterial.diffuseMap.addressV = pc.ADDRESS_REPEAT;
        this.stone = this.masonryMaterial(stoneMaterial, [0.86, 0.83, 0.77]);
        this.dark = this.masonryMaterial(stoneMaterial, [0.64, 0.61, 0.55]);
        this.edge = this.masonryMaterial(stoneMaterial, [0.95, 0.9, 0.8]);
        this.floorStone = this.masonryMaterial(stoneMaterial, [0.8, 0.77, 0.69]);
        this.gold = this.material([0.43, 0.31, 0.15], 0, 1, 0.25);
        this.iron = this.material([0.36, 0.34, 0.3], 0, 1, 0.2);
        this.fire = this.material([1, 0.26, 0.045], 2.5);
        this.core = this.material([0.38, 0.68, 0.56], 2);
        this.windowLight = this.material([0.26, 0.25, 0.2], 0.35);
        this.recess = this.material([0.055, 0.05, 0.04], 0, 1, 0);
        this.rune = this.material([0.3, 0.27, 0.19], 0.04);
        this.warning = this.material([1, 0.45, 0.09], 1.5, 0.27);
        this.warningEdge = this.material([1, 0.65, 0.24], 2);
        this.cloth = this.material([0.19, 0.09, 0.055], 0, 1, 0);
        this.staticGroup = app.batcher.addGroup('sanctum-architecture', false, 64).id;
        this.buildArchitecture();
        app.batcher.generate([this.staticGroup]);
        this.buildBoss();
        this.buildEffects();
        this.render(0);
    }
    material(color, glow = 0, opacity = 1, metalness = 0.15) {
        const m = new pc.StandardMaterial();
        m.diffuse.set(...color);
        m.emissive.set(...color);
        m.emissiveIntensity = glow;
        m.metalness = metalness;
        m.useMetalness = true;
        m.shininess = glow ? 40 : 12;
        m.opacity = opacity;
        if (opacity < 1) { m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; }
        m.update();
        this.materials.push(m);
        return m;
    }
    masonryMaterial(source, tint) {
        const material = source.clone();
        material.diffuse.set(...tint);
        material.metalness = 0;
        material.useMetalness = true;
        material.shininess = 5;
        material.update();
        this.materials.push(material);
        return material;
    }
    masonryMesh(position, scale) {
        const geometry = new pc.BoxGeometry();
        // One texture repeat per four world units, matching the dungeon's 4m
        // tiles. Project each face separately so tall walls never stretch the
        // stones and adjacent 2m arena floor tiles join at the same UV phase.
        for (let vertex = 0; vertex < geometry.positions.length / 3; vertex++) {
            const index = vertex * 3;
            const x = geometry.positions[index] * scale[0] + position[0];
            const y = geometry.positions[index + 1] * scale[1] + position[1];
            const z = geometry.positions[index + 2] * scale[2] + position[2];
            const horizontal = Math.abs(geometry.normals[index + 1]) > 0.5;
            const side = Math.abs(geometry.normals[index]) > 0.5;
            geometry.uvs[vertex * 2] = (side ? z : x) / 4;
            geometry.uvs[vertex * 2 + 1] = (horizontal ? z : y) / 4;
        }
        const mesh = pc.Mesh.fromGeometry(this.app.graphicsDevice, geometry);
        this.meshes.push(mesh);
        return mesh;
    }
    mesh(parent, name, type, material, position, scale, rotation = null, batch = false) {
        const e = new pc.Entity(name);
        const render = type === 'box' && material.diffuseMap
            ? { meshInstances: [new pc.MeshInstance(this.masonryMesh(position, scale), material)] }
            : { type, material };
        e.addComponent('render', { ...render, castShadows: false, batchGroupId: batch ? this.staticGroup : -1 });
        e.setLocalPosition(...position);
        e.setLocalScale(...scale);
        if (rotation) e.setLocalEulerAngles(...rotation);
        parent.addChild(e);
        return e;
    }
    group(name, parent = this.root, position = [0, 0, 0]) {
        const e = new pc.Entity(name);
        e.setLocalPosition(...position);
        parent.addChild(e);
        return e;
    }
    light(parent, color, position, intensity, range, type = 'omni') {
        const e = this.group('sanctum-light', parent, position);
        e.addComponent('light', { type, color: new pc.Color(...color), intensity, range, castShadows: false, falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED });
        return e;
    }
    ring(parent, radius, material, y = 0.025, thickness = 0.06, segments = 64, batch = false) {
        const root = this.group('inscribed-ring', parent, [0, y, 0]);
        const positions = [], normals = [], indices = [];
        for (let i = 0; i <= segments; i++) {
            const angle = i / segments * Math.PI * 2;
            for (const r of [radius - thickness / 2, radius + thickness / 2]) {
                positions.push(Math.sin(angle) * r, 0, Math.cos(angle) * r);
                normals.push(0, 1, 0);
            }
            if (i < segments) {
                const v = i * 2;
                indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
            }
        }
        // One draw per moving ring instead of one draw per segment.
        const mesh = new pc.Mesh(this.app.graphicsDevice);
        mesh.setPositions(positions);
        mesh.setNormals(normals);
        mesh.setIndices(indices);
        mesh.update(pc.PRIMITIVE_TRIANGLES);
        root.addComponent('render', { meshInstances: [new pc.MeshInstance(mesh, material)], castShadows: false, batchGroupId: batch ? this.staticGroup : -1 });
        this.meshes.push(mesh);
        return root;
    }
    buildArchitecture() {
        const staticMesh = (name, type, material, pos, scale, rotation) => this.mesh(this.root, name, type, material, pos, scale, rotation, true);
        const { grid, tileSize } = this.layout;
        for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
            if (!grid[y][x]?.walkable) continue;
            const p = this.simulation.world({ x, y });
            staticMesh('sanctum-flagstone', 'box', this.floorStone, [p.x, -0.13, p.z], [tileSize, 0.26, tileSize]);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (grid[y + dy]?.[x + dx]?.walkable) continue;
                const px = p.x + dx * tileSize / 2, pz = p.z + dy * tileSize / 2;
                staticMesh('sanctum-wall', 'box', this.stone, [px, 6, pz], [dx ? 0.32 : tileSize, 12, dy ? 0.32 : tileSize]);
                for (const h of [0.35, 3.5, 8.2, 10.8]) staticMesh('wall-stringcourse', 'box', this.stone, [px, h, pz], [dx ? 0.48 : tileSize, 0.18, dy ? 0.48 : tileSize]);
            }
        }
        const cx = this.center.x, cz = this.center.z;
        staticMesh('vault-ceiling', 'box', this.dark, [cx, 12.18, cz], [38, 0.36, 54]);
        const floor = this.group('oath-circle', this.root, [cx, 0, cz]);
        this.ring(floor, 10.8, this.gold, 0.028, 0.11, 96, true);
        this.ring(floor, 10.45, this.rune, 0.029, 0.045, 96, true);
        this.ring(floor, 4.2, this.gold, 0.03, 0.065, 64, true);
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8;
            staticMesh('floor-oath-rune', 'box', this.rune, [cx + Math.sin(a) * 9.7, 0.035, cz + Math.cos(a) * 9.7], [0.13, 0.02, 0.7], [0, a * 180 / Math.PI + 25, 0]);
        }
        for (const side of [-1, 1]) {
            for (const z of [-13, -5, 3, 11]) {
                const x = cx + side * 18.75;
                staticMesh('buttress-foot', 'box', this.edge, [x, 0.4, cz + z], [1.6, 0.8, 1.65]);
                staticMesh('fluted-pier', 'box', this.stone, [x, 5.6, cz + z], [1.05, 10.4, 1.05]);
                staticMesh('pier-capital', 'box', this.edge, [x, 8.2, cz + z], [1.6, 0.45, 1.6]);
                // Upper vault ribs sit above movement and projectile space.
                for (let section = 0; section < 6; section++) {
                    const a = section / 6 * Math.PI / 2, b = (section + 1) / 6 * Math.PI / 2;
                    const x1 = Math.cos(a) * 18, x2 = Math.cos(b) * 18;
                    const y1 = 8.5 + Math.sin(a) * 3.1, y2 = 8.5 + Math.sin(b) * 3.1;
                    const angle = Math.atan2(y2 - y1, side * (x2 - x1)) * 180 / Math.PI;
                    staticMesh('vault-rib', 'box', this.edge, [cx + side * (x1 + x2) / 2, (y1 + y2) / 2, cz + z], [Math.hypot(x2 - x1, y2 - y1) + 0.05, 0.55, 0.7], [0, 0, angle]);
                }
            }
            for (const z of [-9, -1, 7]) {
                const x = cx + side * 18.5;
                staticMesh('clerestory-recess', 'box', this.recess, [x, 6.15, cz + z], [0.3, 6.4, 2.8]);
                staticMesh('clerestory-light', 'sphere', this.windowLight, [x - side * 0.2, 6.4, cz + z], [0.045, 5.35, 1.95]);
                for (const dz of [-1.2, 1.2]) staticMesh('window-jamb', 'box', this.edge, [x - side * 0.24, 5.7, cz + z + dz], [0.5, 4.4, 0.3]);
                for (let i = 0; i < 9; i++) {
                    const angle = (i + 0.5) / 9 * Math.PI;
                    staticMesh('window-arch-stone', 'box', this.edge, [x - side * 0.24, 7.9 + Math.sin(angle) * 1.2, cz + z + Math.cos(angle) * 1.2], [0.5, 0.3, 0.42], [-90 - angle * 180 / Math.PI, 0, 0]);
                }
                for (const dz of [-0.55, 0, 0.55]) staticMesh('window-bar', 'box', this.iron, [x - side * 0.28, 6.25, cz + z + dz], [0.09, 5.4, 0.07]);
                staticMesh('window-sill', 'box', this.edge, [x - side * 0.24, 3.45, cz + z], [0.65, 0.25, 2.8]);
            }
            for (const z of [-13, 11]) {
                const x = cx + side * 16.6;
                staticMesh('brazier-bracket', 'box', this.iron, [x + side * 0.8, 3, cz + z], [2.5, 0.2, 0.3]);
                staticMesh('brazier-bowl', 'cone', this.gold, [x, 3.2, cz + z], [1.25, 0.5, 1.25], [180, 0, 0]);
                const flame = this.mesh(this.root, 'brazier-flame', 'cone', this.fire, [x, 3.75, cz + z], [0.6, 1.1, 0.6]);
                this.flames.push(flame);
                this.light(this.root, [1, 0.57, 0.26], [x, 4.2, cz + z], 3.5, 16);
            }
        }
        // Monumental rear portal, inset beyond the combat floor.
        const end = this.simulation.world(this.layout.exit);
        for (const side of [-1, 1]) {
            staticMesh('dawn-door-jamb', 'box', this.stone, [cx + side * 3.5, 4.4, end.z - 1], [1.2, 8.8, 1.1]);
            staticMesh('door-gold-inlay', 'box', this.gold, [cx + side * 2.85, 4.4, end.z - 0.4], [0.12, 8.6, 0.12]);
            staticMesh('oath-banner', 'box', this.cloth, [cx + side * 6.5, 6.3, cz - 17.6], [2, 4.8, 0.09]);
            staticMesh('banner-sigil', 'box', this.gold, [cx + side * 6.5, 6.5, cz - 17.52], [0.6, 0.6, 0.06], [0, 0, 45]);
        }
        staticMesh('dawn-door-crown', 'box', this.edge, [cx, 9, end.z - 1], [8.1, 0.85, 1.3]);
        staticMesh('dawn-door-keystone', 'box', this.gold, [cx, 8.8, end.z - 0.25], [0.75, 1.1, 0.3]);
        this.light(this.root, [0.78, 0.73, 0.62], [cx, 7, cz - 9], 3, 32);
        this.dawnLight = this.light(this.root, [1, 0.72, 0.4], [cx, 5, end.z + 2], 0, 40);
        const moon = this.light(this.root, [0.8, 0.77, 0.69], [0, 10, 0], 1.5, 50, 'directional');
        moon.setEulerAngles(48, -25, 0);
        this.gate = this.group('threshold-portcullis', this.root, [cx, 0, this.simulation.world({ x: 12, y: 23.5 }).z]);
        for (let x = -4.6; x < 5; x += 0.65) this.mesh(this.gate, 'gate-bar', 'box', this.iron, [x, 3, 0], [0.1, 6, 0.16]);
        for (const y of [1, 3.6, 5.6]) this.mesh(this.gate, 'gate-brace', 'box', this.gold, [0, y, 0], [10, 0.14, 0.22]);
        this.gate.enabled = false;
    }
    buildBoss() {
        this.boss = this.group('ashen-warden');
        this.body = this.group('warden-body', this.boss);
        const part = (name, type, material, pos, scale, rotation) => this.mesh(this.body, name, type, material, pos, scale, rotation);
        this.shadow = this.mesh(this.boss, 'warden-shadow', 'cylinder', this.material([0.01, 0.015, 0.02], 0, 0.5), [0, 0.015, 0], [3.4, 0.016, 2.5]);
        this.legs = [];
        for (const side of [-1, 1]) {
            const leg = this.group('armored-leg', this.body);
            this.legs.push(leg);
            const legPart = (name, type, material, pos, scale, rotation) => this.mesh(leg, name, type, material, pos, scale, rotation);
            legPart('sabatons', 'box', this.iron, [side * 0.53, 0.25, 0.2], [0.78, 0.5, 1.15]);
            legPart('greave', 'box', this.stone, [side * 0.53, 1, 0], [0.64, 1.25, 0.7], [0, 0, side * -5]);
            legPart('knee-rune', 'box', this.gold, [side * 0.53, 1.23, 0.38], [0.42, 0.42, 0.14], [0, 0, 45]);
            part('tasset', 'box', this.iron, [side * 0.55, 1.85, 0.15], [0.83, 0.95, 0.9], [0, 0, side * 12]);
            part('pauldron', 'box', this.iron, [side * 1.15, 3.05, 0], [1.15, 0.8, 1.12], [0, 0, side * -16]);
            part('pauldron-gold', 'box', this.gold, [side * 1.36, 2.99, 0.56], [0.48, 0.16, 0.09], [0, 0, side * -16]);
            part('shoulder-spike', 'cone', this.gold, [side * 1.4, 3.7, -0.12], [0.34, 0.8, 0.34], [0, 0, side * -23]);
        }
        part('cuirass', 'box', this.iron, [0, 2.68, 0], [1.75, 1.35, 1.06]);
        part('breastplate-inlay', 'box', this.gold, [0, 2.75, 0.57], [0.97, 0.97, 0.09], [0, 0, 45]);
        this.heart = part('exposed-cinder-core', 'sphere', this.core, [0, 2.75, 0.67], [0.58, 0.68, 0.3]);
        part('gorget', 'cylinder', this.gold, [0, 3.35, 0], [0.86, 0.25, 0.86]);
        part('helm', 'box', this.iron, [0, 3.8, 0], [0.9, 0.94, 0.86]);
        part('helm-ridge', 'box', this.gold, [0, 3.95, 0.45], [0.13, 0.8, 0.12]);
        part('burning-visor', 'box', this.fire, [0, 3.87, 0.46], [0.75, 0.09, 0.04]);
        part('jaw-guard', 'cone', this.stone, [0, 3.53, 0.18], [0.83, 0.52, 0.8], [180, 0, 0]);
        this.crown = this.group('broken-crown', this.body, [0, 4.5, 0]);
        for (let i = 0; i < 7; i++) {
            const a = i * Math.PI * 2 / 7;
            this.mesh(this.crown, 'crown-shard', 'cone', this.gold, [Math.sin(a) * 0.65, Math.cos(a * 3) * 0.1, Math.cos(a) * 0.65], [0.17, 0.75, 0.22], [0, a * 180 / Math.PI, 12]);
        }
        this.leftArm = this.group('left-arm', this.body, [-1.15, 2.85, 0]);
        this.rightArm = this.group('sword-arm', this.body, [1.15, 2.85, 0]);
        for (const arm of [this.leftArm, this.rightArm]) {
            this.mesh(arm, 'arm-plate', 'box', this.stone, [0, -0.6, 0], [0.57, 1.13, 0.63]);
            this.mesh(arm, 'gauntlet', 'box', this.gold, [0, -1.15, 0.13], [0.62, 0.4, 0.7]);
        }
        this.mesh(this.rightArm, 'greatsword-grip', 'cylinder', this.dark, [0, -1.18, 0.46], [0.17, 0.8, 0.17]);
        this.mesh(this.rightArm, 'greatsword-guard', 'box', this.gold, [0, -1.48, 0.46], [1.15, 0.17, 0.27]);
        this.mesh(this.rightArm, 'greatsword-blade', 'box', this.edge, [0, -2.12, 0.46], [0.4, 1.25, 0.13]);
        this.mesh(this.rightArm, 'greatsword-ember', 'box', this.fire, [0, -2.12, 0.54], [0.065, 1.15, 0.02]);
        for (const side of [-1, 0, 1]) part('torn-mantle', 'box', this.cloth, [side * 0.52, 2, -0.69], [0.58, 2.45 - Math.abs(side) * 0.4, 0.09], [-8, side * 12, 0]);
        this.coreLight = this.light(this.boss, [0.38, 0.68, 0.56], [0, 2.6, 0.9], 0.6, 5);
    }
    buildEffects() {
        for (let i = 0; i < 3; i++) {
            const root = this.group('attack-warning');
            this.mesh(root, 'danger-area', 'cylinder', this.warning, [0, 0.012, 0], [2, 0.014, 2]);
            this.ring(root, 1, this.warningEdge, 0.025, 0.022, 48);
            const progress = this.ring(root, 1, this.warningEdge, 0.035, 0.012, 40);
            const flare = this.mesh(root, 'ashfall-column', 'cone', this.fire, [0, 1.7, 0], [0.9, 3.4, 0.9]);
            root.enabled = false;
            this.zoneMeshes.push({ root, progress, flare });
        }
        this.volleyMarker = this.group('volley-directions');
        this.volleyRays = [];
        for (let i = -3; i <= 3; i++) {
            const angle = i * 0.19;
            this.volleyRays.push(this.mesh(this.volleyMarker, 'volley-ray', 'box', this.warningEdge, [Math.sin(angle) * 4, 0.035, Math.cos(angle) * 4], [0.065, 0.018, 4.5], [0, angle * 180 / Math.PI, 0]));
        }
        this.volleyMarker.enabled = false;
        for (let i = 0; i < 36; i++) {
            const e = this.mesh(this.root, 'floating-ash', 'box', i % 4 ? this.gold : this.fire, [0, 0, 0], [0.025, 0.04, 0.025]);
            this.motes.push(e);
        }
    }
    onEvent(event) {
        if (event.type === 'start') {
            this.gate.enabled = true;
            // Close only after the player is fully inside. Collision and visuals
            // share the same threshold; rebuilding a scene restores the row.
            const row = this.layout.grid[this.layout.encounter.gateRow];
            this.gateCells = row.map(cell => cell);
            for (let x = 10; x <= 14; x++) row[x] = null;
        }
        if (event.type === 'state' && event.state === 'transition') {
            this.core.diffuse.set(1, 0.33, 0.06);
            this.core.emissive.set(1, 0.33, 0.06);
            this.core.update();
            this.coreLight.light.color = new pc.Color(1, 0.33, 0.06);
        }
        if (event.type === 'defeated') {
            this.dawnLight.light.intensity = 6;
            this.windowLight.emissive.set(0.7, 0.5, 0.25);
            this.windowLight.update();
        }
        this.callbacks.onEvent?.(event);
    }
    update(dt, camera) {
        this.simulation.update(dt, camera.getPosition());
        this.render(dt);
    }
    render() {
        const s = this.simulation, time = s.time;
        this.boss.setPosition(s.position.x, 0, s.position.z);
        this.boss.setEulerAngles(0, s.facing * 180 / Math.PI, 0);
        const death = ['dying', 'defeated'].includes(s.state) ? Math.min(1, (2.2 - s.timer) / 2.2) : 0;
        const walking = s.state === 'approaching';
        const dashing = s.dashRemaining > 0;
        const stride = s.phase === 2 ? 18 : 14;
        const breath = Math.sin(time * (walking ? stride : 2.1)) * (walking ? 0.09 : 0.025);
        this.legs.forEach((leg, i) => leg.setLocalPosition(0, walking ? Math.max(0, Math.sin(time * stride + i * Math.PI)) * 0.2 : 0, walking ? Math.sin(time * stride + i * Math.PI) * 0.4 : 0));
        this.body.setLocalPosition(0, breath - death * 2, 0);
        this.body.setLocalEulerAngles(death ? death * -65 : dashing ? 16 : walking ? 7 : 0, 0, dashing ? -s.strafeSide * 12 : 0);
        this.boss.enabled = s.state !== 'defeated';
        const charge = s.state === 'windup' ? 1 - s.timer / s.duration : 0;
        this.rightArm.setLocalEulerAngles(-12 + (s.attack === 'cleave' ? -133 * charge : -18 * charge), 0, -8);
        this.leftArm.setLocalEulerAngles(s.attack === 'volley' || s.attack === 'rupture' ? -85 * charge : 0, 0, 10);
        this.crown.setLocalEulerAngles(0, time * 13, 0);
        this.crown.setLocalPosition(0, 4.5 + Math.sin(time * 2) * 0.1, 0);
        const pulse = s.state === 'recovering' ? 1.2 + Math.sin(time * 5) * 0.12 : 1;
        this.heart.setLocalScale(0.58 * pulse, 0.68 * pulse, 0.3);
        this.core.emissiveIntensity = s.flash > 0 ? 7 : s.state === 'recovering' ? 4 : 1.8;
        this.core.update();
        this.coreLight.light.intensity = s.state === 'recovering' ? 1.2 : 0.6;
        for (let i = 0; i < this.zoneMeshes.length; i++) {
            const zone = s.zones[i], mesh = this.zoneMeshes[i];
            mesh.root.enabled = Boolean(zone) && ['windup', 'release'].includes(s.state);
            if (!zone) continue;
            mesh.root.setPosition(zone.x, 0.025, zone.z);
            mesh.root.setLocalScale(zone.radius, 1, zone.radius);
            const progress = Math.max(0.04, charge);
            mesh.progress.setLocalScale(progress, 1, progress);
            mesh.flare.enabled = s.state === 'release';
            const flareHeight = Math.max(0.01, s.timer / s.duration) * 4;
            mesh.flare.setLocalScale(1.6, flareHeight, 1.6);
            mesh.flare.setLocalPosition(0, flareHeight / 2, 0);
        }
        this.volleyMarker.enabled = s.attack === 'volley' && s.state === 'windup';
        this.volleyMarker.setPosition(s.position.x, 0, s.position.z);
        this.volleyMarker.setEulerAngles(0, s.facing * 180 / Math.PI, 0);
        this.volleyRays.forEach((ray, i) => { ray.enabled = s.phase === 2 || (i > 0 && i < 6); });
        const active = new Set();
        for (const bolt of s.projectiles) {
            active.add(bolt.id);
            if (!this.bolts.has(bolt.id)) {
                const e = this.mesh(this.root, 'warden-cinder-bolt', 'sphere', this.fire, [0, 0, 0], [0.44, 0.44, 0.44]);
                this.mesh(e, 'bolt-trail', 'cone', this.gold, [0, 0, -1.1], [0.65, 2.4, 0.65], [90, 0, 0]);
                this.bolts.set(bolt.id, e);
            }
            const e = this.bolts.get(bolt.id);
            e.setPosition(bolt.position.x, bolt.position.y, bolt.position.z);
            e.setEulerAngles(0, Math.atan2(bolt.direction.x, bolt.direction.z) * 180 / Math.PI, 0);
        }
        for (const [id, e] of this.bolts) if (!active.has(id)) { e.destroy(); this.bolts.delete(id); }
        this.flames.forEach((e, i) => e.setLocalScale(0.55 + Math.sin(time * 6 + i) * 0.06, 1.05 + Math.sin(time * 8 + i) * 0.14, 0.55));
        this.motes.forEach((e, i) => {
            const a = i * 2.399 + time * 0.015;
            e.setPosition(this.center.x + Math.sin(a) * (4 + i % 13), (i * 0.37 + time * 0.35) % 10, this.center.z + Math.cos(a) * (4 + i % 13));
        });
    }
    hitSegment(from, to, damage, radius = 0.12) {
        const s = this.simulation;
        if (['dying', 'defeated'].includes(s.state)) return null;
        const t = segmentBodyIntersection(from, to, s.position, 1.3, 4.4, radius);
        if (t === null) return null;
        if (s.state === 'dormant') return { t, position: pointOnSegment(from, to, t), health: s.health, blocked: true };
        const dealt = s.damage(damage);
        if (dealt > 0) this.callbacks.onHit?.();
        return { t, position: pointOnSegment(from, to, t), health: s.health, killed: s.health === 0, blocked: !dealt };
    }
    getEnemies() {
        const s = this.simulation;
        return s.health > 0 ? [{ id: 'ashen-warden', position: s.position, radius: 1.3, height: 4.4, health: s.health }] : [];
    }
    snapshot() { return this.simulation.snapshot(); }
    dispose() {
        if (this.gateCells) this.layout.grid[this.layout.encounter.gateRow] = this.gateCells;
        this.root.destroy();
        this.app.batcher.removeGroup(this.staticGroup);
        this.meshes.forEach(mesh => mesh.destroy());
        this.materials.forEach(m => m.destroy());
        this.bolts.clear();
    }
}
