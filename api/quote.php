<?php
require __DIR__ . '/_proxy.php';

$symbol = $_GET['symbol'] ?? '';
if ($symbol === '') {
    header('Content-Type: application/json');
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'symbol is required']);
    exit;
}

proxy_to_twelvedata('/quote', ['symbol' => $symbol]);
