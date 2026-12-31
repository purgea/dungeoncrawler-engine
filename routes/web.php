<?php

use App\Http\Controllers\DungeonController;
use App\Http\Controllers\ExtraAssetController;
use App\Http\Controllers\HomeController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Native\Desktop\Facades\App as DesktopApp;
use Native\Desktop\Facades\Settings;

Route::get('/', [HomeController::class, 'index'])->name('home');
Route::get('/loading', [HomeController::class, 'show'])->name('loading');

Route::get('/game', [DungeonController::class, 'start'])->name('game.start');
Route::get('/game/{level:slug}', [DungeonController::class, 'show'])->name('game');

Route::get('/extras/{asset:path}', [ExtraAssetController::class, 'show'])->where('asset', '.*')->name('assets.show');

Route::put('/preferences', function (Request $request) {
    abort_unless(config('nativephp-internal.running'), 404);
    $data = $request->validate([
        'preferences' => ['required', 'string', 'json', 'max:4096'],
    ]);
    $preferences = json_decode($data['preferences'], true);
    abort_unless(is_array($preferences), 422);
    Settings::set('gamePreferences', $preferences);
    abort_unless(Settings::get('gamePreferences') === $preferences, 503);

    return response()->noContent();
});

Route::post('/quit', function () {
    abort_unless(config('nativephp-internal.running'), 404);
    DesktopApp::quit();

    return response()->noContent();
});
