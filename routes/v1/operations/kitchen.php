<?php

use App\Http\Controllers\Api\V1\Operations\KitchenController;
use Illuminate\Support\Facades\Route;

Route::prefix('kitchen')->group(function () {
    Route::get('/orders', [KitchenController::class, 'index'])->middleware('permission:kitchen.view');
    Route::post('/orders/{id}/accept', [KitchenController::class, 'accept'])->middleware('permission:kitchen.manage');
    Route::post('/orders/{id}/start', [KitchenController::class, 'start'])->middleware('permission:kitchen.manage');
    Route::post('/orders/{id}/ready', [KitchenController::class, 'ready'])->middleware('permission:kitchen.manage');
    Route::post('/orders/{id}/items/{itemId}/complete', [KitchenController::class, 'completeItem'])->middleware('permission:kitchen.manage');
});
