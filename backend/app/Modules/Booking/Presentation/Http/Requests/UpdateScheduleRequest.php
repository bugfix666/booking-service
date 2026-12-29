<?php

declare(strict_types=1);

namespace App\Modules\Booking\Presentation\Http\Requests;

use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

final class UpdateScheduleRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'workingDays' => ['required', 'array', 'min:1', 'max:7'],
            'workingDays.*' => ['required', 'integer', 'between:0,6', 'distinct'],
            'startTime' => ['required', 'date_format:H:i'],
            'endTime' => ['required', 'date_format:H:i'],
            'format' => ['required', 'string', Rule::in(array_column(BookingFormat::cases(), 'name'))],
            'maxParticipants' => ['exclude_unless:format,'.BookingFormat::Group->name, 'required', 'integer', 'between:2,'.Schedule::MAX_PARTICIPANTS],
        ];
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->hasAny(['startTime', 'endTime'])) {
                return;
            }

            $error = Schedule::timeRangeError($this->input('startTime'), $this->input('endTime'));
            if ($error !== null) {
                $validator->errors()->add('endTime', $error->getMessage());
            }
        }];
    }
}
