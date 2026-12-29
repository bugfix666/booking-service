<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Outbox;

use App\Modules\Booking\Application\Ports\WebhookOutboxWriterInterface;
use App\Modules\Booking\Domain\Entities\Booking;
use App\Modules\Booking\Domain\Enums\OutboxAggregateType;
use App\Modules\Booking\Domain\Enums\WebhookEventType;
use App\Shared\Domain\Entities\Admin;
use App\Shared\Domain\Entities\Client;
use Bugfix666\LaravelOutbox\Services\OutboxService;
use DateTimeInterface;
use Illuminate\Support\Str;

final readonly class PackageWebhookOutboxAdapter implements WebhookOutboxWriterInterface
{
    public function __construct(private OutboxService $outbox) {}

    public function enqueueBookingCreated(Booking $booking, Admin $admin, Client $client): void
    {
        $eventId = (string) Str::uuid();
        $occurredAt = $booking->createdAt->format(DateTimeInterface::ATOM);

        // The package requires string parameters; PostgreSQL stores these enum values as smallint.
        $this->outbox->store(
            aggregateType: (string) OutboxAggregateType::Booking->value,
            aggregateId: $booking->id,
            eventType: (string) WebhookEventType::BookingCreated->value,
            payload: [
                'event_id' => $eventId,
                'occurredAt' => $occurredAt,
                'booking' => [
                    'id' => $booking->id,
                    'date' => $booking->date,
                    'startTime' => $booking->startTime,
                    'status' => $booking->status->value,
                    'createdAt' => $occurredAt,
                ],
                'admin' => [
                    'id' => $admin->id,
                    'name' => $admin->fullName(),
                    'businessName' => $admin->businessName,
                    'phone' => $admin->phone,
                ],
                'client' => [
                    'id' => $client->id,
                    'name' => $client->fullName(),
                    'phone' => $client->phone,
                ],
            ],
        );
    }
}
