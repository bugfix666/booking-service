<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Modules\Booking\Domain\Enums\BookingStatus;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class RepairClientPhoneTest extends TestCase
{
    use RefreshDatabase;

    public function test_repair_is_explicit_and_preserves_the_client_and_bookings(): void
    {
        $client = (string) Str::uuid();
        $admin = (string) Str::uuid();
        $booking = (string) Str::uuid();
        DB::table('clients')->insert(['id' => $client, 'first_name' => 'Иван', 'last_name' => 'Клиент', 'phone' => '+7123456789']);
        DB::table('admins')->insert(['id' => $admin, 'first_name' => 'Анна', 'last_name' => 'Мастер', 'phone' => '+79000000001', 'calendar_slug' => 'repairtest']);
        DB::table('bookings')->insert(['id' => $booking, 'admin_id' => $admin, 'client_id' => $client, 'date' => '2027-01-01', 'start_time' => '10:00', 'status' => BookingStatus::Confirmed->value]);

        $this->artisan('clients:invalid-phones')->expectsOutputToContain($client)->assertExitCode(0);

        $this->artisan('clients:repair-phone', ['client' => $client, 'phone' => '8123456789'])->assertExitCode(0);
        $this->assertDatabaseHas('clients', ['id' => $client, 'phone' => '+7123456789']);

        $this->artisan('clients:repair-phone', ['client' => $client, 'phone' => '8123456789', '--apply' => true])->assertExitCode(0);
        $this->assertDatabaseHas('clients', ['id' => $client, 'phone' => '+78123456789']);
        $this->artisan('clients:invalid-phones')->expectsOutput('Клиентов с некорректными номерами нет.')->assertExitCode(0);
        $this->assertDatabaseHas('bookings', ['id' => $booking, 'client_id' => $client]);
        $this->postJson('/api/auth/client/login', ['phone' => '+78123456789', 'otp' => '0000'])
            ->assertOk()->assertJsonPath('client.id', $client)->assertJsonPath('client.firstName', 'Иван');
    }

    public function test_repair_rejects_an_existing_number_without_changing_either_client(): void
    {
        $client = (string) Str::uuid();
        $other = (string) Str::uuid();
        DB::table('clients')->insert([
            ['id' => $client, 'first_name' => 'Иван', 'last_name' => 'Клиент', 'phone' => '+7123456789'],
            ['id' => $other, 'first_name' => 'Анна', 'last_name' => 'Клиент', 'phone' => '+78123456789'],
        ]);

        $this->artisan('clients:repair-phone', ['client' => $client, 'phone' => '8123456789', '--apply' => true])->assertExitCode(1);
        $this->assertDatabaseHas('clients', ['id' => $client, 'phone' => '+7123456789']);
        $this->assertDatabaseHas('clients', ['id' => $other, 'phone' => '+78123456789']);
    }
}
