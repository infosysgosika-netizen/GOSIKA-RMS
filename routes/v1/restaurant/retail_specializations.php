<?php

use App\Http\Controllers\Api\V1\Retail\RetailSpecializationsController;
use Illuminate\Support\Facades\Route;

Route::prefix('retail')->group(function () {
    Route::get('/batches', [RetailSpecializationsController::class, 'batches'])->middleware('permission:inventory.view');
    Route::post('/batches', [RetailSpecializationsController::class, 'storeBatch'])->middleware('permission:inventory.manage');
    Route::patch('/batches/{id}/status', [RetailSpecializationsController::class, 'updateBatchStatus'])->middleware('permission:inventory.manage');

    Route::get('/loyalty/{customerId}', [RetailSpecializationsController::class, 'loyalty'])->middleware('permission:customers.view');
    Route::post('/loyalty/{customerId}', [RetailSpecializationsController::class, 'postLoyalty'])->middleware('permission:customers.view');

    Route::get('/exchanges', [RetailSpecializationsController::class, 'exchanges'])->middleware('permission:orders.view');
    Route::post('/exchanges', [RetailSpecializationsController::class, 'storeExchange'])->middleware('permission:orders.create');

    Route::get('/purchase-price-history', [RetailSpecializationsController::class, 'purchasePriceHistory'])->middleware('permission:inventory.view');
    Route::get('/reorder-suggestions', [RetailSpecializationsController::class, 'reorderSuggestions'])->middleware('permission:inventory.view');
});
