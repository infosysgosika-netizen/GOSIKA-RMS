<?php

use App\Http\Controllers\Api\V1\Restaurant\PaymentController;
use App\Http\Controllers\Api\V1\Public\EsewaPaymentController;
use App\Http\Controllers\Api\V1\Public\BrandingController;
use Illuminate\Support\Facades\Route;

Route::prefix('public')->group(function () {
    Route::get('/branding', [BrandingController::class, 'show']);
    require __DIR__.'/public/menu.php';
});

Route::post('/payments/webhooks/{provider}', [PaymentController::class, 'webhook']);
Route::get('/payments/esewa/epay/success', [EsewaPaymentController::class, 'epaySuccess'])->name('esewa.epay.success');
Route::get('/payments/esewa/epay/failure', [EsewaPaymentController::class, 'epayFailure'])->name('esewa.epay.failure');
Route::post('/payments/esewa/intent/callback', [EsewaPaymentController::class, 'intentCallback'])->name('esewa.intent.callback');
Route::get('/payments/esewa/{transactionUuid}/status', [EsewaPaymentController::class, 'status'])->middleware('throttle:10,1');
Route::post('/payments/esewa/{transactionUuid}/retry', [EsewaPaymentController::class, 'retry'])->middleware('throttle:5,1');
Route::post('/payments/esewa/{transactionUuid}/cancel', [EsewaPaymentController::class, 'cancelIntent'])->middleware('throttle:5,1');
