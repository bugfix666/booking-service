<?php

declare(strict_types=1);

use App\Modules\Booking\Application\Services\CreateBookingService;
use App\Modules\Booking\Domain\Exceptions\SlotFullException;
use App\Modules\Booking\Infrastructure\Persistence\Models\ClientModel;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (getenv('BOOKING_CONCURRENCY_DISPOSABLE') !== '1' || count($argv) !== 5) {
    throw new RuntimeException('This worker is only for the disposable concurrency test.');
}

try {
    app(CreateBookingService::class)->handle($argv[1], ClientModel::findOrFail($argv[2])->profile(), $argv[3], $argv[4]);
    echo "CREATED\n";
} catch (SlotFullException) {
    echo "FULL\n";
}
