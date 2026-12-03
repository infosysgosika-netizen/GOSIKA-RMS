<?php

use App\Http\Controllers\Api\V1\Restaurant\CategoryController;
use App\Http\Controllers\Api\V1\Restaurant\DiningAreaController;
use App\Http\Controllers\Api\V1\Restaurant\ProductController;
use App\Http\Controllers\Api\V1\Restaurant\TableController;
use Illuminate\Support\Facades\Route;

Route::get('/categories', [CategoryController::class, 'index'])->middleware('permission:categories.view');
Route::post('/categories', [CategoryController::class, 'store'])->middleware('permission:categories.manage');
Route::patch('/categories/{id}', [CategoryController::class, 'update'])->middleware('permission:categories.manage');
Route::delete('/categories/{id}', [CategoryController::class, 'destroy'])->middleware('permission:categories.manage');

Route::get('/products', [ProductController::class, 'index'])->middleware('permission:products.view');
Route::get('/products/{id}', [ProductController::class, 'show'])->middleware('permission:products.view');
Route::post('/products', [ProductController::class, 'store'])->middleware('permission:products.manage');
Route::patch('/products/{id}', [ProductController::class, 'update'])->middleware('permission:products.manage');
Route::delete('/products/{id}', [ProductController::class, 'destroy'])->middleware('permission:products.manage');

Route::get('/dining-areas', [DiningAreaController::class, 'index'])->middleware('permission:tables.view');
Route::post('/dining-areas', [DiningAreaController::class, 'store'])->middleware('permission:tables.manage');
Route::patch('/dining-areas/{id}', [DiningAreaController::class, 'update'])->middleware('permission:tables.manage');
Route::delete('/dining-areas/{id}', [DiningAreaController::class, 'destroy'])->middleware('permission:tables.manage');

Route::get('/tables', [TableController::class, 'index'])->middleware('permission:tables.view');
Route::post('/tables', [TableController::class, 'store'])->middleware('permission:tables.manage');
Route::patch('/tables/{id}', [TableController::class, 'update'])->middleware('permission:tables.manage');
Route::delete('/tables/{id}', [TableController::class, 'destroy'])->middleware('permission:tables.manage');
Route::post('/tables/{id}/status', [TableController::class, 'setStatus'])->middleware('permission:tables.manage');
