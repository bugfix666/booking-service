<?php

declare(strict_types=1);

namespace App\Modules\Booking\Providers;

use App\Modules\Auth\PublicApi\PrincipalProfileDirectoryInterface;
use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Application\Ports\TransactionRunnerInterface;
use App\Modules\Booking\Application\Ports\WebhookOutboxWriterInterface;
use App\Modules\Booking\Application\Services\CalendarService;
use App\Modules\Booking\Infrastructure\Integration\BookingPrincipalProfileDirectoryAdapter;
use App\Modules\Booking\Infrastructure\Outbox\PackageWebhookOutboxAdapter;
use App\Modules\Booking\Infrastructure\Persistence\Repositories\EloquentBookingRepository;
use App\Modules\Booking\Infrastructure\Persistence\Repositories\EloquentScheduleRepository;
use App\Modules\Booking\Infrastructure\Transactions\LaravelTransactionRunner;
use Illuminate\Support\ServiceProvider;

final class BookingServiceProvider extends ServiceProvider
{
    public array $bindings = [
        TransactionRunnerInterface::class => LaravelTransactionRunner::class,
        BookingRepositoryInterface::class => EloquentBookingRepository::class,
        ScheduleRepositoryInterface::class => EloquentScheduleRepository::class,
        WebhookOutboxWriterInterface::class => PackageWebhookOutboxAdapter::class,
        PrincipalProfileDirectoryInterface::class => BookingPrincipalProfileDirectoryAdapter::class,
    ];

    public function register(): void
    {
        $this->app->when(CalendarService::class)
            ->needs('$daysAhead')->giveConfig('booking.calendar_days_ahead');
    }
}
