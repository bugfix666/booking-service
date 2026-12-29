<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use InvalidArgumentException;

abstract class InvalidScheduleException extends InvalidArgumentException {}
