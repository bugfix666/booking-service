<?php

declare(strict_types=1);

use Bugfix666\LaravelOutbox\Services\OutboxService;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (getenv('BOOKING_CONCURRENCY_DISPOSABLE') !== '1' || count($argv) !== 2
    || ! preg_match('~^http://127\.0\.0\.1:[0-9]+/webhook$~', $argv[1])) {
    throw new RuntimeException('This worker is only for the disposable webhook concurrency test.');
}
config(['booking.webhook_simulate' => 'false', 'booking.webhook_url' => $argv[1], 'booking.webhook_timeout_seconds' => 15]);
echo app(OutboxService::class)->processBatch(1)."\n";
