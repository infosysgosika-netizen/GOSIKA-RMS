<?php

use App\Http\Controllers\Api\V1\Fiscal\FiscalController;
use Illuminate\Support\Facades\Route;

Route::prefix('fiscal')->group(function () {
    Route::get('/taxpayer-profile', [FiscalController::class, 'taxpayerProfile'])->middleware('permission:settings.view');
    Route::put('/taxpayer-profile', [FiscalController::class, 'saveTaxpayerProfile'])->middleware('permission:settings.manage');
    Route::get('/invoices', [FiscalController::class, 'invoices'])->middleware('permission:reports.financial');
    Route::post('/invoices/finalize', [FiscalController::class, 'finalize'])->middleware('permission:payments.process');
    Route::post('/invoices/{invoiceId}/reprint', [FiscalController::class, 'reprint'])->middleware('permission:orders.view');
    Route::get('/invoices/{invoiceId}/audit', [FiscalController::class, 'auditEvents'])->middleware('permission:audit.view');
});
