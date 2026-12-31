# Chapter 1-4: The Cinder Sanctum

Chapter 1-4 is an authored finale selected by the chapter and stage slugs. Existing databases and chapter checkpoints use it immediately; no reseed or migration is required. Chapters 1-1 through 1-3 still use procedural generation.

## Jump straight to the fight

The simplest route is `/game/1-4?seed=12345` on the same origin as the game. Visiting it creates an entrance checkpoint. A fresh player starts with the unlimited Aether Wand; both other weapons and health, armor, and mana are available before the threshold.

To retain your current inventory and run seed, run this in the browser's developer console **on the game's origin** (or the NativePHP window's developer tools):

```js
const key = 'ashen-realms.run.v1';
const original = localStorage.getItem(key);
if (original) localStorage.setItem(`${key}.backup`, original);
const save = original ? JSON.parse(original) : {
    version: 1,
    player: { health: 100, armor: 0, weapon: { id: 'wand', unlocked: ['wand'], mana: 60, maxMana: 100 } },
    totals: { kills: 0, elapsed: 0 },
};
const seed = new URL(save.url || '/game/1-4?seed=12345', location.origin).searchParams.get('seed') || '12345';
save.url = `/game/1-4?seed=${seed}`;
save.savedAt = Date.now();
localStorage.setItem(key, JSON.stringify(save));
location.assign(save.url);
```

For a fully stocked test run, set `save.player.health = 100`, `save.player.armor = 100`, `save.player.weapon.mana = 100`, and `save.player.weapon.unlocked = ['wand', 'crossbow', 'emberstaff']` before writing it back. Saves are in localStorage, not the SQLite database. Browser and desktop windows, ports, and domains can have separate localStorage.

Restore the backup by copying `localStorage.getItem('ashen-realms.run.v1.backup')` to `ashen-realms.run.v1`, then return to the main menu and Continue. Completing the final gate clears the active campaign checkpoint; the backup remains.

## Encounter rules

- Gather supplies in the entrance; crossing the threshold starts the fight and seals the entrance. Every retry restores the entrance inventory, supplies, boss health, and open threshold.
- **Pursuit:** the Warden opens each approach with an alternating lateral dash (18 m/s in Phase I, 23 m/s in Phase II), then runs at 8.5 / 11.5 m/s. He leads moving targets to cut off strafing; dashes stop at walls and player collision.
- **Cinder volley:** the Warden locks his aim, shows floor rays, then fires a spread of projectiles. Strafe between them. Bolts travel at 18 / 22 m/s and use swept body and wall collision.
- **Ashfall:** stationary circles mark the impending strike. Leave the circle before its inner ring reaches the edge. Phase II adds two flanking circles with forward and backward escape routes.
- **Oathbreaker:** at close range, move out of the large ring before the sword lands.
- **Recovery:** the exposed core and HUD turn bright; all successful hits deal 40% more damage. The opening lasts 0.85 seconds in Phase I and 0.55 seconds in Phase II. Combat tips, attack captions, and vulnerability text are not displayed. There is no required precision weak spot, ammunition gate, or unavoidable damage mechanic.
- At half health, the Warden interrupts his attack, clears hazards, and enters Phase II after a protected transition. Warnings remain at least 0.64 seconds long, with locked aim and stationary ground marks.
- Killing the Warden cancels hazards immediately; the death animation completes before the dawn gate opens. Approach it and press E to finish the campaign.
- Escape, focus loss, and switching tabs pause the entire simulation.

## Implementation and validation

`WardenArena.php` owns the layout and supplies. `WardenEncounter.js` owns deterministic combat; `WardenScene.js` owns architecture, animation, telegraphs, and resource cleanup. `BossHud.vue` presents the encounter state. Arena floors, walls, pillars, and vaults share the procedural dungeon's `extras/image.png` masonry texture, repeating every four world units. Worn stone, dark iron, aged bronze, and warm torchlight carry its art style through the arena. There are no new dependencies or art assets.

```sh
node --test tests/js/*.test.js
vendor/bin/phpunit --bootstrap vendor/autoload.php tests/Unit/WardenArenaTest.php
npm run build
```

Manual acceptance: enter from an old save and from a direct URL; collect entrance weapons; evade each attack; pause during a warning; reach Phase II; die and retry; defeat the boss; confirm the gate is locked before defeat and completes the campaign afterward. Check the Performance and Balanced graphics settings at desktop and small viewport sizes.

## Older local databases

The existing checkout database was missing the `layout` and `population` settings for procedural chapters and had outdated trap definitions. This predates the boss rewrite and causes chapters 1-1 through 1-3 to return a server error. Chapter 1-4 uses its authored layout and works without this repair. To restore the stock chapter configuration, run `php artisan db:seed --force`; this refreshes the stock world/stage/level configuration and game definitions, so retain a database copy first if you have customized it. Player checkpoints remain in localStorage.
