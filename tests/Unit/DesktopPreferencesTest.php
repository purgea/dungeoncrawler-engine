<?php

namespace Tests\Unit;

use Illuminate\Foundation\Testing\TestCase;
use Native\Desktop\Facades\App;
use Native\Desktop\Facades\Settings;

final class DesktopPreferencesTest extends TestCase
{
    public function test_game_pages_do_not_start_sessions_or_issue_cookies(): void
    {
        $this->withoutVite();
        $response = $this->get('/loading')->assertOk()->assertDontSee('csrf-token');
        self::assertFalse(request()->hasSession());
        self::assertSame([], $response->headers->getCookies());
    }

    public function test_desktop_requires_native_credentials_even_for_same_origin_requests(): void
    {
        config(['nativephp-internal.running' => true, 'nativephp-internal.secret' => 'desktop-test']);
        $this->withHeader('Sec-Fetch-Site', 'same-origin')->postJson('/quit')->assertForbidden();
    }

    public function test_cross_site_desktop_commands_are_rejected(): void
    {
        config(['nativephp-internal.running' => true, 'nativephp-internal.secret' => 'desktop-test']);
        $this->withHeader('X-NativePHP-Secret', 'desktop-test');
        $this->withHeader('Sec-Fetch-Site', 'cross-site');
        $this->postJson('/quit')->assertForbidden();
        $this->putJson('/preferences')->assertForbidden();
    }

    public function test_only_desktop_can_quit_the_game(): void
    {
        App::shouldReceive('quit')->once();
        config(['nativephp-internal.running' => false]);
        $this->postJson('/quit')->assertNotFound();
        config(['nativephp-internal.running' => true, 'nativephp-internal.secret' => 'desktop-test']);
        $this->withHeader('X-NativePHP-Secret', 'desktop-test');
        $this->postJson('/quit')->assertForbidden();
        $this->withHeader('Sec-Fetch-Site', 'same-origin')->postJson('/quit')->assertNoContent();
    }

    public function test_browser_cannot_write_native_preferences(): void
    {
        config(['nativephp-internal.running' => false]);
        $this->putJson('/preferences', [])->assertNotFound();
    }

    public function test_desktop_saves_nested_preferences_in_native_settings(): void
    {
        config(['nativephp-internal.running' => true, 'nativephp-internal.secret' => 'desktop-test']);
        $this->withHeader('X-NativePHP-Secret', 'desktop-test');
        $data = ['fullscreen' => true, 'keys' => ['forward' => 'KeyZ'], 'music' => 0];
        Settings::shouldReceive('set')->once()->with('gamePreferences', $data);
        Settings::shouldReceive('get')->once()->with('gamePreferences')->andReturn($data);
        $this->withHeader('Sec-Fetch-Site', 'same-origin')->putJson('/preferences', ['preferences' => json_encode($data)])->assertNoContent();
    }
}
