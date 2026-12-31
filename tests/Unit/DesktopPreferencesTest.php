<?php

namespace Tests\Unit;

use Illuminate\Foundation\Testing\TestCase;
use Native\Desktop\Facades\Settings;

final class DesktopPreferencesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['session.driver' => 'array']);
        $this->withSession(['_token' => 'test-token'])->withHeader('X-CSRF-TOKEN', 'test-token');
    }

    public function test_only_desktop_can_quit_the_game(): void
    {
        \Native\Desktop\Facades\App::shouldReceive('quit')->once();
        config(['nativephp-internal.running' => false]);
        $this->postJson('/quit')->assertNotFound();
        config(['nativephp-internal.running' => true]);
        $this->postJson('/quit')->assertNoContent();
    }

    public function test_browser_cannot_write_native_preferences(): void
    {
        config(['nativephp-internal.running' => false]);
        $this->putJson('/preferences', [])->assertNotFound();
    }

    public function test_desktop_saves_nested_preferences_in_native_settings(): void
    {
        config(['nativephp-internal.running' => true]);
        $data = ['fullscreen' => true, 'keys' => ['forward' => 'KeyZ'], 'music' => 0];
        Settings::shouldReceive('set')->once()->with('gamePreferences', $data);
        Settings::shouldReceive('get')->once()->with('gamePreferences')->andReturn($data);
        $this->putJson('/preferences', ['preferences' => json_encode($data)])->assertNoContent();
    }
}
