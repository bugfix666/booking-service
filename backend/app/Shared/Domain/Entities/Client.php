<?php

declare(strict_types=1);

namespace App\Shared\Domain\Entities;

final readonly class Client
{
    public function __construct(
        public string $id,
        public string $firstName,
        public string $lastName,
        public string $phone,
    ) {}

    public function fullName(): string
    {
        return trim($this->firstName.' '.$this->lastName);
    }
}
