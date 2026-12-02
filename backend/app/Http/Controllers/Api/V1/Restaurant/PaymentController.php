<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderPayment;
use App\Services\OrderService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentController extends Controller
{
    public function __construct(private readonly OrderService $orders)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $base = OrderPayment::query()
            ->with('order:id,number')
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId));

        $query = clone $base;

        if ($status = $request->string('status')->trim()->value()) {
            $normalized = $status === 'paid' ? 'completed' : $status;
            $query->where('status', $normalized);
        }

        if ($method = $request->string('method')->trim()->value()) {
            $query->where('method', $method);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('reference', 'like', "%{$search}%")
                ->orWhereHas('order', fn ($oq) => $oq->where('number', 'like', "%{$search}%")));
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $paginator->getCollection()->transform(fn (OrderPayment $p) => Presenters::payment($p));

        $summary = [
            'collected' => round((float) (clone $base)->where('status', 'completed')->sum('amount'), 2),
            'pending' => round((float) (clone $base)->where('status', 'pending')->sum('amount'), 2),
            'refunded' => round((float) (clone $base)->sum('refunded_amount'), 2),
        ];

        return ApiResponse::paginated($paginator, 'OK', ['summary' => $summary]);
    }

    public function show(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $payment = OrderPayment::query()->where('tenant_id', $tenantId)->findOrFail($id);

        return ApiResponse::success(Presenters::payment($payment));
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $request->validate([
            'order_id' => ['required', 'integer'],
            'method' => ['required', 'in:cash,card,esewa,khalti,fonepay,bank_transfer,other'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'reference' => ['nullable', 'string', 'max:120'],
        ]);

        // Idempotency guard when a gateway/transaction reference is supplied
        if (! empty($validated['reference'])) {
            $existing = OrderPayment::query()
                ->where('tenant_id', $tenantId)
                ->where('gateway_reference', $validated['reference'])
                ->first();

            if ($existing) {
                return ApiResponse::success(Presenters::payment($existing), 'Duplicate transaction reference ignored.');
            }
        }

        $order = Order::query()->where('tenant_id', $tenantId)->findOrFail($validated['order_id']);
        $result = $this->orders->checkout($order, [[
            'method' => $validated['method'],
            'amount' => $validated['amount'],
            'reference' => $validated['reference'] ?? null,
        ]], $request->user());

        return ApiResponse::created(Presenters::payment($result['payment']));
    }

    public function refund(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $payment = OrderPayment::query()->with('order')->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $refundable = (float) $payment->amount - (float) $payment->refunded_amount;

        if ((float) $validated['amount'] > $refundable + 0.001) {
            return ApiResponse::error('Refund amount exceeds remaining refundable balance.', 422);
        }

        DB::transaction(function () use ($payment, $validated) {
            $newRefunded = round((float) $payment->refunded_amount + (float) $validated['amount'], 2);
            $fullyRefunded = $newRefunded + 0.009 >= (float) $payment->amount;

            $payment->update([
                'refunded_amount' => $newRefunded,
                'refund_reason' => $validated['reason'],
                'status' => $fullyRefunded ? 'refunded' : $payment->status,
            ]);

            if ($payment->order && $fullyRefunded) {
                $payment->order->update(['payment_status' => 'refunded']);
            }
        });

        AuditLogger::log('payment.refunded', "Refunded {$payment->reference}", $payment, $validated, $request);

        return ApiResponse::success([
            'payment' => Presenters::payment($payment->refresh()),
            'message' => 'Refund recorded.',
        ]);
    }

    public function webhook(Request $request, string $provider): JsonResponse
    {
        $secret = (string) config("services.{$provider}.webhook_secret", env('PAYMENT_WEBHOOK_SECRET', 'gosika-webhook-secret'));
        $signature = (string) $request->header('X-Webhook-Signature', '');

        if (! $signature || ! hash_equals(hash_hmac('sha256', $request->getContent(), $secret), $signature)) {
            return ApiResponse::error('Invalid webhook signature.', 401);
        }

        $validated = $request->validate([
            'reference' => ['required', 'string'],
            'status' => ['required', 'in:completed,failed'],
            'gateway_reference' => ['nullable', 'string'],
        ]);

        $payment = OrderPayment::query()->withoutGlobalScope('tenant')->where('reference', $validated['reference'])->first();

        if (! $payment) {
            return ApiResponse::error('Payment reference not found.', 404);
        }

        if ($validated['status'] === 'completed' && $payment->status !== 'completed') {
            $payment->update([
                'status' => 'completed',
                'gateway_reference' => $validated['gateway_reference'] ?? $payment->gateway_reference,
                'paid_at' => now(),
            ]);
            if ($payment->order) {
                $this->orders->recalculate($payment->order);
            }
        }

        return ApiResponse::success(['received' => true]);
    }
}
