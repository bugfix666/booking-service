<?php

declare(strict_types=1);

use App\Modules\Booking\Domain\Enums\BookingStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admins', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('first_name', 100);
            $table->string('last_name', 100);
            $table->string('phone', 16)->unique('admins_phone_unique');
            $table->string('business_name', 200)->nullable();
            $table->string('calendar_slug', 20)->unique();
            $table->timestampsTz();
        });

        Schema::create('clients', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('first_name', 100);
            $table->string('last_name', 100);
            $table->string('phone', 16)->unique();
            $table->timestampsTz();
        });

        Schema::create('schedules', function (Blueprint $table): void {
            $table->uuid('admin_id')->primary();
            $table->json('working_days');
            $table->string('start_time', 5);
            $table->string('end_time', 5);
            $table->unsignedSmallInteger('format');
            $table->unsignedInteger('max_participants')->default(1);
            $table->timestampsTz();
            $table->foreign('admin_id')->references('id')->on('admins')->cascadeOnDelete();
        });

        Schema::create('bookings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('admin_id');
            $table->uuid('client_id');
            $table->date('date');
            $table->string('start_time', 5);
            $table->unsignedSmallInteger('status')->default(BookingStatus::Confirmed->value);
            $table->timestampTz('cancelled_at')->nullable();
            $table->timestampsTz();
            $table->foreign('admin_id')->references('id')->on('admins')->cascadeOnDelete();
            $table->foreign('client_id')->references('id')->on('clients')->cascadeOnDelete();
            $table->index(['admin_id', 'date', 'start_time', 'status'], 'bookings_slot_capacity_idx');
            $table->index(['client_id', 'date', 'start_time'], 'bookings_client_schedule_idx');
        });

        // Defence in depth: one active booking per client/calendar/slot.
        DB::statement('CREATE UNIQUE INDEX bookings_one_confirmed_per_client_slot ON bookings (admin_id, client_id, date, start_time) WHERE status = '.BookingStatus::Confirmed->value);
    }

    public function down(): void
    {
        Schema::dropIfExists('bookings');
        Schema::dropIfExists('schedules');
        Schema::dropIfExists('clients');
        Schema::dropIfExists('admins');
    }
};
