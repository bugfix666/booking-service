<?php

declare(strict_types=1);

use Illuminate\Support\Str;

return [
    'default' => env('CACHE_STORE', 'file'),
    'prefix' => env('CACHE_PREFIX', Str::slug((string) env('APP_NAME', 'booking-service')).'_cache_'),
];
