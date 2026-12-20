<?php

use App\Http\Controllers\Api\V1\Catalog\CatalogExtensionsController;
use Illuminate\Support\Facades\Route;

Route::prefix('catalog')->group(function () {
    Route::get('/brands', [CatalogExtensionsController::class, 'brands'])->middleware('permission:products.view');
    Route::post('/brands', [CatalogExtensionsController::class, 'storeBrand'])->middleware('permission:products.manage');

    Route::get('/attributes', [CatalogExtensionsController::class, 'attributes'])->middleware('permission:products.view');
    Route::post('/attributes', [CatalogExtensionsController::class, 'storeAttribute'])->middleware('permission:products.manage');

    Route::get('/unit-conversions', [CatalogExtensionsController::class, 'unitConversions'])->middleware('permission:products.view');
    Route::post('/unit-conversions', [CatalogExtensionsController::class, 'storeUnitConversion'])->middleware('permission:products.manage');

    Route::get('/barcode-lookup', [CatalogExtensionsController::class, 'lookupBarcode'])->middleware('permission:products.view');
    Route::post('/prices', [CatalogExtensionsController::class, 'storePrice'])->middleware('permission:products.manage');
});
