<?php

use App\Http\Controllers\Api\V1\Platform\PlatformAnalyticsController;
use App\Http\Controllers\Api\V1\Platform\PlatformAccessController;
use App\Http\Controllers\Api\V1\Platform\PlatformAuditLogController;
use App\Http\Controllers\Api\V1\Platform\PlatformBillingController;
use App\Http\Controllers\Api\V1\Platform\PlatformDashboardController;
use App\Http\Controllers\Api\V1\Platform\PlatformInvoiceController;
use App\Http\Controllers\Api\V1\Platform\PlatformModuleController;
use App\Http\Controllers\Api\V1\Platform\PlatformPaymentController;
use App\Http\Controllers\Api\V1\Platform\PlatformPlanController;
use App\Http\Controllers\Api\V1\Platform\PlatformRestaurantController;
use App\Http\Controllers\Api\V1\Platform\PlatformSettingsController;
use App\Http\Controllers\Api\V1\Platform\PlatformSubscriptionController;
use App\Http\Controllers\Api\V1\Platform\PlatformSupportController;
use App\Http\Controllers\Api\V1\EsewaGatewayConfigurationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'platform.admin'])->prefix('platform')->group(function () {
    Route::get('/dashboard', [PlatformDashboardController::class, 'index'])->middleware('platform.permission:platform.dashboard.view');

    Route::get('/billing/dashboard', [PlatformBillingController::class, 'dashboard'])->middleware('platform.permission:platform.billing.view');
    Route::get('/billing/reports', [PlatformBillingController::class, 'reports'])->middleware('platform.permission:platform.billing.view');
    Route::get('/billing/reports/export', [PlatformBillingController::class, 'exportReport'])->middleware('platform.permission:platform.billing.view');

    Route::get('/restaurants', [PlatformRestaurantController::class, 'index'])->middleware('platform.permission:platform.restaurants.view');
    Route::post('/restaurants', [PlatformRestaurantController::class, 'store'])->middleware('platform.permission:platform.restaurants.manage');
    Route::get('/restaurants/{id}', [PlatformRestaurantController::class, 'show'])->middleware('platform.permission:platform.restaurants.view');
    Route::patch('/restaurants/{id}/features', [PlatformRestaurantController::class, 'updateFeatureAccess'])->middleware('platform.permission:platform.restaurants.manage');
    Route::post('/restaurants/{id}/uploads', [PlatformRestaurantController::class, 'uploadLogo'])->middleware('platform.permission:platform.restaurants.manage');
    Route::patch('/restaurants/{id}', [PlatformRestaurantController::class, 'update'])->middleware('platform.permission:platform.restaurants.manage');
    Route::post('/restaurants/{id}/approve', [PlatformRestaurantController::class, 'approve'])->middleware('platform.permission:platform.restaurants.manage');
    Route::post('/restaurants/{id}/suspend', [PlatformRestaurantController::class, 'suspend'])->middleware('platform.permission:platform.restaurants.manage');
    Route::post('/restaurants/{id}/impersonate', [PlatformRestaurantController::class, 'impersonate'])->middleware('platform.permission:platform.restaurants.manage');

    Route::get('/subscriptions', [PlatformSubscriptionController::class, 'index'])->middleware('platform.permission:platform.subscriptions.view');
    Route::post('/subscriptions', [PlatformSubscriptionController::class, 'store'])->middleware('platform.permission:platform.subscriptions.manage');
    Route::get('/subscriptions/{id}', [PlatformSubscriptionController::class, 'show'])->middleware('platform.permission:platform.subscriptions.view');
    Route::post('/subscriptions/{id}/renew', [PlatformSubscriptionController::class, 'renew'])->middleware('platform.permission:platform.subscriptions.manage');
    Route::post('/subscriptions/{id}/extend', [PlatformSubscriptionController::class, 'extend'])->middleware('platform.permission:platform.subscriptions.manage');
    Route::post('/subscriptions/{id}/suspend', [PlatformSubscriptionController::class, 'suspend'])->middleware('platform.permission:platform.subscriptions.manage');
    Route::post('/subscriptions/{id}/reactivate', [PlatformSubscriptionController::class, 'reactivate'])->middleware('platform.permission:platform.subscriptions.manage');
    Route::post('/subscriptions/{id}/cancel', [PlatformSubscriptionController::class, 'cancel'])->middleware('platform.permission:platform.subscriptions.manage');
    Route::post('/subscriptions/{id}/change-plan', [PlatformSubscriptionController::class, 'changePlan'])->middleware('platform.permission:platform.subscriptions.manage');

    Route::get('/invoices', [PlatformInvoiceController::class, 'index'])->middleware('platform.permission:platform.billing.view');
    Route::post('/invoices', [PlatformInvoiceController::class, 'store'])->middleware('platform.permission:platform.billing.manage');
    Route::get('/invoices/{id}', [PlatformInvoiceController::class, 'show'])->middleware('platform.permission:platform.billing.view');
    Route::get('/invoices/{id}/print', [PlatformInvoiceController::class, 'printHtml'])->middleware('platform.permission:platform.billing.view');
    Route::get('/invoices/{id}/pdf', [PlatformInvoiceController::class, 'pdf'])->middleware('platform.permission:platform.billing.view');
    Route::post('/invoices/{id}/send', [PlatformInvoiceController::class, 'sendEmail'])->middleware('platform.permission:platform.billing.manage');
    Route::post('/invoices/{id}/cancel', [PlatformInvoiceController::class, 'cancel'])->middleware('platform.permission:platform.billing.manage');
    Route::post('/invoices/{id}/credit-notes', [PlatformInvoiceController::class, 'issueCreditNote'])->middleware('platform.permission:platform.billing.manage');
    Route::post('/invoices/{id}/payments', [PlatformInvoiceController::class, 'recordOfflinePayment'])->middleware('platform.permission:platform.billing.manage');

    Route::get('/plans', [PlatformPlanController::class, 'index'])->middleware('platform.permission:platform.billing.view');
    Route::get('/plan-features', [PlatformPlanController::class, 'featureCatalog'])->middleware('platform.permission:platform.billing.view');
    Route::post('/plans', [PlatformPlanController::class, 'store'])->middleware('platform.permission:platform.billing.manage');
    Route::patch('/plans/{id}', [PlatformPlanController::class, 'update'])->middleware('platform.permission:platform.billing.manage');
    Route::post('/plans/{id}/duplicate', [PlatformPlanController::class, 'duplicate'])->middleware('platform.permission:platform.billing.manage');
    Route::post('/plans/{id}/archive', [PlatformPlanController::class, 'archive'])->middleware('platform.permission:platform.billing.manage');
    Route::delete('/plans/{id}', [PlatformPlanController::class, 'destroy'])->middleware('platform.permission:platform.billing.manage');

    Route::get('/payments', [PlatformPaymentController::class, 'index'])->middleware('platform.permission:platform.payments.view');
    Route::get('/payments/{id}', [PlatformPaymentController::class, 'show'])->middleware('platform.permission:platform.payments.view');
    Route::post('/payments/{id}/verify', [PlatformPaymentController::class, 'verify'])->middleware('platform.permission:platform.payments.manage');
    Route::post('/payments/{id}/verify-gateway', [PlatformPaymentController::class, 'verifyGateway'])->middleware('platform.permission:platform.payments.manage');
    Route::post('/payments/{id}/refund', [PlatformPaymentController::class, 'refund'])->middleware('platform.permission:platform.payments.manage');
    Route::get('/payment-gateways/esewa', [EsewaGatewayConfigurationController::class, 'showPlatform'])->middleware('platform.permission:platform.settings.view');
    Route::put('/payment-gateways/esewa', [EsewaGatewayConfigurationController::class, 'updatePlatform'])->middleware('platform.permission:platform.settings.manage');
    Route::post('/payment-gateways/esewa/test', [EsewaGatewayConfigurationController::class, 'testPlatform'])->middleware('platform.permission:platform.settings.manage');

    Route::get('/analytics', [PlatformAnalyticsController::class, 'index'])->middleware('platform.permission:platform.analytics.view');

    Route::get('/support-tickets', [PlatformSupportController::class, 'index'])->middleware('platform.permission:platform.support.view');
    Route::post('/support-tickets', [PlatformSupportController::class, 'store'])->middleware('platform.permission:platform.support.manage');
    Route::patch('/support-tickets/{id}', [PlatformSupportController::class, 'update'])->middleware('platform.permission:platform.support.manage');
    Route::post('/support-tickets/{id}/replies', [PlatformSupportController::class, 'reply'])->middleware('platform.permission:platform.support.manage');

    Route::get('/settings', [PlatformSettingsController::class, 'show'])->middleware('platform.permission:platform.settings.view');
    Route::put('/settings', [PlatformSettingsController::class, 'update'])->middleware('platform.permission:platform.settings.manage');
    Route::post('/settings/email/test', [PlatformSettingsController::class, 'sendTestEmail'])->middleware('platform.permission:platform.settings.manage');
    Route::post('/settings/logo', [PlatformSettingsController::class, 'uploadLogo'])->middleware('platform.permission:platform.settings.manage');
    Route::delete('/settings/logo', [PlatformSettingsController::class, 'deleteLogo'])->middleware('platform.permission:platform.settings.manage');

    Route::get('/audit-logs', [PlatformAuditLogController::class, 'index'])->middleware('platform.permission:platform.audit.view');

    Route::get('/business-categories', [PlatformModuleController::class, 'businessCategories'])->middleware('platform.permission:platform.dashboard.view');
    Route::post('/business-categories', [PlatformModuleController::class, 'storeBusinessCategory'])->middleware('platform.permission:platform.settings.manage');
    Route::patch('/business-categories/{id}', [PlatformModuleController::class, 'updateBusinessCategory'])->middleware('platform.permission:platform.settings.manage');
    Route::get('/modules', [PlatformModuleController::class, 'moduleRegistry'])->middleware('platform.permission:platform.dashboard.view');
    Route::patch('/modules/{moduleKey}', [PlatformModuleController::class, 'updateModule'])->middleware('platform.permission:platform.settings.manage');
    Route::get('/system-health', [PlatformModuleController::class, 'systemHealth'])->middleware('platform.permission:platform.dashboard.view');

    Route::get('/roles', [PlatformAccessController::class, 'roles'])->middleware('platform.permission:platform.roles.view');
    Route::get('/permissions', [PlatformAccessController::class, 'permissions'])->middleware('platform.permission:platform.roles.view');
    Route::post('/roles', [PlatformAccessController::class, 'storeRole'])->middleware('platform.permission:platform.roles.manage');
    Route::patch('/roles/{id}', [PlatformAccessController::class, 'updateRole'])->middleware('platform.permission:platform.roles.manage');
    Route::delete('/roles/{id}', [PlatformAccessController::class, 'destroyRole'])->middleware('platform.permission:platform.roles.manage');
    Route::get('/users', [PlatformAccessController::class, 'users'])->middleware('platform.permission:platform.users.view');
    Route::patch('/users/{id}/roles', [PlatformAccessController::class, 'updateUserRoles'])->middleware('platform.permission:platform.users.manage');
    Route::post('/users/{id}/password-reset', [PlatformAccessController::class, 'sendPasswordResetLink'])
        ->middleware(['platform.permission:platform.users.manage', 'throttle:5,1']);
});
