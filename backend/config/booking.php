<?php

declare(strict_types=1);

return [
    'calendar_days_ahead' => (int) env('BOOKING_CALENDAR_DAYS_AHEAD', 30),
    'webhook_url' => env('BOOKING_WEBHOOK_URL'),
    'webhook_simulate' => env('BOOKING_WEBHOOK_SIMULATE', 'false'),
    'webhook_timeout_seconds' => (int) env('BOOKING_WEBHOOK_TIMEOUT_SECONDS', 5),
];
