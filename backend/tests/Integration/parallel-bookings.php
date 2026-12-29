<?php

declare(strict_types=1);

use App\Modules\Auth\PublicApi\PrincipalProfileDirectoryInterface;
use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Application\Services\AdminScheduleService;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Domain\Enums\BookingStatus;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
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

foreach ([[BookingFormat::Individual->value, 1, 2], [BookingFormat::Group->value, 3, 4]] as [$format, $capacity, $clientCount]) {
    $admin = app(PrincipalProfileDirectoryInterface::class)->registerAdmin('Test', 'Admin', '+7900000000'.($capacity + 1), null)->profile();
    $date = now()->addDay();
    app(AdminScheduleService::class)->save(
        $admin->id,
        [(int) $date->format('w')],
        '10:00',
        '12:00',
        BookingFormat::from($format),
        $capacity,
    );
    $clients = [];
    for ($i = 0; $i < $clientCount; $i++) {
        $clients[] = app(PrincipalProfileDirectoryInterface::class)->findOrCreateClient(
            sprintf('+7900%03d%04d', $capacity, $i),
            'Test',
            'Client',
        )->profile();
    }

    $processes = [];
    try {
        // Hold the same slot lock as CreateBookingService until every worker
        // is actually waiting for it, so the race is deterministic.
        DB::beginTransaction();
        app(ScheduleRepositoryInterface::class)->lockSlotBySlug($admin->calendarSlug, $date->toDateString(), '10:00');
        // A reservation in another slot must not wait behind this one.
        $other = new Process([
            PHP_BINARY, __DIR__.'/parallel-booking-worker.php',
            $admin->calendarSlug, $clients[0]->id, $date->toDateString(), '11:00',
        ], base_path(), timeout: 15);
        $other->mustRun();
        if (trim($other->getOutput()) !== 'CREATED') {
            throw new RuntimeException('An independent slot must be bookable concurrently.');
        }
        $outboxBefore = DB::table('outbox_messages')->count();
        foreach ($clients as $client) {
            $process = new Process([
                PHP_BINARY, __DIR__.'/parallel-booking-worker.php',
                $admin->calendarSlug, $client->id, $date->toDateString(), '10:00',
            ], base_path(), timeout: 30);
            $process->start();
            $processes[] = $process;
        }

        $deadline = microtime(true) + 20;
        do {
            foreach ($processes as $process) {
                if (! $process->isRunning()) {
                    throw new RuntimeException('Booking worker exited before acquiring the lock: '.$process->getErrorOutput());
                }
            }
            DB::select('SELECT pg_stat_clear_snapshot()');
            $waiting = (int) DB::selectOne("SELECT count(*) AS total FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE '%pg_advisory_xact_lock%'")->total;
            if ($waiting >= $clientCount) {
                break;
            }
            usleep(100000);
        } while (microtime(true) < $deadline);
        if ($waiting < $clientCount) {
            throw new RuntimeException("Only {$waiting} of {$clientCount} workers reached the PostgreSQL lock.");
        }
        DB::commit();

        $results = [];
        foreach ($processes as $process) {
            $process->wait();
            if (! $process->isSuccessful()) {
                throw new RuntimeException('Booking worker failed: '.$process->getErrorOutput());
            }
            $results[] = trim($process->getOutput());
        }
        $created = count(array_filter($results, fn (string $result): bool => $result === 'CREATED'));
        $full = count(array_filter($results, fn (string $result): bool => $result === 'FULL'));
        $confirmed = DB::table('bookings')->where('admin_id', $admin->id)->where('start_time', '10:00')->where('status', BookingStatus::Confirmed->value)->count();
        $events = DB::table('outbox_messages')->count() - $outboxBefore;
        if ($created !== $capacity || $full !== $clientCount - $capacity
            || $confirmed !== $capacity || $events !== $capacity) {
            throw new RuntimeException("Unexpected {$format} race result: ".json_encode(compact('results', 'confirmed', 'events'), JSON_THROW_ON_ERROR));
        }
        echo "PASS: {$format}: {$created} bookings, {$full} rejected, {$events} webhook events, independent slot available.\n";
    } finally {
        if (DB::transactionLevel() > 0) {
            DB::rollBack();
        }
        foreach ($processes as $process) {
            if ($process->isRunning()) {
                $process->stop();
            }
        }
    }
}
