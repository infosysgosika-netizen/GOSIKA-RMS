<?php

use App\Http\Controllers\Api\V1\Restaurant\InventoryController;
use Illuminate\Support\Facades\Route;

Route::prefix('inventory')->group(function () {
    Route::get('/ingredients', [InventoryController::class, 'ingredients'])->middleware('permission:inventory.view');
    Route::post('/ingredients', [InventoryController::class, 'storeIngredient'])->middleware('permission:inventory.manage');
    Route::patch('/ingredients/{id}', [InventoryController::class, 'updateIngredient'])->middleware('permission:inventory.manage');
    Route::get('/units', [InventoryController::class, 'units'])->middleware('permission:inventory.view');
    Route::get('/stock', [InventoryController::class, 'stock'])->middleware('permission:inventory.view');
    Route::post('/adjustments', [InventoryController::class, 'adjust'])->middleware('permission:inventory.manage');
    Route::post('/transfers', [InventoryController::class, 'transfer'])->middleware('permission:inventory.manage');

    Route::get('/recipes', [InventoryController::class, 'recipes'])->middleware('permission:inventory.view');
    Route::post('/recipes', [InventoryController::class, 'storeRecipe'])->middleware('permission:inventory.manage');
    Route::patch('/recipes/{id}', [InventoryController::class, 'updateRecipe'])->middleware('permission:inventory.manage');

    Route::get('/suppliers', [InventoryController::class, 'suppliers'])->middleware('permission:suppliers.view');
    Route::post('/suppliers', [InventoryController::class, 'storeSupplier'])->middleware('permission:suppliers.manage');
    Route::patch('/suppliers/{id}', [InventoryController::class, 'updateSupplier'])->middleware('permission:suppliers.manage');

    Route::get('/purchase-orders', [InventoryController::class, 'purchaseOrders'])->middleware('permission:purchase-orders.view');
    Route::post('/purchase-orders', [InventoryController::class, 'storePurchaseOrder'])->middleware('permission:purchase-orders.manage');
    Route::post('/purchase-orders/{id}/receive', [InventoryController::class, 'receivePurchaseOrder'])->middleware('permission:purchase-orders.manage');

    Route::get('/movements', [InventoryController::class, 'movements'])->middleware('permission:inventory.view');
    Route::get('/wastage', [InventoryController::class, 'wastage'])->middleware('permission:inventory.view');
    Route::post('/wastage', [InventoryController::class, 'recordWastage'])->middleware('permission:inventory.manage');
});
