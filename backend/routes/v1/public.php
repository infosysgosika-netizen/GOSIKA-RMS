<?php

use App\Http\Controllers\Api\V1\Restaurant\PaymentController;
use Illuminate\Support\Facades\Route;

Route::prefix('public')->group(function () {
    require __DIR__.'/public/menu.php';
});

Route::post('/payments/webhooks/{provider}', [PaymentController::class, 'webhook']);
