<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\EsewaPaymentTransaction;
use App\Models\PlatformPayment;
use App\Models\SubscriptionInvoice;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\OfflinePaymentService;
use App\Services\Billing\SubscriptionLifecycleService;
use App\Services\Esewa\EsewaPaymentService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\TenantCategoryFilter;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class PlatformPaymentController extends Controller
{
    public function __construct(
        private readonly EsewaPaymentService $esewaPayments,
        private readonly OfflinePaymentService $offlinePayments,
        private readonly SubscriptionLifecycleService $lifecycle,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = PlatformPayment::query()->with(['tenant', 'invoice:id,number']);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($method = $request->string('method')->trim()->value()) {
            $query->where('method', $method);
        }

        if ($tenantId = $request->integer('tenant_id')) {
            $query->where('tenant_id', $tenantId);
        }

        if ($from = $request->string('from')->trim()->value()) {
            $query->whereDate('created_at', '>=', $from);
        }

        if ($to = $request->string('to')->trim()->value()) {
            $query->whereDate('created_at', '<=', $to);
        }

        TenantCategoryFilter::apply($query, $request->string('business_type')->trim()->value());

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $categoryMap = TenantCategoryFilter::mapForTenants($paginator->getCollection()->pluck('tenant_id')->all());
        $paginator->getCollection()->transform(function (PlatformPayment $p) use ($categoryMap) {
            $data = $this->present($p);
            $cat = $categoryMap[$p->tenant_id] ?? ['code' => 'restaurant', 'name' => 'Restaurant & Cafe'];
            $data['business_type_code'] = $cat['code'];
            $data['business_type_name'] = $cat['name'];

            return $data;
        });

        return ApiResponse::paginated($paginator);
    }

    public function show(int $id): JsonResponse
    {
        $payment = PlatformPayment::query()
            ->with(['tenant', 'invoice', 'subscription.plan', 'verifier:id,name,email', 'recorder:id,name,email'])
            ->findOrFail($id);

        $esewaTx = null;
        $txIdentifier = $payment->transaction_uuid ?: $payment->gateway_reference;
        if ($txIdentifier) {
            $esewaTx = EsewaPaymentTransaction::query()
                ->with('attempts')
                ->where('transaction_uuid', $txIdentifier)
                ->orWhere('gateway_reference', $txIdentifier)
                ->latest('id')
                ->first();
        }

        $auditLogs = AuditLog::query()
            ->with('user:id,name,email')
            ->where(function ($q) use ($payment, $esewaTx): void {
                $q->where(function ($sub) use ($payment): void {
                    $sub->where('entity_type', PlatformPayment::class)->where('entity_id', $payment->id);
                });
                if ($esewaTx) {
                    $q->orWhere(function ($sub) use ($esewaTx): void {
                        $sub->where('entity_type', EsewaPaymentTransaction::class)->where('entity_id', $esewaTx->id);
                    });
                }
            })
            ->latest('created_at')
            ->limit(20)
            ->get()
            ->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'description' => $log->description,
                'actor' => $log->user?->name ?? 'System',
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return ApiResponse::success([
            'payment' => $this->present($payment) + [
                'transaction_uuid' => $payment->transaction_uuid,
                'gateway' => $payment->gateway,
                'gateway_reference' => $payment->gateway_reference,
                'payment_date' => $payment->payment_date?->toIso8601String(),
                'refunded_amount' => (float) $payment->refunded_amount,
                'failure_reason' => $payment->failure_reason,
                'notes' => $payment->notes,
                'verified_by' => $payment->verifier?->name,
                'recorded_by' => $payment->recorder?->name,
                'meta' => $payment->meta,
            ],
            'invoice' => $payment->invoice ? [
                'id' => $payment->invoice->id,
                'number' => $payment->invoice->number,
                'status' => $payment->invoice->status,
                'total' => (float) $payment->invoice->total,
                'amount_paid' => (float) $payment->invoice->amount_paid,
                'balance_due' => (float) $payment->invoice->balance_due,
                'currency' => $payment->invoice->currency,
            ] : null,
            'gateway_transaction' => $esewaTx ? [
                'id' => $esewaTx->id,
                'gateway_flow' => $esewaTx->gateway_flow,
                'transaction_uuid' => $esewaTx->transaction_uuid,
                'gateway_reference' => $esewaTx->gateway_reference,
                'expected_amount' => (float) $esewaTx->expected_amount,
                'paid_amount' => $esewaTx->paid_amount !== null ? (float) $esewaTx->paid_amount : null,
                'status' => $esewaTx->status,
                'verified_at' => $esewaTx->verified_at?->toIso8601String(),
                'gateway_response' => $esewaTx->gateway_response,
                'attempts' => $esewaTx->attempts->map(fn ($a) => [
                    'id' => $a->id,
                    'attempt_number' => $a->attempt_number,
                    'status' => $a->status,
                    'failure_reason' => $a->failure_reason,
                    'created_at' => $a->created_at?->toIso8601String(),
                ])->values(),
            ] : null,
            'audit_logs' => $auditLogs,
        ]);
    }

    public function verify(Request $request, int $id): JsonResponse
    {
        return $this->verifyGateway($request, $id);
    }

    public function verifyGateway(Request $request, int $id): JsonResponse
    {
        $payment = PlatformPayment::query()->with(['tenant', 'invoice'])->findOrFail($id);

        if ($payment->status === BillingStatuses::PAYMENT_PAID) {
            return ApiResponse::success($this->present($payment), 'Payment is already verified.');
        }

        if ($payment->method !== 'esewa' && $payment->gateway !== 'esewa') {
            return ApiResponse::error('Offline payments must be recorded via the invoice offline payment workflow with payment reference/evidence.', 422);
        }

        $txUuid = $payment->transaction_uuid ?: $payment->gateway_reference;
        $esewaTx = $txUuid
            ? EsewaPaymentTransaction::query()->where('transaction_uuid', $txUuid)->first()
            : null;

        if (! $esewaTx) {
            return ApiResponse::error('No eSewa transaction UUID is associated with this payment.', 422);
        }

        $configuration = $esewaTx->configuration;
        if ($esewaTx->gateway !== 'esewa'
            || $esewaTx->payment_owner_type !== 'platform'
            || $esewaTx->payment_owner_id !== null
            || $esewaTx->payable_type !== SubscriptionInvoice::class
            || (int) $esewaTx->payable_id !== (int) $payment->subscription_invoice_id
            || $esewaTx->gateway_flow !== 'epay'
            || ! $configuration
            || $configuration->owner_key !== 'platform'
            || $configuration->owner_type !== 'platform'
            || $configuration->owner_id !== null
            || number_format((float) $esewaTx->expected_amount, 2, '.', '') !== number_format((float) $payment->amount, 2, '.', '')) {
            return ApiResponse::error('The eSewa transaction does not match this platform payment.', 422);
        }

        try {
            $result = $this->esewaPayments->verifyTransaction($esewaTx);
        } catch (ConnectionException|RequestException|RuntimeException $exception) {
            return ApiResponse::error('Gateway verification failed: ' . $exception->getMessage(), 502);
        }

        if (($result['status'] ?? null) !== 'paid' || empty($result['gateway_reference'])) {
            DB::transaction(function () use ($payment, $esewaTx, $result): void {
                $status = $result['status'] ?? 'pending';
                if ($status === 'failed' || $status === 'canceled') {
                    $payment->update([
                        'status' => $status === 'canceled' ? BillingStatuses::PAYMENT_CANCELLED : BillingStatuses::PAYMENT_FAILED,
                        'failure_reason' => 'Gateway status: ' . ($result['gateway_status'] ?? $status),
                    ]);
                }
                $esewaTx->update([
                    'status' => $status,
                    'gateway_response' => $result['raw'] ?? [],
                ]);
            });

            return ApiResponse::error('eSewa has not confirmed payment completion (status: ' . ($result['gateway_status'] ?? 'PENDING') . ').', 409);
        }

        DB::transaction(function () use ($payment, $esewaTx, $result, $request): void {
            $lockedPayment = PlatformPayment::query()->lockForUpdate()->findOrFail($payment->id);
            $lockedTx = EsewaPaymentTransaction::query()->lockForUpdate()->findOrFail($esewaTx->id);

            $lockedPayment->update([
                'status' => BillingStatuses::PAYMENT_PAID,
                'gateway_reference' => (string) $result['gateway_reference'],
                'paid_at' => now(),
                'verified_by' => $request->user()?->id,
                'failure_reason' => null,
            ]);

            $lockedTx->update([
                'status' => 'paid',
                'paid_amount' => $lockedTx->expected_amount,
                'gateway_reference' => (string) $result['gateway_reference'],
                'gateway_response' => $result['raw'] ?? [],
                'verified_at' => now(),
            ]);

            if ($lockedPayment->subscription_invoice_id) {
                $invoice = SubscriptionInvoice::query()->lockForUpdate()->find($lockedPayment->subscription_invoice_id);
                if ($invoice && $invoice->status !== BillingStatuses::INVOICE_PAID) {
                    $invoice->update([
                        'status' => BillingStatuses::INVOICE_PAID,
                        'amount_paid' => $invoice->total,
                        'balance_due' => 0,
                        'paid_at' => now(),
                    ]);
                    $this->lifecycle->activateFromPaidInvoice($invoice, $lockedPayment, $request->user());
                }
            }
        });

        AuditLogger::log('platform_payment.gateway_verified', "Verified eSewa payment {$payment->reference}", $payment, ['gateway_reference' => $result['gateway_reference']], $request);

        return ApiResponse::success($this->present($payment->refresh()->load(['tenant', 'invoice:id,number'])), 'Payment verified with eSewa.');
    }

    public function refund(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $payment = PlatformPayment::query()->with('tenant')->findOrFail($id);
        $updated = $this->offlinePayments->refundPayment($payment, (float) $validated['amount'], $validated['reason'], $request->user());

        return ApiResponse::success($this->present($updated->load(['tenant', 'invoice:id,number'])), 'Payment refunded.');
    }

    private function present(PlatformPayment $payment): array
    {
        return [
            'id' => $payment->id,
            'reference' => $payment->reference,
            'transaction_uuid' => $payment->transaction_uuid,
            'gateway' => $payment->gateway,
            'gateway_reference' => $payment->gateway_reference,
            'invoice_id' => $payment->subscription_invoice_id,
            'invoice_number' => $payment->relationLoaded('invoice') ? $payment->invoice?->number : null,
            'tenant' => $payment->tenant ? [
                'id' => $payment->tenant->id,
                'uuid' => $payment->tenant->uuid,
                'name' => $payment->tenant->name,
                'slug' => $payment->tenant->slug,
                'currency' => $payment->tenant->currency,
                'timezone' => $payment->tenant->timezone,
                'status' => $payment->tenant->status,
            ] : null,
            'subscription_id' => $payment->subscription_id,
            'amount' => (float) $payment->amount,
            'refunded_amount' => (float) ($payment->refunded_amount ?? 0),
            'currency' => $payment->currency,
            'method' => $payment->method,
            'status' => $payment->status,
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }
}
