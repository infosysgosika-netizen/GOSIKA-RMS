<?php

use App\Http\Controllers\Api\V1\Operations\MobileScannerController;
use Illuminate\Support\Facades\Route;

Route::prefix('pos/mobile-scanner')->group(function () {
    Route::post('/sessions', [MobileScannerController::class, 'openSession'])->middleware('permission:orders.create');
    Route::post('/pairing', [MobileScannerController::class, 'createPairing'])->middleware('permission:orders.create');
    Route::post('/confirm', [MobileScannerController::class, 'confirmPairing'])->middleware('permission:orders.create');
    Route::get('/session', [MobileScannerController::class, 'sessionStatus'])->middleware('permission:orders.view');
    Route::delete('/disconnect', [MobileScannerController::class, 'disconnect'])->middleware('permission:orders.create');

    Route::post('/scan', [MobileScannerController::class, 'scan'])->middleware('permission:orders.create');
    Route::post('/manual-entry', [MobileScannerController::class, 'scan'])->middleware('permission:orders.create');

    Route::get('/cart', [MobileScannerController::class, 'getCart'])->middleware('permission:orders.view');
    Route::post('/cart/items', [MobileScannerController::class, 'addCartItem'])->middleware('permission:orders.create');
    Route::patch('/cart/items/{id}', [MobileScannerController::class, 'updateCartItem'])->middleware('permission:orders.create');
    Route::delete('/cart/items/{id}', [MobileScannerController::class, 'removeCartItem'])->middleware('permission:orders.create');
    Route::post('/cart/clear', [MobileScannerController::class, 'clearCart'])->middleware('permission:orders.create');

    Route::post('/checkout/complete', [MobileScannerController::class, 'completeCheckout'])->middleware('permission:orders.create');
    Route::post('/receipts/{salesDocumentId}/print', [MobileScannerController::class, 'requestPrint'])->middleware('permission:orders.view');
});
