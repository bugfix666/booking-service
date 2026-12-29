<?php

declare(strict_types=1);

namespace App\Providers;

use Carbon\FactoryImmutable;
use Illuminate\Support\ServiceProvider;
use Psr\Clock\ClockInterface;

final class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(ClockInterface::class, static fn () => new FactoryImmutable([
            'timezone' => config('app.timezone'),
        ]));
    }
}
