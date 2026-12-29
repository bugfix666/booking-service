<?php

declare(strict_types=1);

namespace Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;

trait CreatesApplication
{
    public function createApplication(): Application
    {
        $app = require __DIR__.'/../bootstrap/app.php';
        $app->make(Kernel::class)->bootstrap();

        $config = $app['config'];
        if (getenv('BOOKING_CONCURRENCY_DISPOSABLE') === '1' && $config->get('database.default') !== 'pgsql') {
            throw new \RuntimeException('The disposable PostgreSQL test suite must use PostgreSQL.');
        }
        if ($config->get('database.default') === 'pgsql'
            && (getenv('BOOKING_CONCURRENCY_DISPOSABLE') !== '1'
                || $config->get('app.env') !== 'testing'
                || $config->get('database.connections.pgsql.host') !== 'postgres'
                || $config->get('database.connections.pgsql.database') !== 'booking_concurrency_test'
                || $config->get('database.connections.pgsql.url'))) {
            throw new \RuntimeException('PostgreSQL feature tests require the disposable Compose test database.');
        }

        return $app;
    }
}
