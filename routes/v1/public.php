<?php

use App\Http\Controllers\Api\V1\Restaurant\PaymentController;
use App\Http\Controllers\Api\V1\Public\BrandingController;
use Illuminate\Support\Facades\Route;

Route::prefix('public')->group(function () {
    Route::get('/branding', [BrandingController::class, 'show']);
    require __DIR__.'/public/menu.php';
});

Route::post('/payments/webhooks/{provider}', [PaymentController::class, 'webhook']);
