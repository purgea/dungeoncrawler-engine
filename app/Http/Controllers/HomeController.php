<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class HomeController extends Controller
{
    public function index()
    {
        $music = DB::table('settings')->where('key', 'main_menu_music')->value('value');

        return Inertia::render('Home', [
            'mainMenuMusicUrl' => $music ? route('assets.show', ['asset' => $music], false) : null,
            // Use the level resolver route instead of baking a level slug into the
            // menu. This keeps New Journey working when the first chapter slug
            // changes or a different world is seeded.
            'firstLevelUrl' => route('game.start', ['new' => 1], false),
        ]);
    }

    public function show()
    {
        return Inertia::render('Loading');
    }
}
