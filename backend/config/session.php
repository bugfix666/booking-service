<?php

declare(strict_types=1);

use Illuminate\Support\Str;

return [
    'driver' => env('SESSION_DRIVER', 'redis'),
    'lifetime' => (int) env('SESSION_LIFETIME', 10080),
    'block' => true,
    'cookie' => env('SESSION_COOKIE', Str::slug((string) env('APP_NAME', 'booking-service')).'_session'),
    'http_only' => true,
];
