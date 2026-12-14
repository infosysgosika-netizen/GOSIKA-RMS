<?php

use App\Http\Controllers\Api\V1\Platform\PlatformAnalyticsController;
use App\Http\Controllers\Api\V1\Platform\PlatformAuditLogController;
use App\Http\Controllers\Api\V1\Platform\PlatformBillingController;
use App\Http\Controllers\Api\V1\Platform\PlatformDashboardController;
use App\Http\Controllers\Api\V1\Platform\PlatformInvoiceController;
use App\Http\Controllers\Api\V1\Platform\PlatformPaymentController;
use App\Http\Controllers\Api\V1\Platform\PlatformPlanController;
use App\Http\Controllers\Api\V1\Platform\PlatformRestaurantController;
use App\Http\Controllers\Api\V1\Platform\PlatformSettingsController;
use App\Http\Controllers\Api\V1\Platform\PlatformSubscriptionController;
use App\Http\Controllers\Api\V1\Platform\PlatformSupportController;
use App\Http\Controllers\Api\V1\EsewaGatewayConfigurationController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'platform.admin'])->prefix('platform')->group(function () {
    Route::get('/dashboard', [PlatformDashboardController::class, 'index']);

    Route::get('/billing/dashboard', [PlatformBillingController::class, 'dashboard']);
    Route::get('/billing/reports', [PlatformBillingController::class, 'reports']);
    Route::get('/billing/reports/export', [PlatformBillingController::class, 'exportReport']);

    Route::get('/restaurants', [PlatformRestaurantController::class, 'index']);
    Route::post('/restaurants', [PlatformRestaurantController::class, 'store']);
    Route::get('/restaurants/{id}', [PlatformRestaurantController::class, 'show']);
    Route::patch('/restaurants/{id}/features', [PlatformRestaurantController::class, 'updateFeatureAccess']);
    Route::post('/restaurants/{id}/uploads', [PlatformRestaurantController::class, 'uploadLogo']);
    Route::patch('/restaurants/{id}', [PlatformRestaurantController::class, 'update']);
    Route::post('/restaurants/{id}/approve', [PlatformRestaurantController::class, 'approve']);
    Route::post('/restaurants/{id}/suspend', [PlatformRestaurantController::class, 'suspend']);
    Route::post('/restaurants/{id}/impersonate', [PlatformRestaurantController::class, 'impersonate']);

    Route::get('/subscriptions', [PlatformSubscriptionController::class, 'index']);
    Route::post('/subscriptions', [PlatformSubscriptionController::class, 'store']);
    Route::get('/subscriptions/{id}', [PlatformSubscriptionController::class, 'show']);
    Route::post('/subscriptions/{id}/renew', [PlatformSubscriptionController::class, 'renew']);
    Route::post('/subscriptions/{id}/extend', [PlatformSubscriptionController::class, 'extend']);
    Route::post('/subscriptions/{id}/suspend', [PlatformSubscriptionController::class, 'suspend']);
    Route::post('/subscriptions/{id}/reactivate', [PlatformSubscriptionController::class, 'reactivate']);
    Route::post('/subscriptions/{id}/cancel', [PlatformSubscriptionController::class, 'cancel']);
    Route::post('/subscriptions/{id}/change-plan', [PlatformSubscriptionController::class, 'changePlan']);

    Route::get('/invoices', [PlatformInvoiceController::class, 'index']);
    Route::post('/invoices', [PlatformInvoiceController::class, 'store']);
    Route::get('/invoices/{id}', [PlatformInvoiceController::class, 'show']);
    Route::get('/invoices/{id}/print', [PlatformInvoiceController::class, 'printHtml']);
    Route::get('/invoices/{id}/pdf', [PlatformInvoiceController::class, 'pdf']);
    Route::post('/invoices/{id}/send', [PlatformInvoiceController::class, 'sendEmail']);
    Route::post('/invoices/{id}/cancel', [PlatformInvoiceController::class, 'cancel']);
    Route::post('/invoices/{id}/credit-notes', [PlatformInvoiceController::class, 'issueCreditNote']);
    Route::post('/invoices/{id}/payments', [PlatformInvoiceController::class, 'recordOfflinePayment']);

    Route::get('/plans', [PlatformPlanController::class, 'index']);
    Route::get('/plan-features', [PlatformPlanController::class, 'featureCatalog']);
    Route::post('/plans', [PlatformPlanController::class, 'store']);
    Route::patch('/plans/{id}', [PlatformPlanController::class, 'update']);
    Route::post('/plans/{id}/duplicate', [PlatformPlanController::class, 'duplicate']);
    Route::post('/plans/{id}/archive', [PlatformPlanController::class, 'archive']);
    Route::delete('/plans/{id}', [PlatformPlanController::class, 'destroy']);

    Route::get('/payments', [PlatformPaymentController::class, 'index']);
    Route::get('/payments/{id}', [PlatformPaymentController::class, 'show']);
    Route::post('/payments/{id}/verify', [PlatformPaymentController::class, 'verify']);
    Route::post('/payments/{id}/verify-gateway', [PlatformPaymentController::class, 'verifyGateway']);
    Route::post('/payments/{id}/refund', [PlatformPaymentController::class, 'refund']);
    Route::get('/payment-gateways/esewa', [EsewaGatewayConfigurationController::class, 'showPlatform']);
    Route::put('/payment-gateways/esewa', [EsewaGatewayConfigurationController::class, 'updatePlatform']);
    Route::post('/payment-gateways/esewa/reveal', [EsewaGatewayConfigurationController::class, 'revealPlatform']);
    Route::post('/payment-gateways/esewa/test', [EsewaGatewayConfigurationController::class, 'testPlatform']);

    Route::get('/analytics', [PlatformAnalyticsController::class, 'index']);

    Route::get('/support-tickets', [PlatformSupportController::class, 'index']);
    Route::post('/support-tickets', [PlatformSupportController::class, 'store']);
    Route::patch('/support-tickets/{id}', [PlatformSupportController::class, 'update']);
    Route::post('/support-tickets/{id}/replies', [PlatformSupportController::class, 'reply']);

    Route::get('/settings', [PlatformSettingsController::class, 'show']);
    Route::put('/settings', [PlatformSettingsController::class, 'update']);
    Route::post('/settings/email/test', [PlatformSettingsController::class, 'sendTestEmail']);
    Route::post('/settings/logo', [PlatformSettingsController::class, 'uploadLogo']);
    Route::delete('/settings/logo', [PlatformSettingsController::class, 'deleteLogo']);

    Route::get('/audit-logs', [PlatformAuditLogController::class, 'index']);
});
