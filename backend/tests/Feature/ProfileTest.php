<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Modules\Auth\PublicApi\PrincipalProfileDirectoryInterface;
use App\Modules\Booking\Infrastructure\Persistence\Models\ClientModel;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

final class ProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_returning_client_is_loaded_once_on_login(): void
    {
        $profile = app(PrincipalProfileDirectoryInterface::class)
            ->findOrCreateClient('+79000000011', 'Иван', 'Клиент')->profile();

        $this->expectsDatabaseQueryCount(1);
        $this->postJson('/api/auth/client/login', ['phone' => '8 900 000-00-11', 'otp' => '0000'])
            ->assertOk()->assertJsonPath('client.id', $profile->id);
    }

    public function test_invalid_code_prevents_account_queries_on_all_sign_in_routes(): void
    {
        $this->expectsDatabaseQueryCount(0);
        foreach (['admin/login', 'admin/register', 'client/login'] as $path) {
            $this->postJson('/api/auth/'.$path, [
                'phone' => '+79000000012', 'otp' => '9999', 'firstName' => 'Иван', 'lastName' => 'Клиент',
            ])->assertUnprocessable()->assertJsonPath('error.code', 'INVALID_OTP');
        }
    }

    public function test_duplicate_phone_is_not_a_second_registration(): void
    {
        $body = ['phone' => '8 900 000-00-01', 'otp' => '0000', 'firstName' => 'Анна', 'lastName' => 'Иванова'];
        $this->postJson('/api/auth/admin/register', $body)->assertCreated();
        $body['phone'] = '+79000000001';
        $body['firstName'] = 'Мария';
        $this->postJson('/api/auth/admin/register', $body)->assertConflict()->assertJsonPath('error.code', 'ADMIN_ALREADY_EXISTS');
        $this->assertDatabaseCount('admins', 1);
        $this->assertDatabaseHas('admins', ['phone' => $body['phone'], 'first_name' => 'Анна']);
    }

    public function test_unrelated_slug_collision_is_not_reported_as_a_phone_conflict(): void
    {
        Str::createRandomStringsUsing(static fn (int $length) => str_repeat('a', $length));
        try {
            $profiles = app(PrincipalProfileDirectoryInterface::class);
            $profiles->registerAdmin('Анна', 'Иванова', '+79000000001', null);
            $this->expectException(UniqueConstraintViolationException::class);
            $profiles->registerAdmin('Анна', 'Иванова', '+79000000002', null);
        } finally {
            Str::createRandomStringsNormally();
        }
    }

    public function test_incomplete_first_login_creates_nothing_and_existing_names_are_preserved(): void
    {
        $body = ['phone' => '8 900 000-00-02', 'otp' => '0000', 'firstName' => 'Иван'];
        $this->postJson('/api/auth/client/login', $body)->assertStatus(422)->assertJsonPath('error.code', 'CLIENT_NAME_REQUIRED');
        $this->assertDatabaseCount('clients', 0);
        $body['lastName'] = 'Клиент';
        $this->postJson('/api/auth/client/login', $body)->assertOk();
        $body['firstName'] = 'Другое';
        $this->postJson('/api/auth/client/login', $body)->assertOk()->assertJsonPath('client.firstName', 'Иван');
        $this->assertDatabaseCount('clients', 1);
        self::assertTrue(Str::isUuid(ClientModel::sole()->id, 4));
    }
}
