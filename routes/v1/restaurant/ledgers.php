<?php

use App\Http\Controllers\Api\V1\Sales\SalesReturnAndLedgerController;
use Illuminate\Support\Facades\Route;

Route::prefix('ledgers')->group(function () {
    Route::get('/customers/{customerId}', [SalesReturnAndLedgerController::class, 'customerLedger'])->middleware('permission:customers.view');
    Route::post('/customers/{customerId}/payments', [SalesReturnAndLedgerController::class, 'collectCustomerPayment'])->middleware('permission:payments.process');
});

Route::prefix('sales-returns')->group(function () {
    Route::post('/', [SalesReturnAndLedgerController::class, 'createReturn'])->middleware('permission:payments.refund');
});

Route::prefix('expenses')->group(function () {
    Route::get('/', [SalesReturnAndLedgerController::class, 'expenses'])->middleware('permission:payments.view');
    Route::post('/', [SalesReturnAndLedgerController::class, 'storeExpense'])->middleware('permission:payments.process');
});
