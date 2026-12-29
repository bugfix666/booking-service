<?php

declare(strict_types=1);

namespace App\Shared\Domain\Exceptions;

use InvalidArgumentException;

abstract class InvalidPhoneNumberException extends InvalidArgumentException {}
