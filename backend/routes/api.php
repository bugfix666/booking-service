<?php

declare(strict_types=1);

use App\Modules\Auth\Domain\Enums\PrincipalType;
use App\Modules\Auth\Presentation\Http\Controllers\AuthController;
use App\Modules\Booking\Presentation\Http\Controllers\AdminController;
use App\Modules\Booking\Presentation\Http\Controllers\ClientController;
use App\Modules\Booking\Presentation\Http\Controllers\PublicController;
use Illuminate\Support\Facades\Route;

Route::middleware(['web', 'throttle:10,1'])->prefix('auth')->group(function (): void {
    Route::post('admin/register', [AuthController::class, 'adminRegister']);
    Route::post('admin/login', [AuthController::class, 'adminLogin']);
    Route::post('client/login', [AuthController::class, 'clientLogin']);
});

Route::middleware(['web', 'auth:'.PrincipalType::Admin->name])->prefix('admin')->group(function (): void {
    Route::get('me', [AdminController::class, 'me']);
    Route::put('schedule', [AdminController::class, 'updateSchedule']);
    Route::post('logout', [AuthController::class, 'logout']);
});

Route::middleware(['web', 'auth:'.PrincipalType::Client->name])->prefix('client')->group(function (): void {
    Route::get('me', [ClientController::class, 'me']);
    Route::get('bookings', [ClientController::class, 'bookings']);
    Route::post('bookings/{id}/cancel', [ClientController::class, 'cancel'])->whereUuid('id');
    Route::post('logout', [AuthController::class, 'logout']);
});

Route::get('calendar/{slug}', [PublicController::class, 'calendar'])->where('slug', '[A-Za-z0-9]+');
Route::post('calendar/{slug}/book', [PublicController::class, 'book'])
    ->middleware(['web', 'throttle:10,1', 'auth:'.PrincipalType::Client->name])
    ->where('slug', '[A-Za-z0-9]+');
