<?php

use App\Http\Controllers\Api\V1\Operations\PosController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos')->group(function () {
    Route::get('/menu', [PosController::class, 'menu'])->middleware('permission:products.view');
    Route::get('/tables', [PosController::class, 'tables'])->middleware('permission:tables.view');
    Route::get('/held-orders', [PosController::class, 'heldOrders'])->middleware('permission:orders.view');
    Route::post('/orders', [PosController::class, 'storeOrder'])->middleware('permission:orders.create');
    Route::post('/orders/{id}/hold', [PosController::class, 'hold'])->middleware('permission:orders.update');
    Route::post('/orders/{id}/resume', [PosController::class, 'resume'])->middleware('permission:orders.update');
    Route::post('/orders/{id}/checkout', [PosController::class, 'checkout'])->middleware('permission:payments.process');
    Route::post('/orders/{id}/split', [PosController::class, 'split'])->middleware('permission:orders.update');
});
