<?php
/**
 * ERP bridge entry point (placeholder until M3). Never serves anything yet.
 */
declare(strict_types=1);

http_response_code(404);
header('Content-Type: application/json');
echo json_encode(['success' => false, 'code' => 'not_ready']);
