<?php

use App\Http\Controllers\Api\V1\Public\PublicMenuController;
use Illuminate\Support\Facades\Route;

Route::get('/menu/{restaurantSlug}/{branchSlug}', [PublicMenuController::class, 'menu']);
Route::post('/orders', [PublicMenuController::class, 'placeOrder'])->middleware('throttle:30,1');
Route::get('/orders/{trackingToken}/status', [PublicMenuController::class, 'trackOrder']);
