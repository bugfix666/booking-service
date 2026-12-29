<?php

declare(strict_types=1);

use App\Modules\Booking\Infrastructure\Webhook\BookingWebhookPublisher;

return [
    'table' => 'outbox_messages',
    'connection' => env('DB_CONNECTION', 'pgsql'),
    'publisher' => BookingWebhookPublisher::class,
    'worker' => [
        'batch_size' => 50,
        'lock_timeout' => 900,
        'lock_store' => env('OUTBOX_LOCK_STORE', 'redis'),
        'message_lock_timeout' => (int) env('OUTBOX_MESSAGE_LOCK_TIMEOUT', 120),
    ],
    'cleanup' => ['days' => 30],
    'retry' => [
        'max_attempts' => (int) env('OUTBOX_MAX_ATTEMPTS', 8),
        'delay_seconds' => (int) env('OUTBOX_RETRY_DELAY', 15),
        'max_delay_seconds' => (int) env('OUTBOX_RETRY_MAX_DELAY', 3600),
        'multiplier' => (float) env('OUTBOX_RETRY_MULTIPLIER', 2),
    ],
];
