<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Webhook;

use App\Modules\Booking\Domain\Enums\WebhookEventType;
use Bugfix666\LaravelOutbox\Contracts\OutboxPublisher;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

final readonly class BookingWebhookPublisher implements OutboxPublisher
{
    public static function endpoint(): ?string
    {
        $url = trim((string) config('booking.webhook_url'));
        $webhookSimulate = trim((string) config('booking.webhook_simulate'));
        $webhookSimulate = match ($webhookSimulate) {
            '1', 'true' => 'true',
            '0', 'false' => 'false',
            default => null,
        };
        if ($webhookSimulate === 'true') {
            if ($url !== '') {
                throw new RuntimeException('Clear BOOKING_WEBHOOK_URL or set BOOKING_WEBHOOK_SIMULATE=false.');
            }

            return null;
        }

        if ($url === '') {
            throw new RuntimeException('BOOKING_WEBHOOK_URL is not configured ("'.var_export($url, true).'"). Set it or explicitly enable BOOKING_WEBHOOK_SIMULATE=true for a demo.');
        }
        if ($webhookSimulate !== 'false' || ! filter_var($url, FILTER_VALIDATE_URL)
            || ! in_array(parse_url($url, PHP_URL_SCHEME), ['http', 'https'], true)) {
            throw new RuntimeException('Expected an HTTP(S) BOOKING_WEBHOOK_URL and BOOKING_WEBHOOK_SIMULATE=false.');
        }

        return $url;
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function publish(string|int $eventType, array $payload, ?string $aggregateId = null): bool
    {
        $type = is_int($eventType) || ctype_digit($eventType) ? WebhookEventType::tryFrom((int) $eventType) : null;
        if ($type === null) {
            throw new RuntimeException('Unknown webhook event type.');
        }
        $eventId = (string) ($payload['event_id'] ?? $aggregateId ?? '');
        $url = self::endpoint();

        if ($url === null) {
            Log::info('booking.webhook.simulated', [
                'event_id' => $eventId,
                'event_type' => $type->value,
                'booking_id' => $payload['booking']['id'] ?? null,
            ]);

            return true;
        }

        $response = Http::timeout(max(1, (int) config('booking.webhook_timeout_seconds', 5)))
            ->withoutRedirecting()
            ->acceptJson()
            ->withHeaders([
                'X-Webhook-Event-Id' => $eventId,
                'Idempotency-Key' => $eventId,
            ])
            ->post($url, ['event' => $type->value] + $payload);

        if (! $response->successful()) {
            throw new RuntimeException('Webhook returned HTTP '.$response->status().'.');
        }

        return true;
    }
}
