<?php

declare(strict_types=1);

use App\Modules\Booking\Infrastructure\Webhook\BookingWebhookPublisher;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! preg_match('/\A[0-9]{4}\z/', (string) config('authentication.otp_code'))) {
    fwrite(STDERR, "AUTH_OTP_CODE must contain four digits.\n");
    exit(1);
}
try {
    BookingWebhookPublisher::endpoint();
} catch (RuntimeException $exception) {
    fwrite(STDERR, $exception->getMessage().PHP_EOL);
    exit(1);
}
if (in_array('--config-only', $argv, true)) {
    exit(0);
}

DB::select('select 1');
Redis::connection()->ping();

echo "PostgreSQL and Redis are reachable.\n";
