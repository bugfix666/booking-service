<?php

declare(strict_types=1);

use App\Modules\Auth\PublicApi\AuthenticationRejectedException;
use App\Modules\Booking\Domain\Exceptions\AdminNotFoundException;
use App\Modules\Booking\Domain\Exceptions\BookingNotCancellableException;
use App\Modules\Booking\Domain\Exceptions\BookingRequestConflictException;
use App\Modules\Booking\Domain\Exceptions\CalendarNotFoundException;
use App\Modules\Booking\Domain\Exceptions\DuplicateBookingException;
use App\Modules\Booking\Domain\Exceptions\ScheduleConflictException;
use App\Modules\Booking\Domain\Exceptions\ScheduleNotConfiguredException;
use App\Modules\Booking\Domain\Exceptions\SlotFullException;
use App\Modules\Booking\Domain\Exceptions\SlotUnavailableException;
use App\Shared\Presentation\Http\PreventApiCaching;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->redirectGuestsTo(null);
        $middleware->api(prepend: [PreventApiCaching::class]);

        if (env('TRUSTED_PROXIES') === '*') {
            $middleware->trustProxies(at: '*');
        }
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontFlash(['otp', 'phone']);

        $bookingErrors = [
            AdminNotFoundException::class => ['ADMIN_NOT_FOUND', 404],
            BookingNotCancellableException::class => ['BOOKING_NOT_CANCELLABLE', 404],
            BookingRequestConflictException::class => ['BOOKING_REQUEST_CONFLICT', 409],
            CalendarNotFoundException::class => ['CALENDAR_NOT_FOUND', 404],
            DuplicateBookingException::class => ['DUPLICATE_BOOKING', 409],
            ScheduleConflictException::class => ['SCHEDULE_CONFLICT', 409],
            ScheduleNotConfiguredException::class => ['SCHEDULE_NOT_CONFIGURED', 409],
            SlotFullException::class => ['SLOT_FULL', 409],
            SlotUnavailableException::class => ['SLOT_UNAVAILABLE', 409],
        ];
        $exceptions->dontReport([AuthenticationRejectedException::class, ...array_keys($bookingErrors)]);

        $exceptions->render(function (ValidationException $exception, Request $request) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json(['error' => [
                    'code' => 'VALIDATION_FAILED',
                    'message' => 'Проверьте введённые данные.',
                    'fields' => (object) $exception->errors(),
                ]], 422);
            }
        });

        $exceptions->render(function (AuthenticationException $exception, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['error' => [
                    'code' => 'UNAUTHENTICATED',
                    'message' => 'Войдите в аккаунт, чтобы продолжить.',
                ]], 401);
            }
        });

        $exceptions->render(function (AuthenticationRejectedException $exception, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            $code = $exception->reason;
            if ($request->is('api/auth/admin/login', 'api/auth/client/login')) {
                logger()->notice('auth.'.$request->segment(3).'.login.rejected', ['reason' => $code]);
            }

            [$message, $status] = match ($code) {
                AuthenticationRejectedException::INVALID_OTP => ['Неверный код подтверждения.', 422],
                AuthenticationRejectedException::ADMIN_NOT_FOUND => ['Администратор с таким номером не найден. Сначала зарегистрируйтесь.', 404],
                AuthenticationRejectedException::ADMIN_ALREADY_EXISTS => ['Этот номер уже зарегистрирован. Войдите в аккаунт.', 409],
                AuthenticationRejectedException::CLIENT_NAME_REQUIRED => ['При первом входе укажите имя и фамилию.', 422],
            };

            return response()->json(['error' => ['code' => $code, 'message' => $message]], $status);
        });

        $exceptions->render(function (RuntimeException|DomainException $exception, Request $request) use ($bookingErrors) {
            if (! $request->is('api/*') || ! isset($bookingErrors[$exception::class])) {
                return null;
            }

            [$code, $status] = $bookingErrors[$exception::class];

            return response()->json(['error' => ['code' => $code, 'message' => $exception->getMessage()]], $status);
        });
    })
    ->create();
