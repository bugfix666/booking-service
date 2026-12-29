<?php

declare(strict_types=1);

namespace App\Shared\Domain\Entities;

final readonly class Admin
{
    public function __construct(
        public string $id,
        public string $firstName,
        public string $lastName,
        public string $phone,
        public ?string $businessName,
        public string $calendarSlug,
    ) {}

    public function fullName(): string
    {
        return trim($this->firstName.' '.$this->lastName);
    }
}
