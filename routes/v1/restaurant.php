<?php

use App\Http\Controllers\Api\V1\Restaurant\MediaUploadController;
use App\Http\Controllers\Api\V1\Restaurant\NotificationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'tenant.context'])->group(function () {
    require __DIR__.'/restaurant/workspace.php';
    require __DIR__.'/restaurant/catalog.php';
    require __DIR__.'/restaurant/orders.php';
    require __DIR__.'/restaurant/inventory.php';
    require __DIR__.'/restaurant/finance.php';

    Route::post('/uploads', [MediaUploadController::class, 'store']);

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::match(['get', 'post'], '/notifications/unread-count', [NotificationController::class, 'unreadCount']);
});
