<?php

use App\Http\Controllers\Api\V1\Inventory\GeneralInventoryController;
use Illuminate\Support\Facades\Route;

Route::prefix('general-inventory')->group(function () {
    Route::get('/warehouses', [GeneralInventoryController::class, 'warehouses'])->middleware('permission:inventory.view');
    Route::get('/stock', [GeneralInventoryController::class, 'stockOverview'])->middleware('permission:inventory.view');
    Route::post('/adjustments', [GeneralInventoryController::class, 'adjustStock'])->middleware('permission:inventory.manage');
    Route::post('/purchases/receive', [GeneralInventoryController::class, 'receivePurchase'])->middleware('permission:purchase-orders.manage');
    Route::get('/suppliers/{supplierId}/ledger', [GeneralInventoryController::class, 'supplierLedger'])->middleware('permission:suppliers.view');
});
