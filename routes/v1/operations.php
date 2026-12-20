<?php

use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'tenant.context'])->group(function () {
    require __DIR__.'/operations/pos.php';
    require __DIR__.'/operations/kitchen.php';
    require __DIR__.'/operations/mobile_scanner.php';
});
