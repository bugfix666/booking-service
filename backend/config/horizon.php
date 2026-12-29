<?php

declare(strict_types=1);

return [
    'name' => env('APP_NAME', 'Booking Service'),
    'domain' => null,
    'path' => 'horizon',
    'use' => 'default',
    'prefix' => env('HORIZON_PREFIX', 'booking_service_horizon:'),
    'middleware' => ['web'],
    'waits' => ['redis:default' => 60],
    'trim' => [
        'recent' => 60,
        'pending' => 60,
        'completed' => 60,
        'recent_failed' => 1440,
        'failed' => 1440,
        'monitored' => 1440,
    ],
    'silenced' => [],
    'silenced_tags' => [],
    'metrics' => ['trim_snapshots' => ['job' => 24, 'queue' => 24]],
    'fast_termination' => false,
    'memory_limit' => 64,
    'defaults' => [
        'redis-default' => [
            'connection' => 'redis',
            'queue' => [env('REDIS_QUEUE', 'default')],
            'balance' => false,
            'maxProcesses' => 1,
            'maxTime' => 3600,
            'maxJobs' => 500,
            'memory' => 128,
            'tries' => 1,
            'timeout' => 60,
            'nice' => 0,
        ],
    ],
    'environments' => [
        'local' => ['redis-default' => ['maxProcesses' => 1]],
        'production' => ['redis-default' => ['maxProcesses' => 1]],
    ],
];
