<?php

namespace App\Services\Dungeon;

/** Authored finale: stable combat space, independent of procedural chapter rolls. */
final class WardenArena
{
    public function generate(int $seed, array $lighting, array $definitions): array
    {
        $width = 25;
        $height = 29;
        $grid = array_fill(0, $height, array_fill(0, $width, null));
        for ($y = 2; $y <= 27; $y++) {
            for ($x = 3; $x <= 21; $x++) {
                $hall = $y >= 5 && $y <= 23 && ! ((abs($x - 12) > 7) && ($y < 7 || $y > 21));
                $threshold = $x >= 10 && $x <= 14;
                if ($hall || $threshold) {
                    $grid[$y][$x] = ['walkable' => true, 'type' => 'floor', 'floor' => 0, 'elevation' => 0, 'slope' => 0, 'direction' => ['x' => 0, 'y' => 0]];
                }
            }
        }

        $lighting['scene']['ambient'] = [0.36, 0.34, 0.3];
        $lighting['scene']['exposure'] = 1.1;
        $lighting['scene']['fog'] = ['type' => 'linear', 'color' => [0.045, 0.04, 0.032], 'density' => 0, 'start' => 32, 'end' => 85];
        $lighting['camera']['clear_color'] = [0.045, 0.04, 0.032];
        $lighting['player']['light']['color'] = [0.9, 0.8, 0.64];

        $pickups = [];
        foreach ([['health', 10, 26, 60], ['armor', 14, 26, 40], ['mana', 12, 24, 60], ['health', 5, 15, 30], ['health', 19, 15, 30], ['mana', 5, 10, 35], ['mana', 19, 10, 35]] as $index => [$type, $x, $y, $amount]) {
            $pickups[] = ['id' => "arena-supply-{$index}", 'type' => $type, 'x' => $x, 'y' => $y, 'floor' => 0, 'amount' => $amount];
        }
        foreach (['crossbow' => 11, 'emberstaff' => 13] as $weapon => $x) {
            $pickups[] = ['id' => "arena-{$weapon}", 'type' => 'weapon', 'weapon' => $weapon, 'x' => $x, 'y' => 25, 'floor' => 0];
        }

        return [
            'schemaVersion' => 1, 'seed' => $seed,
            'width' => $width, 'height' => $height, 'tileSize' => 2, 'wallHeight' => 12,
            'floors' => [0], 'grid' => $grid, 'lighting' => $lighting, 'definitions' => $definitions,
            'startRoom' => ['x' => 10, 'y' => 24, 'w' => 5, 'h' => 4, 'floor' => 0, 'gateway' => false],
            'spawn' => ['x' => 12, 'y' => 27, 'floor' => 0],
            'exit' => ['x' => 12, 'y' => 3, 'floor' => 0],
            'enemies' => [], 'traps' => [], 'decorations' => [], 'pickups' => $pickups, 'requiredSigils' => 0,
            'encounter' => [
                'id' => 'ashen-warden', 'name' => 'The Ashen Warden', 'title' => 'The Cinder Sanctum',
                'subtitle' => 'Last oathkeeper of the Ruined Marches',
                'boss' => ['x' => 12, 'y' => 10, 'floor' => 0, 'health' => 2400],
                'center' => ['x' => 12, 'y' => 14, 'floor' => 0],
                'triggerY' => 23, 'gateRow' => 24,
            ],
        ];
    }
}
