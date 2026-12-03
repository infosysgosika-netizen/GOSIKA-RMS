<?php

use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    require __DIR__.'/v1/auth.php';
    require __DIR__.'/v1/platform.php';
    require __DIR__.'/v1/restaurant.php';
    require __DIR__.'/v1/operations.php';
    require __DIR__.'/v1/public.php';
});
