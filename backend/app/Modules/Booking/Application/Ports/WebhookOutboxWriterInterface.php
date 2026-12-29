<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Ports;

use App\Modules\Booking\Domain\Entities\Booking;
use App\Shared\Domain\Entities\Admin;
use App\Shared\Domain\Entities\Client;

interface WebhookOutboxWriterInterface
{
    public function enqueueBookingCreated(Booking $booking, Admin $admin, Client $client): void;
}
