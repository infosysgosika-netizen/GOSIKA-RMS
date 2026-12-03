<?php

use App\Http\Controllers\Api\V1\Restaurant\PaymentController;
use App\Http\Controllers\Api\V1\Restaurant\ReportController;
use App\Http\Controllers\Api\V1\Restaurant\ShiftController;
use Illuminate\Support\Facades\Route;

Route::get('/payments', [PaymentController::class, 'index'])->middleware('permission:payments.view');
Route::get('/payments/{id}', [PaymentController::class, 'show'])->middleware('permission:payments.view');
Route::post('/payments', [PaymentController::class, 'store'])->middleware('permission:payments.process');
Route::post('/payments/{id}/refund', [PaymentController::class, 'refund'])->middleware('permission:payments.refund');

Route::get('/shifts', [ShiftController::class, 'index'])->middleware('permission:shifts.view');
Route::post('/shifts', [ShiftController::class, 'store'])->middleware('permission:shifts.manage');
Route::post('/shifts/{id}/close', [ShiftController::class, 'close'])->middleware('permission:shifts.manage');

Route::get('/reports/{report}', [ReportController::class, 'show'])->middleware('permission:reports.view');
Route::get('/reports/{report}/export', [ReportController::class, 'export'])->middleware('permission:reports.export');
