<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\PlatformPayment;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PlatformPaymentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = PlatformPayment::query()->with('tenant');

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($method = $request->string('method')->trim()->value()) {
            $query->where('method', $method);
        }

        if ($from = $request->string('from')->trim()->value()) {
            $query->whereDate('created_at', '>=', $from);
        }

        if ($to = $request->string('to')->trim()->value()) {
            $query->whereDate('created_at', '<=', $to);
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (PlatformPayment $p) => $this->present($p));

        return ApiResponse::paginated($paginator);
    }

    public function verify(Request $request, int $id): JsonResponse
    {
        $payment = PlatformPayment::query()->with('tenant', 'invoice')->findOrFail($id);

        if ($payment->status === 'paid') {
            return ApiResponse::success($this->present($payment), 'Payment is already verified.');
        }

        DB::transaction(function () use ($payment, $request) {
            $payment->update([
                'status' => 'paid',
                'paid_at' => now(),
                'verified_by' => $request->user()->id,
            ]);

            if ($payment->invoice) {
                $payment->invoice->update([
                    'status' => 'paid',
                    'paid_at' => now(),
                ]);
            }
        });

        AuditLogger::log('platform_payment.verified', "Verified payment {$payment->reference}", $payment, [], $request);

        return ApiResponse::success($this->present($payment->refresh()->load('tenant')), 'Payment verified.');
    }

    public function refund(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $payment = PlatformPayment::query()->with('tenant')->findOrFail($id);

        if ($payment->status !== 'paid') {
            return ApiResponse::error('Only paid transactions can be refunded.', 422);
        }

        if ((float) $validated['amount'] > (float) $payment->amount) {
            return ApiResponse::error('Refund amount exceeds original payment amount.', 422);
        }

        $meta = $payment->meta ?? [];
        $meta['refund'] = [
            'amount' => (float) $validated['amount'],
            'reason' => $validated['reason'],
            'refunded_by' => $request->user()->id,
            'refunded_at' => now()->toIso8601String(),
        ];

        $payment->update([
            'status' => 'refunded',
            'meta' => $meta,
        ]);

        AuditLogger::log('platform_payment.refunded', "Refunded {$payment->reference}: {$validated['reason']}", $payment, $validated, $request);

        return ApiResponse::success($this->present($payment->refresh()->load('tenant')), 'Payment refunded.');
    }

    private function present(PlatformPayment $payment): array
    {
        return [
            'id' => $payment->id,
            'reference' => $payment->reference,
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
            'currency' => $payment->currency,
            'method' => $payment->method,
            'status' => $payment->status,
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'created_at' => $payment->created_at?->toIso8601String(),
        ];
    }
}
