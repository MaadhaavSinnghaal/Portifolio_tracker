<?php
/**
 * Shared helper: forwards a GET request to Twelve Data with the server-side
 * API key attached, and relays the JSON response back to the frontend.
 * The API key never appears in any response sent to the browser.
 */
function proxy_to_twelvedata(string $path, array $params): void
{
    // Never let a PHP notice/warning print HTML into the response — buffer
    // everything and discard any stray output before we send JSON.
    ini_set('display_errors', '0');
    ob_start();

    header('Content-Type: application/json');
    // Tighten this to your actual frontend origin before deploying publicly.
    header('Access-Control-Allow-Origin: *');

    if (!function_exists('curl_init')) {
        ob_end_clean();
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'PHP curl extension is not enabled on this server.']);
        return;
    }

    $config = require __DIR__ . '/config.php';
    $params['apikey'] = $config['api_key'];
    $url = $config['base_url'] . $path . '?' . http_build_query($params);

    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    ob_end_clean();

    if ($response === false) {
        http_response_code(502);
        echo json_encode(['status' => 'error', 'message' => 'Upstream request failed: ' . $curlError]);
        return;
    }

    http_response_code($httpCode ?: 200);
    echo $response;
}
