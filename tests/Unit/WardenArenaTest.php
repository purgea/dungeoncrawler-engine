<?php

namespace Tests\Unit;

use App\Services\Dungeon\DungeonTraversal;
use App\Services\Dungeon\WardenArena;
use PHPUnit\Framework\TestCase;

final class WardenArenaTest extends TestCase
{
    private function arena(int $seed = 12345): array
    {
        return (new WardenArena)->generate($seed, [], []);
    }

    public function test_finale_is_deterministic_and_has_no_random_enemies_or_sigil_gate(): void
    {
        $arena = $this->arena();
        self::assertSame($arena, $this->arena());
        self::assertSame($arena['grid'], $this->arena(999)['grid']);
        self::assertSame('ashen-warden', $arena['encounter']['id']);
        self::assertSame(0, $arena['requiredSigils']);
        self::assertSame([], $arena['enemies']);
        self::assertSame([], $arena['traps']);
    }

    public function test_every_supply_boss_and_exit_is_reachable_from_the_safe_entrance(): void
    {
        $arena = $this->arena();
        $distances = (new DungeonTraversal)->distances($arena['grid'], $arena['tileSize'], $arena['spawn']);
        foreach ([$arena['exit'], $arena['encounter']['boss'], ...$arena['pickups']] as $item) {
            self::assertArrayHasKey($item['x'].':'.$item['y'], $distances);
        }
        self::assertGreaterThan($arena['encounter']['gateRow'], $arena['spawn']['y']);
        self::assertLessThan($arena['encounter']['gateRow'], $arena['encounter']['triggerY']);
        self::assertCount(9, $arena['pickups']);
    }

    public function test_closed_threshold_leaves_combat_supplies_and_dawn_gate_connected(): void
    {
        $arena = $this->arena();
        for ($x = 10; $x <= 14; $x++) {
            $arena['grid'][$arena['encounter']['gateRow']][$x] = null;
        }
        $distances = (new DungeonTraversal)->distances($arena['grid'], $arena['tileSize'], $arena['encounter']['center']);
        self::assertArrayHasKey($arena['exit']['x'].':'.$arena['exit']['y'], $distances);
        self::assertArrayNotHasKey($arena['spawn']['x'].':'.$arena['spawn']['y'], $distances);
        foreach ($arena['pickups'] as $item) {
            if ($item['y'] < $arena['encounter']['gateRow']) {
                self::assertArrayHasKey($item['x'].':'.$item['y'], $distances);
            }
        }
    }
}
