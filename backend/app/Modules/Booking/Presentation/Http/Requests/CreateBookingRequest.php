<?php

declare(strict_types=1);

namespace App\Modules\Booking\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class CreateBookingRequest extends FormRequest
{
    public function validationData(): array
    {
        return ['requestId' => $this->header('Idempotency-Key')] + parent::validationData();
    }

    public function rules(): array
    {
        return [
            'requestId' => ['nullable', 'uuid:4'],
            'date' => ['required', 'date_format:Y-m-d'],
            'startTime' => ['required', 'date_format:H:i'],
        ];
    }
}
