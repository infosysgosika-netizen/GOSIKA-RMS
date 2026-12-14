<?php

use App\Http\Controllers\Api\V1\Restaurant\BillingController;
use App\Http\Controllers\Api\V1\Restaurant\BranchController;
use App\Http\Controllers\Api\V1\Restaurant\DashboardController;
use App\Http\Controllers\Api\V1\EsewaGatewayConfigurationController;
use App\Http\Controllers\Api\V1\Restaurant\RoleController;
use App\Http\Controllers\Api\V1\Restaurant\SettingsController;
use App\Http\Controllers\Api\V1\Restaurant\StaffController;
use Illuminate\Support\Facades\Route;

Route::get('/dashboard', [DashboardController::class, 'index'])->middleware('permission:dashboard.view');

Route::get('/branches', [BranchController::class, 'index'])->middleware('permission:branches.view');
Route::post('/branches', [BranchController::class, 'store'])->middleware('permission:branches.manage');
Route::patch('/branches/{id}', [BranchController::class, 'update'])->middleware('permission:branches.manage');
Route::delete('/branches/{id}', [BranchController::class, 'destroy'])->middleware('permission:branches.manage');

Route::get('/staff', [StaffController::class, 'index'])->middleware('permission:staff.view');
Route::post('/staff', [StaffController::class, 'store'])->middleware('permission:staff.manage');
Route::patch('/staff/{id}', [StaffController::class, 'update'])->middleware('permission:staff.manage');
Route::post('/staff/{id}/password-reset', [StaffController::class, 'sendPasswordResetLink'])
    ->middleware(['permission:staff.manage', 'throttle:5,1']);
Route::delete('/staff/{id}', [StaffController::class, 'destroy'])->middleware('permission:staff.manage');

Route::get('/roles', [RoleController::class, 'index'])->middleware('permission:roles.view');
Route::get('/permissions', [RoleController::class, 'permissions'])->middleware('permission:roles.view');
Route::post('/roles', [RoleController::class, 'store'])->middleware('permission:roles.manage');
Route::patch('/roles/{id}', [RoleController::class, 'update'])->middleware('permission:roles.manage');
Route::delete('/roles/{id}', [RoleController::class, 'destroy'])->middleware('permission:roles.manage');

Route::get('/settings', [SettingsController::class, 'show'])->middleware('permission:settings.view');
Route::put('/settings', [SettingsController::class, 'update'])->middleware('permission:settings.manage');
Route::get('/settings/payment-gateways/esewa', [EsewaGatewayConfigurationController::class, 'showRestaurant'])->middleware('permission:settings.view');
Route::put('/settings/payment-gateways/esewa', [EsewaGatewayConfigurationController::class, 'updateRestaurant'])->middleware('permission:settings.manage');
Route::post('/settings/payment-gateways/esewa/reveal', [EsewaGatewayConfigurationController::class, 'revealRestaurant'])->middleware('permission:settings.manage');
Route::post('/settings/payment-gateways/esewa/test', [EsewaGatewayConfigurationController::class, 'testRestaurant'])->middleware('permission:settings.manage');

Route::get('/billing', [BillingController::class, 'show'])->middleware('permission:subscription.view');
Route::post('/billing/preview-plan-change', [BillingController::class, 'previewPlanChange'])->middleware('permission:subscription.manage');
Route::post('/billing/change-plan', [BillingController::class, 'changePlan'])->middleware('permission:subscription.manage');
Route::get('/billing/invoices', [BillingController::class, 'invoices'])->middleware('permission:subscription.view');
Route::get('/billing/invoices/{id}', [BillingController::class, 'showInvoice'])->middleware('permission:subscription.view');
Route::get('/billing/invoices/{id}/print', [BillingController::class, 'printInvoice'])->middleware('permission:subscription.view');
Route::get('/billing/invoices/{id}/pdf', [BillingController::class, 'downloadPdf'])->middleware('permission:subscription.view');
Route::post('/billing/invoices/{id}/pay', [BillingController::class, 'payInvoice'])->middleware('permission:subscription.manage');
Route::get('/billing/payments', [BillingController::class, 'payments'])->middleware('permission:subscription.view');
Route::get('/billing/history', [BillingController::class, 'history'])->middleware('permission:subscription.view');
Route::get('/billing/profile', [BillingController::class, 'billingProfile'])->middleware('permission:subscription.view');
Route::put('/billing/profile', [BillingController::class, 'updateBillingProfile'])->middleware('permission:subscription.manage');
