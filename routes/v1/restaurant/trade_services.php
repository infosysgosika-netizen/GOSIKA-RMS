<?php

use App\Http\Controllers\Api\V1\Trade\TradeAndServicesController;
use Illuminate\Support\Facades\Route;

Route::prefix('trade')->group(function () {
    Route::get('/serials', [TradeAndServicesController::class, 'serials'])->middleware('permission:inventory.view');
    Route::post('/serials', [TradeAndServicesController::class, 'storeSerial'])->middleware('permission:inventory.manage');
    Route::post('/serials/{id}/sell', [TradeAndServicesController::class, 'sellSerial'])->middleware('permission:orders.create');

    Route::get('/repair-jobs', [TradeAndServicesController::class, 'repairJobs'])->middleware('permission:orders.view');
    Route::post('/repair-jobs', [TradeAndServicesController::class, 'storeRepairJob'])->middleware('permission:orders.create');
    Route::patch('/repair-jobs/{id}/status', [TradeAndServicesController::class, 'updateRepairJobStatus'])->middleware('permission:orders.create');

    Route::get('/orders', [TradeAndServicesController::class, 'tradeOrders'])->middleware('permission:orders.view');
    Route::post('/orders', [TradeAndServicesController::class, 'storeTradeOrder'])->middleware('permission:orders.create');
    Route::post('/orders/{id}/convert', [TradeAndServicesController::class, 'convertQuotation'])->middleware('permission:orders.create');
    Route::patch('/orders/{id}/stage', [TradeAndServicesController::class, 'updateTradeOrderStage'])->middleware('permission:orders.create');

    Route::get('/deliveries', [TradeAndServicesController::class, 'deliveries'])->middleware('permission:orders.view');
    Route::post('/deliveries', [TradeAndServicesController::class, 'storeDelivery'])->middleware('permission:orders.create');

    Route::get('/bookings', [TradeAndServicesController::class, 'bookings'])->middleware('permission:orders.view');
    Route::post('/bookings', [TradeAndServicesController::class, 'storeBooking'])->middleware('permission:orders.create');
    Route::patch('/bookings/{id}/status', [TradeAndServicesController::class, 'updateBookingStatus'])->middleware('permission:orders.create');
});
