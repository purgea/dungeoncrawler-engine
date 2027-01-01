<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class DesktopCommand
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(config('nativephp-internal.running'), 404);
        abort_unless($request->header('Sec-Fetch-Site') === 'same-origin', 403);

        return $next($request);
    }
}
