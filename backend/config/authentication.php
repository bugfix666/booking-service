<?php

declare(strict_types=1);

return [
    // Must be configured explicitly; an empty value disables OTP authentication.
    'otp_code' => (string) env('AUTH_OTP_CODE', ''),
];
