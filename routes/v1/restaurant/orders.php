<?php

use App\Http\Controllers\Api\V1\Restaurant\CustomerController;
use App\Http\Controllers\Api\V1\Restaurant\OrderController;
use Illuminate\Support\Facades\Route;

Route::get('/orders', [OrderController::class, 'index'])->middleware('permission:orders.view');
Route::post('/orders', [OrderController::class, 'store'])->middleware('permission:orders.create');
Route::get('/orders/{id}', [OrderController::class, 'show'])->middleware('permission:orders.view');
Route::post('/orders/{id}/status', [OrderController::class, 'changeStatus'])->middleware('permission:orders.update');
Route::post('/orders/{id}/cancel', [OrderController::class, 'cancel'])->middleware('permission:orders.cancel');
Route::post('/orders/{id}/transfer', [OrderController::class, 'transfer'])->middleware('permission:orders.update');
Route::post('/orders/{id}/split', [OrderController::class, 'split'])->middleware('permission:orders.update');

Route::get('/customers', [CustomerController::class, 'index'])->middleware('permission:customers.view');
Route::post('/customers', [CustomerController::class, 'store'])->middleware('permission:customers.manage');
Route::get('/customers/{id}', [CustomerController::class, 'show'])->middleware('permission:customers.view');
Route::patch('/customers/{id}', [CustomerController::class, 'update'])->middleware('permission:customers.manage');
