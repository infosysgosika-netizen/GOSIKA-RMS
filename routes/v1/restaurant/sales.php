<?php

use App\Http\Controllers\Api\V1\Sales\SalesController;
use Illuminate\Support\Facades\Route;

Route::prefix('sales')->group(function () {
    Route::get('/', [SalesController::class, 'index'])->middleware('permission:orders.view');
    Route::get('/{id}', [SalesController::class, 'show'])->middleware('permission:orders.view');
    Route::post('/checkout', [SalesController::class, 'store'])->middleware('permission:orders.create');
    Route::post('/{id}/payments', [SalesController::class, 'recordPayment'])->middleware('permission:payments.process');
});
