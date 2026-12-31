<html>
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1">
        @if(config("nativephp-internal.running"))
            <meta name="desktop-preferences" content="{{ json_encode(\Native\Desktop\Facades\Settings::get('gamePreferences')) }}">
            <meta name="csrf-token" content="{{ csrf_token() }}">
        @endif
        @vite(['resources/css/app.css', 'resources/js/app.js'])
        <x-inertia::head />
    </head>
    <body>
        <x-inertia::app />
    </body>
</html>