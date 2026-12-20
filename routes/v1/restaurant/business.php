<?php

use App\Http\Controllers\Api\V1\Business\BusinessConfigurationController;
use Illuminate\Support\Facades\Route;

Route::prefix('business')->group(function () {
    Route::get('/categories', [BusinessConfigurationController::class, 'categories']);
    Route::get('/plans', [BusinessConfigurationController::class, 'plans']);
    Route::get('/profile', [BusinessConfigurationController::class, 'profile']);
    Route::post('/onboarding', [BusinessConfigurationController::class, 'completeOnboarding'])
        ->middleware('permission:settings.manage');

    Route::get('/modules', [BusinessConfigurationController::class, 'modules']);
    Route::put('/modules/{moduleKey}', [BusinessConfigurationController::class, 'toggleModule'])
        ->middleware('permission:settings.manage');

    Route::get('/branches/{branchId}/settings', [BusinessConfigurationController::class, 'branchSettings'])
        ->middleware('permission:branches.view');
    Route::put('/branches/{branchId}/pos-profile', [BusinessConfigurationController::class, 'updateBranchPosProfile'])
        ->middleware('permission:branches.manage');
});
