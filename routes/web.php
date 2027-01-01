<?php

use App\Http\Controllers\DungeonController;
use App\Http\Controllers\ExtraAssetController;
use App\Http\Controllers\HomeController;
use App\Http\Middleware\DesktopCommand;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Route;
use Inertia\Middleware as InertiaMiddleware;
use Native\Desktop\Facades\App as DesktopApp;
use Native\Desktop\Facades\Settings;

Route::middleware(InertiaMiddleware::class)->group(function () {
    Route::get('/', [HomeController::class, 'index'])->name('home');
    Route::get('/loading', [HomeController::class, 'show'])->name('loading');

    Route::get('/game', [DungeonController::class, 'start'])->name('game.start');
    Route::get('/game/{level:slug}', [DungeonController::class, 'show'])->middleware(SubstituteBindings::class)->name('game');
});

Route::get('/extras/{asset:path}', [ExtraAssetController::class, 'show'])->where('asset', '.*')->name('assets.show');

Route::middleware(DesktopCommand::class)->group(function () {
    Route::put('/preferences', function (Request $request) {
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
        DesktopApp::quit();

        return response()->noContent();
    });
});
