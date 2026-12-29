<?php

declare(strict_types=1);

// Test-only local receiver: reject the first delivery, accept the retry.
$capture = getenv('BOOKING_TEST_CAPTURE');
if (! is_string($capture) || $capture === '' || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(400);
    exit;
}

$requests = file($capture, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
if ($requests === false) {
    http_response_code(500);
    exit;
}
file_put_contents($capture, json_encode([
    'headers' => array_change_key_case(getallheaders(), CASE_LOWER),
    'body' => json_decode((string) file_get_contents('php://input'), true, flags: JSON_THROW_ON_ERROR),
], JSON_THROW_ON_ERROR)."\n", FILE_APPEND | LOCK_EX);
http_response_code(count($requests) === 0 ? 503 : 204);
