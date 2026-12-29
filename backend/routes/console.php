<?php

declare(strict_types=1);

use App\Shared\Domain\Exceptions\InvalidPhoneNumberException;
use App\Shared\Domain\ValueObjects\PhoneNumberValueObject;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Schedule::command('outbox:process --batch-size=50')
    ->everyMinute()
    ->withoutOverlapping();

Schedule::command('outbox:cleanup --days=30')
    ->dailyAt('03:15')
    ->withoutOverlapping();

Artisan::command('clients:invalid-phones', function (): int {
    $invalid = [];
    foreach (DB::table('clients')->select(['id', 'first_name', 'last_name', 'phone'])->orderBy('id')->cursor() as $client) {
        try {
            PhoneNumberValueObject::from($client->phone);
        } catch (InvalidPhoneNumberException) {
            $invalid[] = [$client->id, $client->first_name, $client->last_name, $client->phone];
        }
    }
    if ($invalid === []) {
        $this->info('Клиентов с некорректными номерами нет.');
    } else {
        $this->table(['ID', 'Имя', 'Фамилия', 'Сохранённый номер'], $invalid);
    }

    return 0;
})->purpose('Показать клиентов со старыми некорректными номерами');

Artisan::command('clients:repair-phone {client} {phone} {--apply}', function (string $client, string $phone): int {
    try {
        $corrected = PhoneNumberValueObject::from($phone)->value;
    } catch (InvalidPhoneNumberException $exception) {
        $this->error($exception->getMessage());

        return 1;
    }

    $current = DB::table('clients')->where('id', $client)->value('phone');
    if (! is_string($current)) {
        $this->error('Клиент не найден.');

        return 1;
    }

    try {
        PhoneNumberValueObject::from($current);
        $this->error('Текущий номер корректен; команда предназначена только для старых некорректных номеров.');

        return 1;
    } catch (InvalidPhoneNumberException) {
        // The existing value is malformed and needs an explicitly verified replacement.
    }

    if (DB::table('clients')->where('phone', $corrected)->where('id', '<>', $client)->exists()) {
        $this->error('Новый номер уже принадлежит другому клиенту; автоматическое объединение запрещено.');

        return 1;
    }

    if (! $this->option('apply')) {
        $this->line("Клиент {$client}: {$current} → {$corrected}. Для сохранения повторите команду с --apply.");

        return 0;
    }

    try {
        $updated = DB::table('clients')->where('id', $client)->where('phone', $current)
            ->update(['phone' => $corrected, 'updated_at' => now()]);
    } catch (QueryException) {
        $this->error('Не удалось сохранить номер. Проверьте, не занят ли он другим клиентом.');

        return 1;
    }
    if ($updated !== 1) {
        $this->error('Номер клиента уже изменился; повторите проверку.');

        return 1;
    }

    $this->info('Номер исправлен; профиль и его записи сохранены.');

    return 0;
})->purpose('Исправить ранее сохранённый неполный номер клиента после ручной проверки');
