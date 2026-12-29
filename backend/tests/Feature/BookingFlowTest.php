<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Modules\Booking\Application\Ports\WebhookOutboxWriterInterface;
use App\Modules\Booking\Domain\Entities\Booking;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Domain\Enums\BookingStatus;
use App\Modules\Booking\Domain\Enums\WebhookEventType;
use App\Modules\Booking\Infrastructure\Webhook\BookingWebhookPublisher;
use App\Shared\Domain\Entities\Admin;
use App\Shared\Domain\Entities\Client;
use Bugfix666\LaravelOutbox\Services\OutboxService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Psr\Clock\ClockInterface;
use Psr\Log\AbstractLogger;
use RuntimeException;
use Tests\Support\RegisteredAdminDTO;
use Tests\TestCase;

final class BookingFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $testNow = CarbonImmutable::parse('2026-12-21 08:00:00', 'Europe/Moscow');
        Carbon::setTestNow($testNow);
        CarbonImmutable::setTestNow($testNow);
        config(['app.timezone' => 'Europe/Moscow']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    public function test_application_clock_uses_the_configured_timezone_and_test_time(): void
    {
        config(['app.timezone' => 'Asia/Tokyo']);

        self::assertSame('2026-12-21 14:00:00+09:00', app(ClockInterface::class)->now()->format('Y-m-d H:i:sP'));
    }

    public function test_all_authentication_routes_are_registered_for_the_otp_verification_flow(): void
    {
        $this->getJson('/api/auth/admin/register')->assertStatus(405);
        $this->getJson('/api/auth/admin/login')->assertStatus(405);
        $this->getJson('/api/auth/client/login')->assertStatus(405);
    }

    public function test_otp_authentication_is_disabled_when_no_code_is_configured(): void
    {
        config(['authentication.otp_code' => '']);

        $this->postJson('/api/auth/admin/register', [
            'firstName' => 'Анна',
            'lastName' => 'Иванова',
            'phone' => '8 900 000-01-20',
            'otp' => '0000',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_OTP');
    }

    public function test_custom_confirmation_code_replaces_the_default_without_losing_leading_zeroes(): void
    {
        config(['authentication.otp_code' => '0284']);
        $data = ['phone' => '89000001234', 'firstName' => 'Тест', 'lastName' => 'Клиент'];
        $this->postJson('/api/auth/client/login', $data + ['otp' => '0000'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'INVALID_OTP');
        $this->postJson('/api/auth/client/login', $data + ['otp' => '0284'])->assertOk()->assertJsonMissingPath('otp');
    }

    public function test_invalid_or_ambiguous_webhook_configuration_never_sends_customer_data(): void
    {
        Http::fake();
        foreach ([['ftp://example.org/hook', 'false'], ['bad-url', 'false'], ['https://example.org/hook', 'true'], ['', 'typo']] as [$url, $simulate]) {
            config(['booking.webhook_url' => $url, 'booking.webhook_simulate' => $simulate]);
            try {
                (new BookingWebhookPublisher)->publish(WebhookEventType::BookingCreated->value, []);
                self::fail('An invalid webhook configuration must be rejected.');
            } catch (RuntimeException $exception) {
                self::assertStringContainsString('BOOKING_WEBHOOK', $exception->getMessage());
            }
        }
        Http::assertNothingSent();
    }

    public function test_webhook_delivery_fails_when_endpoint_is_not_configured(): void
    {
        config(['booking.webhook_url' => null, 'booking.webhook_simulate' => 'false']);

        try {
            (new BookingWebhookPublisher)->publish((string) WebhookEventType::BookingCreated->value, ['event_id' => 'event-1']);
            self::fail('Missing webhook configuration must not be treated as successful delivery.');
        } catch (RuntimeException $exception) {
            self::assertStringContainsString('BOOKING_WEBHOOK_URL is not configured', $exception->getMessage());
        }
    }

    public function test_webhook_delivery_can_be_simulated_only_when_explicitly_enabled(): void
    {
        config(['booking.webhook_url' => ' ', 'booking.webhook_simulate' => 'true']);
        Http::fake();

        $logger = new class
        {
            /** @var list<array{message: string, context: array<string, mixed>}> */
            public array $entries = [];

            /** @param array<string, mixed> $context */
            public function info(string $message, array $context = []): void
            {
                $this->entries[] = compact('message', 'context');
            }
        };
        $originalLogger = Log::getFacadeRoot();
        Log::swap($logger);

        try {
            self::assertTrue((new BookingWebhookPublisher)->publish((string) WebhookEventType::BookingCreated->value, [
                'event_id' => 'event-2',
                'booking' => [
                    'id' => 'booking-2',
                    'client' => ['phone' => '+79990000000'],
                ],
            ]));

            self::assertSame([
                [
                    'message' => 'booking.webhook.simulated',
                    'context' => [
                        'event_id' => 'event-2',
                        'event_type' => WebhookEventType::BookingCreated->value,
                        'booking_id' => 'booking-2',
                    ],
                ],
            ], $logger->entries);
        } finally {
            Log::swap($originalLogger);
        }

        Http::assertNothingSent();
    }

    public function test_rejected_login_keeps_the_error_contract_and_audit_event(): void
    {
        $originalLogger = Log::getFacadeRoot();
        try {
            $logger = new class extends AbstractLogger
            {
                public array $records = [];

                public function log($level, string|\Stringable $message, array $context = []): void
                {
                    $this->records[] = [$level, (string) $message, $context];
                }
            };
            Log::swap($logger);
            $this->postJson('/api/auth/admin/login', ['phone' => '8 900 000-01-60', 'otp' => '1111'])
                ->assertStatus(422)
                ->assertJsonPath('error.code', 'INVALID_OTP')
                ->assertJsonPath('error.message', 'Неверный код подтверждения.')
                ->assertHeader('Cache-Control', 'no-store, private');
            self::assertContains(['notice', 'auth.admin.login.rejected', ['reason' => 'INVALID_OTP']], $logger->records);
        } finally {
            Log::swap($originalLogger);
        }
    }

    public function test_admin_registration_accepts_optional_business_name_and_returns_a_unique_calendar_link(): void
    {
        $first = $this->postJson('/api/auth/admin/register', [
            'firstName' => 'Анна',
            'lastName' => 'Иванова',
            'phone' => '8 900 000-01-21',
            'otp' => '0000',
        ])->assertCreated()->assertJsonPath('admin.businessName', null);

        $second = $this->postJson('/api/auth/admin/register', [
            'firstName' => 'Мария',
            'lastName' => 'Петрова',
            'phone' => '8 900 000-01-22',
            'businessName' => 'Студия',
            'otp' => '0000',
        ])->assertCreated();

        $firstSlug = (string) $first->json('admin.calendarSlug');
        $secondSlug = (string) $second->json('admin.calendarSlug');
        self::assertNotSame('', $firstSlug);
        self::assertNotSame($firstSlug, $secondSlug);

        $this->usingSession($this->sessionId($first))
            ->putJson('/api/admin/schedule', [
                'workingDays' => [1],
                'startTime' => '10:00',
                'endTime' => '12:00',
                'format' => BookingFormat::Individual->name,
            ])
            ->assertOk()
            ->assertJsonPath('calendarLink', '/c/'.$firstSlug);

        $this->getJson('/api/calendar/'.$firstSlug)
            ->assertOk()
            ->assertJsonPath('admin.name', 'Анна Иванова')
            ->assertJsonPath('admin.businessName', null);
    }

    public function test_booking_http_responses_expose_only_the_documented_fields(): void
    {
        $admin = $this->registerAdmin('8 900 000-01-65');
        $slug = $admin->admin->calendarSlug;
        $this->usingSession($admin->sessionId)->getJson('/api/admin/me')->assertOk()->assertExactJson([
            'admin' => [
                'id' => $admin->admin->id,
                'firstName' => 'Анна',
                'lastName' => 'Администратор',
                'phone' => '+79000000165',
                'businessName' => 'Студия',
                'calendarSlug' => $slug,
            ],
            'schedule' => null,
        ]);

        $schedule = [
            'workingDays' => [1],
            'startTime' => '10:00',
            'endTime' => '12:00',
            'format' => BookingFormat::Individual->name,
            'maxParticipants' => 1,
            'slotDurationMinutes' => 60,
        ];
        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [1], 'startTime' => '10:00', 'endTime' => '12:00', 'format' => BookingFormat::Individual->name,
        ])->assertOk()->assertExactJson([
            'schedule' => $schedule,
            'calendarLink' => '/c/'.$slug,
            'message' => 'Расписание сохранено. Поделитесь ссылкой с клиентами.',
        ]);

        $calendar = $this->getJson('/api/calendar/'.$slug)->assertOk()->json();
        self::assertEqualsCanonicalizing(['admin', 'schedule', 'timeZone', 'slots', 'message'], array_keys($calendar));
        self::assertSame(['name' => 'Анна Администратор', 'businessName' => 'Студия'], $calendar['admin']);
        self::assertSame($schedule, $calendar['schedule']);
        self::assertEqualsCanonicalizing(['date', 'startTime', 'available', 'capacity', 'started'], array_keys($calendar['slots'][0]));
        self::assertNull($calendar['message']);

        $clientSession = $this->loginClient('8 900 000-01-66');
        $client = $this->usingSession($clientSession)->getJson('/api/client/me')->assertOk()->json('client');
        self::assertEqualsCanonicalizing(['id', 'firstName', 'lastName', 'phone'], array_keys($client));
        $booked = $this->usingSession($clientSession)->postJson('/api/calendar/'.$slug.'/book', [
            'date' => '2026-12-21', 'startTime' => '10:00',
        ])->assertCreated()->json();
        self::assertEqualsCanonicalizing(['booking', 'message'], array_keys($booked));
        self::assertEqualsCanonicalizing(['id', 'date', 'startTime', 'status'], array_keys($booked['booking']));
        self::assertSame('2026-12-21', $booked['booking']['date']);
        self::assertSame('10:00', $booked['booking']['startTime']);
        self::assertSame(BookingStatus::Confirmed->name, $booked['booking']['status']);
        $bookings = $this->usingSession($clientSession)->getJson('/api/client/bookings')->assertOk()->json();
        self::assertEqualsCanonicalizing(['bookings'], array_keys($bookings));
        self::assertEqualsCanonicalizing(['id', 'date', 'startTime', 'status', 'refreshAfterSeconds', 'adminName', 'businessName'], array_keys($bookings['bookings'][0]));
        self::assertSame($booked['booking']['id'], $bookings['bookings'][0]['id']);
        self::assertSame('Анна Администратор', $bookings['bookings'][0]['adminName']);
        self::assertSame('Студия', $bookings['bookings'][0]['businessName']);
    }

    public function test_first_client_login_requires_name_and_surname_and_saves_the_profile(): void
    {
        $this->postJson('/api/auth/client/login', [
            'phone' => '+7 123 456-78-9',
            'otp' => '0000',
        ])->assertUnprocessable()->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['fields' => ['phone']]]);

        $this->postJson('/api/auth/client/login', [
            'phone' => '8 900 000-01-23',
            'otp' => '0000',
        ])->assertStatus(422)->assertJsonPath('error.code', 'CLIENT_NAME_REQUIRED');

        $login = $this->postJson('/api/auth/client/login', [
            'firstName' => 'Иван',
            'lastName' => 'Смирнов',
            'phone' => '8 900 000-01-23',
            'otp' => '0000',
        ])->assertOk()->assertJsonPath('client.firstName', 'Иван')->assertJsonPath('client.lastName', 'Смирнов');

        $this->usingSession($this->sessionId($login))
            ->getJson('/api/client/me')
            ->assertOk()
            ->assertJsonPath('client.phone', '+79000000123');
    }

    public function test_existing_client_name_is_not_changed_by_login(): void
    {
        $admin = $this->registerAdmin('8 900 000-01-41');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $first = $this->postJson('/api/auth/client/login', [
            'firstName' => 'Иван', 'lastName' => 'Старый', 'phone' => '8 900 000-01-42', 'otp' => '0000',
        ])->assertOk();
        $updated = $this->postJson('/api/auth/client/login', [
            'firstName' => 'Ирина', 'lastName' => 'Новая', 'phone' => '+7 900 000-01-42', 'otp' => '0000',
        ])->assertOk()->assertJsonPath('client.firstName', 'Иван')->assertJsonPath('client.lastName', 'Старый');
        self::assertSame($first->json('client.id'), $updated->json('client.id'));

        $this->usingSession($this->sessionId($updated))
            ->postJson('/api/calendar/'.$admin->admin->calendarSlug.'/book', [
                'date' => now()->toDateString(), 'startTime' => '10:00',
            ])->assertCreated();
        $payload = json_decode((string) DB::table('outbox_messages')->value('payload'), true, flags: JSON_THROW_ON_ERROR);
        self::assertSame('Иван Старый', $payload['client']['name']);

        $this->postJson('/api/auth/client/login', ['phone' => '8 900 000-01-42', 'otp' => '0000'])
            ->assertOk()->assertJsonPath('client.firstName', 'Иван')->assertJsonPath('client.lastName', 'Старый');
        $this->assertDatabaseCount('clients', 1);
    }

    public function test_missing_accounts_and_calendar_return_the_existing_api_errors(): void
    {
        $admin = $this->registerAdmin('8 900 000-01-51');
        $client = $this->postJson('/api/auth/client/login', [
            'firstName' => 'Иван', 'lastName' => 'Клиент', 'phone' => '8 900 000-01-52', 'otp' => '0000',
        ])->assertOk();

        $this->getJson('/api/calendar/'.$admin->admin->calendarSlug)
            ->assertOk()->assertJsonPath('schedule', null)
            ->assertJsonPath('message', 'Расписание ещё не настроено.')->assertJsonCount(0, 'slots');
        $this->getJson('/api/calendar/missing')->assertNotFound()
            ->assertJsonPath('error.code', 'CALENDAR_NOT_FOUND')
            ->assertJsonPath('error.message', 'Календарь не найден.');

        DB::table('admins')->where('id', $admin->admin->id)->delete();
        $this->usingSession($admin->sessionId)->getJson('/api/admin/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [1], 'startTime' => '10:00', 'endTime' => '12:00', 'format' => BookingFormat::Individual->name,
        ])->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');

        DB::table('clients')->where('id', $client->json('client.id'))->delete();
        $this->usingSession($this->sessionId($client))->getJson('/api/client/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_booking_requires_a_client_session(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-14');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);

        $this->postJson('/api/calendar/'.$admin->admin->calendarSlug.'/book', [
            'date' => now()->toDateString(),
            'startTime' => '10:00',
        ])->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');

        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_group_capacity_cannot_overflow_the_database_column(): void
    {
        $admin = $this->registerAdmin('89000008001');
        $this->saveSchedule($admin->sessionId, BookingFormat::Group->name, 2147483647);
        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [1], 'startTime' => '10:00', 'endTime' => '12:00',
            'format' => BookingFormat::Group->name, 'maxParticipants' => 2147483648,
        ])->assertUnprocessable()->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['fields' => ['maxParticipants']]]);
        $this->assertDatabaseHas('schedules', ['admin_id' => $admin->admin->id, 'max_participants' => 2147483647]);
    }

    public function test_booking_replay_returns_the_same_booking_without_reopening_a_cancelled_slot(): void
    {
        $admin = $this->registerAdmin('89000008002');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->usingSession($this->loginClient('89000008003'));
        $url = '/api/calendar/'.$admin->admin->calendarSlug.'/book';
        $data = ['date' => now()->toDateString(), 'startTime' => '10:00'];
        $this->postJson($url, $data, ['Idempotency-Key' => 'invalid'])->assertUnprocessable();
        $headers = ['Idempotency-Key' => (string) Str::uuid()];
        $first = $this->postJson($url, $data, $headers)->assertCreated();
        $this->postJson($url, $data, $headers)->assertCreated()->assertExactJson($first->json());
        $this->postJson($url, ['startTime' => '11:00'] + $data, $headers)
            ->assertConflict()->assertJsonPath('error.code', 'BOOKING_REQUEST_CONFLICT');
        $this->postJson('/api/client/bookings/'.$first->json('booking.id').'/cancel')->assertOk();
        $this->postJson($url, $data, $headers)->assertConflict();
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseCount('outbox_messages', 1);
        $this->usingSession($this->loginClient('89000008004'))->postJson($url, $data, $headers)->assertCreated();
    }

    public function test_history_and_cancellation_use_the_same_start_boundary_in_the_calendar_timezone(): void
    {
        $admin = $this->registerAdmin('89000008005');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->usingSession($this->loginClient('89000008006'));
        $url = '/api/calendar/'.$admin->admin->calendarSlug;
        $data = ['date' => now()->toDateString(), 'startTime' => '10:00'];
        $id = $this->postJson($url.'/book', $data)->assertCreated()->json('booking.id');
        $this->getJson($url)->assertOk()->assertJsonPath('slots.0.startTime', '10:00')->assertJsonPath('slots.0.available', 0);
        foreach ([
            '09:59:59' => [BookingStatus::Confirmed, 1],
            '10:00:00' => [BookingStatus::InProgress, 3600],
            '10:59:59' => [BookingStatus::InProgress, 1],
            '11:00:00' => [BookingStatus::Past, null],
        ] as $time => [$expected, $refreshAfter]) {
            $instant = CarbonImmutable::parse('2026-12-21 '.$time, 'Europe/Moscow');
            Carbon::setTestNow($instant);
            CarbonImmutable::setTestNow($instant);
            $this->getJson('/api/client/bookings')->assertOk()
                ->assertJsonPath('bookings.0.status', $expected->name)
                ->assertJsonPath('bookings.0.refreshAfterSeconds', $refreshAfter);
            if ($expected !== BookingStatus::Confirmed) {
                $this->postJson('/api/client/bookings/'.$id.'/cancel')->assertNotFound()
                    ->assertJsonPath('error.code', 'BOOKING_NOT_CANCELLABLE');
            }
        }
        $this->assertDatabaseHas('bookings', ['id' => $id, 'status' => BookingStatus::Confirmed->value, 'cancelled_at' => null]);
        $this->getJson($url)->assertOk()->assertJsonPath('slots.0.date', '2026-12-28');
    }

    public function test_group_booking_respects_capacity_and_cancellation_releases_a_place(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-01');
        $this->saveSchedule($admin->sessionId, BookingFormat::Group->name, 2);
        $date = now()->toDateString();

        $first = $this->book($admin->admin->calendarSlug, '8 900 000-00-11', $date);
        $this->assertCreated($first);
        $second = $this->book($admin->admin->calendarSlug, '8 900 000-00-12', $date);
        $this->assertCreated($second);

        $this->getJson('/api/calendar/'.$admin->admin->calendarSlug)->assertOk()->assertJsonPath('slots.0.available', 0);
        $third = $this->book($admin->admin->calendarSlug, '8 900 000-00-13', $date);
        $third->assertStatus(409)->assertJsonPath('error.code', 'SLOT_FULL');

        $this->usingSession($this->loginClient('8 900 000-00-11'))
            ->postJson('/api/client/bookings/'.$first->json('booking.id').'/cancel')
            ->assertOk();

        $this->getJson('/api/calendar/'.$admin->admin->calendarSlug)->assertOk()->assertJsonPath('slots.0.available', 1);
        $replacement = $this->book($admin->admin->calendarSlug, '8 900 000-00-13', $date);
        $this->assertCreated($replacement);

        $this->assertDatabaseCount('outbox_messages', 3);
        self::assertSame(WebhookEventType::BookingCreated->value, (int) DB::table('outbox_messages')->value('event_type'));
        self::assertNull(DB::table('outbox_messages')->value('processed_at'));
    }

    public function test_public_calendar_exposes_free_hourly_slots_and_refreshes_after_booking(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-09');
        $this->saveSchedule($admin->sessionId, BookingFormat::Group->name, 2);
        $calendarUrl = '/api/calendar/'.$admin->admin->calendarSlug;

        $initialCalendar = $this->getJson($calendarUrl)
            ->assertOk()
            ->assertJsonPath('schedule.slotDurationMinutes', 60)
            ->assertJsonPath('slots.0.date', now()->toDateString())
            ->assertJsonPath('slots.0.startTime', '10:00')
            ->assertJsonPath('slots.0.available', 2);
        self::assertGreaterThanOrEqual(2, count($initialCalendar->json('slots')));

        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-91', now()->toDateString()));

        $updatedCalendar = $this->getJson($calendarUrl)
            ->assertOk()
            ->assertJsonPath('slots.0.available', 1);
        self::assertGreaterThanOrEqual(2, count($updatedCalendar->json('slots')));
    }

    public function test_individual_slot_allows_only_one_client(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-02');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $date = now()->toDateString();

        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-21', $date));
        $this->book($admin->admin->calendarSlug, '8 900 000-00-22', $date)
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'SLOT_FULL');
    }

    public function test_same_client_cannot_book_the_same_calendar_slot_twice(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-07');
        $this->saveSchedule($admin->sessionId, BookingFormat::Group->name, 3);
        $date = now()->toDateString();

        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-71', $date));
        $this->book($admin->admin->calendarSlug, '+7 900 000-00-71', $date)
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'DUPLICATE_BOOKING');

        $this->assertDatabaseCount('bookings', 1);
    }

    public function test_schedule_cannot_reduce_capacity_below_existing_future_bookings(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-05');
        $this->saveSchedule($admin->sessionId, BookingFormat::Group->name, 2);
        $date = now()->toDateString();

        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-51', $date));
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-52', $date));

        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [(int) now()->format('w')],
            'startTime' => '10:00',
            'endTime' => '12:00',
            'format' => BookingFormat::Individual->name,
        ])->assertStatus(409)->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');
    }

    public function test_schedule_cannot_move_hours_away_from_an_existing_future_booking(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-08');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-81', now()->toDateString()));

        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [(int) now()->format('w')],
            'startTime' => '11:00',
            'endTime' => '13:00',
            'format' => BookingFormat::Individual->name,
        ])->assertStatus(409)->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');
    }

    public function test_schedule_changes_ignore_bookings_that_have_already_started_or_passed_today(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-13');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-01-31', now()->toDateString()));

        $afterAppointment = CarbonImmutable::parse('2026-12-21 11:00:00', 'Europe/Moscow');
        Carbon::setTestNow($afterAppointment);
        CarbonImmutable::setTestNow($afterAppointment);

        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [(int) now()->format('w')],
            'startTime' => '11:00',
            'endTime' => '13:00',
            'format' => BookingFormat::Individual->name,
        ])->assertOk();
    }

    public function test_outbox_publishes_webhooks_with_idempotency_and_retries_failures(): void
    {
        config(['booking.webhook_simulate' => 'false', 'booking.webhook_url' => 'https://hooks.example.test/bookings']);
        Http::fake(['hooks.example.test/*' => Http::sequence()->push([], 503)->push([], 204)]);

        $admin = $this->registerAdmin('8 900 000-00-06');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-61', now()->toDateString()));

        $event = DB::table('outbox_messages')->first();
        self::assertNotNull($event);
        self::assertSame(WebhookEventType::BookingCreated->value, (int) $event->event_type);
        self::assertSame(0, (int) $event->attempts);
        self::assertNull($event->processed_at);

        $payload = json_decode((string) $event->payload, true, flags: JSON_THROW_ON_ERROR);
        self::assertIsArray($payload);
        self::assertNotEmpty($payload['event_id']);
        self::assertEqualsCanonicalizing(['event_id', 'occurredAt', 'booking', 'admin', 'client'], array_keys($payload));
        self::assertEqualsCanonicalizing(['id', 'date', 'startTime', 'status', 'createdAt'], array_keys($payload['booking']));
        self::assertEqualsCanonicalizing(['id', 'name', 'businessName', 'phone'], array_keys($payload['admin']));
        self::assertEqualsCanonicalizing(['id', 'name', 'phone'], array_keys($payload['client']));

        $booking = DB::table('bookings')->first();
        $adminProfile = DB::table('admins')->where('id', $booking->admin_id)->first();
        $clientProfile = DB::table('clients')->where('id', $booking->client_id)->first();

        self::assertSame((string) $booking->id, $payload['booking']['id']);
        self::assertSame((string) $booking->date, $payload['booking']['date']);
        self::assertNotEmpty($payload['booking']['startTime']);
        self::assertSame(BookingStatus::Confirmed->value, $payload['booking']['status']);
        self::assertSame($payload['booking']['createdAt'], $payload['occurredAt']);
        self::assertSame((string) $adminProfile->id, $payload['admin']['id']);
        self::assertSame($adminProfile->first_name.' '.$adminProfile->last_name, $payload['admin']['name']);
        self::assertSame($adminProfile->business_name, $payload['admin']['businessName']);
        self::assertSame($adminProfile->phone, $payload['admin']['phone']);
        self::assertSame((string) $clientProfile->id, $payload['client']['id']);
        self::assertSame($clientProfile->first_name.' '.$clientProfile->last_name, $payload['client']['name']);
        self::assertSame($clientProfile->phone, $payload['client']['phone']);

        $eventId = (string) $payload['event_id'];

        self::assertSame(0, app(OutboxService::class)->processBatch(1));
        $failedAttempt = DB::table('outbox_messages')->where('id', $event->id)->first();
        self::assertNotNull($failedAttempt);
        self::assertSame(1, (int) $failedAttempt->attempts);
        self::assertNull($failedAttempt->processed_at);
        self::assertNotNull($failedAttempt->last_error);

        DB::table('outbox_messages')->where('id', $event->id)->update([
            'available_at' => now()->subSecond(),
            'locked_at' => null,
            'lock_token' => null,
        ]);

        self::assertSame(1, app(OutboxService::class)->processBatch(1));
        $processed = DB::table('outbox_messages')->where('id', $event->id)->first();
        self::assertNotNull($processed?->processed_at);
        self::assertSame(2, (int) $processed?->attempts);

        Http::assertSentCount(2);
        $recordedRequests = Http::recorded();
        self::assertCount(2, $recordedRequests, 'The failed delivery must be retried exactly once.');

        foreach ($recordedRequests as $index => [$request, $response]) {
            self::assertInstanceOf(Request::class, $request);
            self::assertInstanceOf(Response::class, $response);
            self::assertSame($index === 0 ? 503 : 204, $response->status());
            self::assertSame('POST', $request->method());
            self::assertTrue($request->hasHeader('X-Webhook-Event-Id', $eventId));
            self::assertTrue($request->hasHeader('Idempotency-Key', $eventId));
            self::assertSame(['event' => WebhookEventType::BookingCreated->value] + $payload, $request->data());
        }

        self::assertSame(0, app(OutboxService::class)->processBatch(1), 'A delivered event must not be sent again.');
        Http::assertSentCount(2);
    }

    public function test_outbox_stops_retrying_after_the_configured_limit(): void
    {
        config(['booking.webhook_simulate' => 'false', 'booking.webhook_url' => 'https://hooks.example.test/bookings', 'outbox.retry.max_attempts' => 2]);
        Http::fake(['hooks.example.test/*' => Http::response([], 503)]);
        $admin = $this->registerAdmin('8 900 000-00-16');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-17', now()->toDateString()));
        $outbox = app(OutboxService::class);
        self::assertSame(0, $outbox->processBatch(1));
        DB::table('outbox_messages')->update(['available_at' => now()->subSecond()]);
        self::assertSame(0, $outbox->processBatch(1));
        $event = DB::table('outbox_messages')->first();
        self::assertSame(2, (int) $event->attempts);
        self::assertNotNull($event->failed_at);
        self::assertNull($event->processed_at);
        self::assertSame(0, $outbox->processBatch(1));
        Http::assertSentCount(2);
    }

    public function test_scheduled_outbox_command_processes_pending_webhooks(): void
    {
        config(['booking.webhook_url' => null, 'booking.webhook_simulate' => 'true']);
        $admin = $this->registerAdmin('8 900 000-00-26');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-27', now()->toDateString()));
        $this->artisan('outbox:process', ['--batch-size' => 1])->assertExitCode(0);
        self::assertNotNull(DB::table('outbox_messages')->value('processed_at'));
    }

    public function test_expired_outbox_lease_is_reclaimed(): void
    {
        config(['booking.webhook_simulate' => 'false', 'booking.webhook_url' => 'https://hooks.example.test/bookings', 'outbox.worker.message_lock_timeout' => 120]);
        Http::fake(['hooks.example.test/*' => Http::response([], 204)]);
        $admin = $this->registerAdmin('8 900 000-00-28');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->assertCreated($this->book($admin->admin->calendarSlug, '8 900 000-00-29', now()->toDateString()));
        DB::table('outbox_messages')->update(['locked_at' => now()->subSeconds(121), 'lock_token' => (string) Str::uuid(), 'attempts' => 1]);
        self::assertSame(1, app(OutboxService::class)->processBatch(1));
        $event = DB::table('outbox_messages')->first();
        self::assertSame(2, (int) $event->attempts);
        self::assertNotNull($event->processed_at);
        self::assertNull($event->lock_token);
        Http::assertSentCount(1);
    }

    public function test_booking_is_rolled_back_if_outbox_write_fails(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-18');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $this->app->bind(WebhookOutboxWriterInterface::class, static fn () => new class implements WebhookOutboxWriterInterface
        {
            public function enqueueBookingCreated(Booking $booking, Admin $admin, Client $client): void
            {
                throw new RuntimeException('Outbox write failed.');
            }
        });
        $this->book($admin->admin->calendarSlug, '8 900 000-00-19', now()->toDateString())->assertStatus(500);
        $this->assertDatabaseCount('bookings', 0);
        $this->assertDatabaseCount('outbox_messages', 0);
    }

    public function test_guest_receives_json_unauthorized_even_without_accept_header(): void
    {
        $this->get('/api/client/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
        $this->get('/api/admin/me')->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }

    public function test_session_cookie_is_rotated_and_logout_keeps_the_other_role(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-42');
        $both = $this->loginClient('8 900 000-00-43', $admin->sessionId);
        self::assertNotSame($admin->sessionId, $both);
        $this->usingSession($both)->getJson('/api/admin/me')->assertOk()->assertJsonPath('admin.id', $admin->admin->id);
        $this->usingSession($both)->getJson('/api/client/me')->assertOk();
        $logout = $this->usingSession($both)->postJson('/api/client/logout')->assertOk();
        $remaining = $this->sessionId($logout);
        self::assertNotSame($both, $remaining);
        $this->usingSession($both)->getJson('/api/client/me')->assertUnauthorized();
        $this->usingSession($remaining)->getJson('/api/admin/me')->assertOk();
        $this->usingSession($remaining)->getJson('/api/client/me')->assertUnauthorized();
        $this->usingSession($admin->sessionId)->getJson('/api/admin/me')->assertUnauthorized();
    }

    public function test_redis_sessions_are_independent_across_browsers_and_expire(): void
    {
        self::assertSame('redis', config('session.driver'));
        self::assertFalse(Schema::hasTable('auth_sessions'));
        self::assertFalse(Schema::hasTable('sessions'));
        $first = $this->loginClient('8 900 000-00-44');
        $second = $this->loginClient('+7 900 000-00-44');
        self::assertNotSame($first, $second);
        $this->usingSession($first)->getJson('/api/client/me')->assertOk();
        $this->usingSession($first)->postJson('/api/client/logout')->assertOk();
        $this->usingSession($first)->getJson('/api/client/me')->assertUnauthorized();
        $this->usingSession($second)->getJson('/api/client/me')->assertOk();
        $handler = app('session.store')->getHandler();
        self::assertEqualsWithDelta(config('session.lifetime') * 60, $handler->getCache()->getStore()->getRedis()
            ->connection(config('session.connection'))->ttl($handler->getCache()->getStore()->getPrefix().$second), 2);
        $handler->destroy($second);
        $this->usingSession($second)->getJson('/api/client/me')->assertUnauthorized();
    }

    public function test_calendar_and_booking_share_the_same_inclusive_last_day(): void
    {
        config(['booking.calendar_days_ahead' => 1]);
        $admin = $this->registerAdmin('89000000234');
        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [1, 2], 'startTime' => '10:00', 'endTime' => '11:00', 'format' => BookingFormat::Individual->name,
        ])->assertOk();
        $slug = $admin->admin->calendarSlug;
        $url = '/api/calendar/'.$slug;

        $this->getJson($url)->assertOk()->assertJsonCount(1, 'slots')
            ->assertJsonPath('slots.0.date', '2026-12-21')->assertJsonPath('slots.0.available', 1);
        $this->book($slug, '89000000235', '2026-12-22')->assertConflict()->assertJsonPath('error.code', 'SLOT_UNAVAILABLE');
        $this->book($slug, '89000000235', '2026-12-21')->assertCreated();
        $this->getJson($url)->assertOk()->assertJsonPath('slots.0.available', 0);
    }

    public function test_monday_keeps_all_eight_hours_and_only_blocks_started_times_today(): void
    {
        $admin = $this->registerAdmin('89000000232');
        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [1], 'startTime' => '10:00', 'endTime' => '18:00', 'format' => BookingFormat::Individual->name,
        ])->assertOk();
        $url = '/api/calendar/'.$admin->admin->calendarSlug;
        $now = CarbonImmutable::parse('2026-12-21 13:15', 'Europe/Moscow');
        Carbon::setTestNow($now);
        CarbonImmutable::setTestNow($now);
        $calendar = $this->getJson($url)->assertOk()->assertJsonPath('timeZone', 'Europe/Moscow');
        $hours = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
        foreach (['2026-12-21', '2026-12-28'] as $date) {
            $slots = array_filter($calendar->json('slots'), fn ($slot) => $slot['date'] === $date);
            self::assertSame($hours, array_column($slots, 'startTime'));
            self::assertSame($date === '2026-12-21' ? [0, 0, 0, 0, 1, 1, 1, 1] : array_fill(0, 8, 1), array_column($slots, 'available'));
        }
        $calendar->assertJsonPath('slots.0.started', true)->assertJsonPath('slots.4.started', false);
        $this->book($admin->admin->calendarSlug, '89000000233', '2026-12-21')->assertConflict();
        $this->book($admin->admin->calendarSlug, '89000000233', '2026-12-28')->assertCreated();
    }

    public function test_uuid_and_numeric_storage_use_enum_names_over_http(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-45');
        $this->saveSchedule($admin->sessionId, BookingFormat::Individual->name, 1);
        $sessionId = $this->loginClient('8 900 000-00-46');
        $client = $this->usingSession($sessionId)->getJson('/api/client/me')->assertOk()->json('client');
        $booked = $this->usingSession($sessionId)->postJson('/api/calendar/'.$admin->admin->calendarSlug.'/book', [
            'date' => now()->toDateString(), 'startTime' => '10:00',
        ])->assertCreated()->assertJsonPath('booking.status', BookingStatus::Confirmed->name);
        self::assertTrue(Str::isUuid($admin->admin->id));
        self::assertTrue(Str::isUuid($client['id']));
        self::assertTrue(Str::isUuid((string) $booked->json('booking.id')));
        self::assertSame(BookingFormat::Individual->value, (int) DB::table('schedules')->where('admin_id', $admin->admin->id)->value('format'));
        self::assertSame(BookingStatus::Confirmed->value, (int) DB::table('bookings')->where('id', $booked->json('booking.id'))->value('status'));
        if (DB::getDriverName() === 'pgsql') {
            foreach ([['admins', 'id'], ['clients', 'id'], ['bookings', 'id'], ['bookings', 'admin_id'], ['bookings', 'client_id'], ['schedules', 'admin_id']] as [$table, $column]) {
                self::assertSame('uuid', DB::table('information_schema.columns')->where('table_schema', 'public')->where('table_name', $table)->where('column_name', $column)->value('data_type'));
            }
            foreach ([['bookings', 'status'], ['schedules', 'format'], ['outbox_messages', 'aggregate_type'], ['outbox_messages', 'event_type']] as [$table, $column]) {
                self::assertSame('smallint', DB::table('information_schema.columns')->where('table_schema', 'public')->where('table_name', $table)->where('column_name', $column)->value('data_type'));
            }
        }
        $this->usingSession($admin->sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [1], 'startTime' => '10:00', 'endTime' => '12:00', 'format' => BookingFormat::Individual->value,
        ])->assertUnprocessable();
    }

    public function test_file_logging_writes_debug_and_error_levels_to_laravel_log(): void
    {
        self::assertContains('single', config('logging.channels.stack.channels'));
        self::assertContains('stderr', config('logging.channels.stack.channels'));
        self::assertSame(storage_path('logs/laravel.log'), config('logging.channels.single.path'));
        self::assertSame('debug', config('logging.channels.single.level'));

        Log::channel('single')->debug('booking.test.file_logging_probe');
        Log::channel('single')->error('booking.test.file_error_probe');
        self::assertFileExists(storage_path('logs/laravel.log'));
        $contents = (string) file_get_contents(storage_path('logs/laravel.log'));
        self::assertStringContainsString('booking.test.file_logging_probe', $contents);
        self::assertStringContainsString('booking.test.file_error_probe', $contents);
    }

    public function test_uncaught_server_exceptions_are_written_to_laravel_log(): void
    {
        $marker = 'booking.test.unhandled_exception.'.bin2hex(random_bytes(6));
        $originalDefaultChannel = (string) config('logging.default');

        // Keep the exception in Laravel's file log without duplicating its stack trace to STDERR.
        Log::setDefaultDriver('single');

        try {
            Route::get('/__test/logging-failure', static function () use ($marker): never {
                throw new RuntimeException($marker);
            });

            $this->getJson('/__test/logging-failure')->assertStatus(500);

            $contents = (string) file_get_contents(storage_path('logs/laravel.log'));
            self::assertStringContainsString($marker, $contents);
        } finally {
            Log::setDefaultDriver($originalDefaultChannel);
        }
    }

    public function test_client_sees_bookings_for_multiple_admins_and_sessions_can_be_revoked(): void
    {
        $firstAdmin = $this->registerAdmin('8 900 000-00-03');
        $this->saveSchedule($firstAdmin->sessionId, BookingFormat::Individual->name, 1);
        $secondAdmin = $this->registerAdmin('8 900 000-00-04');
        $this->saveSchedule($secondAdmin->sessionId, BookingFormat::Individual->name, 1);
        $date = now()->toDateString();

        $firstBooking = $this->book($firstAdmin->admin->calendarSlug, '8 900 000-00-31', $date);
        $secondBooking = $this->book($secondAdmin->admin->calendarSlug, '8 900 000-00-31', $date);
        $clientSession = $this->loginClient('8 900 000-00-31');

        $this->usingSession($clientSession)->getJson('/api/client/me')->assertOk()
            ->assertJsonPath('client.phone', '+79000000031');
        $this->usingSession($clientSession)
            ->getJson('/api/client/bookings')
            ->assertOk()
            ->assertJsonCount(2, 'bookings');

        $this->usingSession($clientSession)->getJson('/api/admin/me')->assertUnauthorized();
        $this->usingSession($clientSession)->postJson('/api/client/logout')->assertOk();
        $this->usingSession($clientSession)->getJson('/api/client/bookings')->assertUnauthorized();

        $this->assertSame(BookingStatus::Confirmed->name, $firstBooking->json('booking.status'));
    }

    public function test_client_cannot_cancel_another_clients_booking(): void
    {
        $admin = $this->registerAdmin('8 900 000-00-10');
        $this->saveSchedule($admin->sessionId, BookingFormat::Group->name, 3);
        $date = now()->toDateString();

        $ownerBooking = $this->book($admin->admin->calendarSlug, '8 900 000-01-01', $date);
        $otherClientBooking = $this->book($admin->admin->calendarSlug, '8 900 000-01-02', $date);
        $ownerBooking->assertCreated();
        $otherClientBooking->assertCreated();

        $this->usingSession($this->loginClient('8 900 000-01-02'))
            ->postJson('/api/client/bookings/'.$ownerBooking->json('booking.id').'/cancel')
            ->assertNotFound()->assertJsonPath('error.code', 'BOOKING_NOT_CANCELLABLE')
            ->assertJsonPath('error.message', 'Запись не найдена, уже началась или отменена.');

        $this->assertDatabaseHas('bookings', [
            'id' => $ownerBooking->json('booking.id'),
            'status' => BookingStatus::Confirmed->value,
        ]);
    }

    public function test_registration_rejects_names_containing_only_whitespace(): void
    {
        $this->postJson('/api/auth/admin/register', [
            'firstName' => '   ',
            'lastName' => 'Администратор',
            'phone' => '8 900 000-01-11',
            'otp' => '0000',
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->assertDatabaseCount('admins', 0);
    }

    public function test_wrong_otp_and_duplicate_admin_registration_are_rejected(): void
    {
        $this->postJson('/api/auth/admin/login', [
            'phone' => '8 900 000-00-40',
            'otp' => '0000',
        ])->assertNotFound()->assertJsonPath('error.code', 'ADMIN_NOT_FOUND');

        $this->postJson('/api/auth/admin/register', [
            'firstName' => 'Тест',
            'lastName' => 'Админ',
            'phone' => '8 900 000-00-41',
            'otp' => '1111',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_OTP');

        $this->registerAdmin('8 900 000-00-41');
        $this->postJson('/api/auth/admin/register', [
            'firstName' => 'Тест',
            'lastName' => 'Админ',
            'phone' => '+79000000041',
            'otp' => '0000',
        ])->assertStatus(409)->assertJsonPath('error.code', 'ADMIN_ALREADY_EXISTS');

        $login = $this->postJson('/api/auth/admin/login', [
            'phone' => '8 900 000-00-41',
            'otp' => '0000',
        ])->assertOk()->assertJsonStructure(['admin' => ['id', 'calendarSlug']]);
        $this->usingSession($this->sessionId($login))->getJson('/api/admin/me')->assertOk();
    }

    // Each simulated HTTP request must resolve its guards from its own cookie.
    public function call($method, $uri, $parameters = [], $cookies = [], $files = [], $server = [], $content = null)
    {
        Auth::forgetGuards();
        app('session.store')->flush();

        return parent::call($method, $uri, $parameters, $cookies, $files, $server, $content);
    }

    private function sessionId(TestResponse $response): string
    {
        $response->assertJsonMissingPath('token');
        $cookie = $response->getCookie(config('session.cookie'));
        self::assertNotNull($cookie);
        self::assertTrue($cookie->isHttpOnly());

        return (string) $cookie->getValue();
    }

    private function usingSession(string $id): self
    {
        return $this->withCredentials()->withCookie(config('session.cookie'), $id);
    }

    private function registerAdmin(string $phone): RegisteredAdminDTO
    {
        $this->usingSession('');
        $response = $this->postJson('/api/auth/admin/register', [
            'firstName' => 'Анна',
            'lastName' => 'Администратор',
            'phone' => $phone,
            'businessName' => 'Студия',
            'otp' => '0000',
        ])->assertCreated();

        $admin = (object) $response->json('admin');

        return new RegisteredAdminDTO(
            new Admin(
                (string) $admin->id,
                (string) $admin->firstName,
                (string) $admin->lastName,
                (string) $admin->phone,
                $admin->businessName === null ? null : (string) $admin->businessName,
                (string) $admin->calendarSlug,
            ),
            $this->sessionId($response),
        );
    }

    private function saveSchedule(string $sessionId, string $format, int $capacity): void
    {
        $this->usingSession($sessionId)->putJson('/api/admin/schedule', [
            'workingDays' => [(int) now()->format('w')],
            'startTime' => '10:00',
            'endTime' => '12:00',
            'format' => $format,
            'maxParticipants' => $capacity,
        ])->assertOk();
    }

    private function loginClient(string $phone, ?string $sessionId = null): string
    {
        $this->usingSession($sessionId ?? '');

        return $this->sessionId($this->postJson('/api/auth/client/login', [
            'phone' => $phone,
            'otp' => '0000',
            'firstName' => 'Иван',
            'lastName' => 'Клиент',
        ])->assertOk());
    }

    private function book(string $slug, string $phone, string $date): TestResponse
    {
        return $this->usingSession($this->loginClient($phone))->postJson('/api/calendar/'.$slug.'/book', [
            'date' => $date,
            'startTime' => '10:00',
        ]);
    }

    private function assertCreated(TestResponse $response): void
    {
        $response->assertCreated()
            ->assertJsonPath('booking.status', BookingStatus::Confirmed->name)
            ->assertJsonStructure(['booking' => ['id', 'date', 'startTime', 'status'], 'message']);
    }
}
