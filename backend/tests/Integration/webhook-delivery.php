<?php

declare(strict_types=1);

use App\Modules\Booking\Domain\Enums\OutboxAggregateType;
use App\Modules\Booking\Domain\Enums\WebhookEventType;
use Bugfix666\LaravelOutbox\Services\OutboxService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (getenv('BOOKING_CONCURRENCY_DISPOSABLE') !== '1'
    || config('app.env') !== 'testing'
    || DB::connection()->getDriverName() !== 'pgsql'
    || DB::connection()->getDatabaseName() !== 'booking_concurrency_test'
    || config('database.connections.pgsql.host') !== 'postgres') {
    throw new RuntimeException('This test requires its disposable PostgreSQL Compose project.');
}

$event = DB::table('outbox_messages')->orderBy('created_at')->orderBy('id')->first();
if ($event === null) {
    throw new RuntimeException('No booking event was created by the concurrency test.');
}
// Isolate one event without altering any non-test database.
DB::table('outbox_messages')->where('id', '<>', $event->id)->update(['available_at' => now()->addDay()]);
$payload = json_decode((string) $event->payload, true, flags: JSON_THROW_ON_ERROR);
$capture = tempnam(sys_get_temp_dir(), 'booking-webhook-');
if ($capture === false) {
    throw new RuntimeException('Cannot create webhook capture file.');
}
$socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
if ($socket === false) {
    unlink($capture);
    throw new RuntimeException("Cannot reserve local webhook port: {$error}");
}
$address = stream_socket_get_name($socket, false);
fclose($socket);
if ($address === false) {
    unlink($capture);
    throw new RuntimeException('Cannot determine local webhook port.');
}

$server = new Process([PHP_BINARY, '-S', $address, __DIR__.'/webhook-receiver.php'], base_path(), [
    'BOOKING_TEST_CAPTURE' => $capture,
], timeout: null);
try {
    $server->start();
    $deadline = microtime(true) + 15;
    do {
        $connection = @stream_socket_client('tcp://'.$address, timeout: 0.2);
        if ($connection !== false) {
            fclose($connection);
            break;
        }
        if (! $server->isRunning()) {
            throw new RuntimeException('Webhook receiver failed to start: '.$server->getErrorOutput());
        }
        usleep(100000);
    } while (microtime(true) < $deadline);
    if ($connection === false) {
        throw new RuntimeException('Webhook receiver did not become ready.');
    }

    config(['booking.webhook_simulate' => 'false', 'booking.webhook_url' => 'http://'.$address.'/webhook', 'booking.webhook_timeout_seconds' => 15]);
    $outbox = app(OutboxService::class);
    if ($outbox->processBatch(1) !== 0) {
        throw new RuntimeException('The first webhook delivery should fail with HTTP 503.');
    }
    $failed = DB::table('outbox_messages')->where('id', $event->id)->first();
    if ($failed === null || (int) $failed->attempts !== 1 || $failed->processed_at !== null || $failed->last_error === null) {
        throw new RuntimeException('The failed webhook was not recorded for retry.');
    }
    DB::table('outbox_messages')->where('id', $event->id)->update(['available_at' => now()->subSecond()]);
    if ($outbox->processBatch(1) !== 1) {
        throw new RuntimeException('The webhook retry was not delivered.');
    }
    $delivered = DB::table('outbox_messages')->where('id', $event->id)->first();
    if ($delivered === null || (int) $delivered->attempts !== 2 || $delivered->processed_at === null) {
        throw new RuntimeException('The webhook retry was not marked as processed.');
    }
    $lines = file($capture, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false || count($lines) !== 2) {
        throw new RuntimeException('Expected exactly two actual HTTP webhook requests.');
    }
    foreach ($lines as $line) {
        $request = json_decode($line, true, flags: JSON_THROW_ON_ERROR);
        if (($request['body'] ?? null) !== ['event' => WebhookEventType::BookingCreated->value] + $payload
            || ($request['headers']['x-webhook-event-id'] ?? null) !== $payload['event_id']
            || ($request['headers']['idempotency-key'] ?? null) !== $payload['event_id']) {
            throw new RuntimeException('The delivered webhook payload or idempotency headers are incorrect.');
        }
    }
    $parallelId = (string) Str::uuid();
    $parallelPayload = $payload;
    $parallelPayload['event_id'] = $parallelId;
    DB::table('outbox_messages')->insert([
        'id' => $parallelId,
        'aggregate_type' => OutboxAggregateType::Booking->value,
        'aggregate_id' => $event->aggregate_id,
        'event_type' => WebhookEventType::BookingCreated->value,
        'payload' => json_encode($parallelPayload, JSON_THROW_ON_ERROR),
        'created_at' => now(),
    ]);
    $workers = [];
    try {
        DB::beginTransaction();
        DB::table('outbox_messages')->where('id', $parallelId)->lockForUpdate()->first();
        for ($index = 0; $index < 4; $index++) {
            $worker = new Process([PHP_BINARY, __DIR__.'/outbox-worker.php', 'http://'.$address.'/webhook'], base_path(), timeout: 30);
            $worker->start();
            $workers[] = $worker;
        }
        $deadline = microtime(true) + 20;
        do {
            foreach ($workers as $worker) {
                if (! $worker->isRunning()) {
                    throw new RuntimeException('Outbox worker exited before acquiring the lock: '.$worker->getErrorOutput());
                }
            }
            DB::select('SELECT pg_stat_clear_snapshot()');
            $waiting = (int) DB::selectOne("SELECT count(*) AS total FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE '%update%' AND query ILIKE '%outbox_messages%'")->total;
            if ($waiting >= count($workers)) {
                break;
            }
            usleep(100000);
        } while (microtime(true) < $deadline);
        if ($waiting < count($workers)) {
            throw new RuntimeException("Only {$waiting} workers reached the outbox lock.");
        }
        DB::commit();
        $processed = 0;
        foreach ($workers as $worker) {
            $worker->wait();
            if (! $worker->isSuccessful()) {
                throw new RuntimeException('Outbox worker failed: '.$worker->getErrorOutput());
            }
            $processed += (int) trim($worker->getOutput());
        }
        $lines = file($capture, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($processed !== 1 || $lines === false || count($lines) !== 3) {
            throw new RuntimeException('Concurrent workers must deliver the event exactly once.');
        }
        $lastRequest = json_decode($lines[2], true, flags: JSON_THROW_ON_ERROR);
        if (($lastRequest['body'] ?? null) !== ['event' => WebhookEventType::BookingCreated->value] + $parallelPayload
            || ($lastRequest['headers']['idempotency-key'] ?? null) !== $parallelId) {
            throw new RuntimeException('Concurrent delivery has incorrect payload or idempotency key.');
        }
    } finally {
        if (DB::transactionLevel() > 0) {
            DB::rollBack();
        }
        foreach ($workers as $worker) {
            if ($worker->isRunning()) {
                $worker->stop();
            }
        }
    }
    echo "PASS: webhook HTTP delivery, 503 retry, payload, idempotency and concurrent workers.\n";
} finally {
    $server->stop();
    unlink($capture);
}
