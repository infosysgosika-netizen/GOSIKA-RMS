<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Sales;

use App\Http\Controllers\Controller;
use App\Services\SalesCheckoutService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SalesController extends Controller
{
    public function __construct(
        private readonly SalesCheckoutService $checkout,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('sales_documents')
            ->where('tenant_id', $tenantId)
            ->orderByDesc('id')
            ->paginate(30);

        return ApiResponse::success($rows);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;

        return ApiResponse::success($this->checkout->loadDocument($tenantId, $id));
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'source_type' => [Rule::in(['retail_pos', 'restaurant_order', 'wholesale', 'manual'])],
            'source_id' => ['nullable', 'integer'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'tax_mode' => [Rule::in(['inclusive', 'exclusive'])],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'allow_credit' => ['boolean'],
            'deduct_stock' => ['boolean'],
            'notes' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'items.*.product_variant_id' => ['nullable', Rule::exists('product_variants', 'id')->where('tenant_id', $tenantId)],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount_amount' => ['nullable', 'numeric', 'min:0'],
            'payments' => ['nullable', 'array'],
            'payments.*.method' => ['required_with:payments', 'string', 'max:40'],
            'payments.*.amount' => ['required_with:payments', 'numeric', 'gt:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:120'],
        ]);

        $doc = $this->checkout->checkout($tenantId, $branchId, $validated, $request->user()->id);

        return ApiResponse::created($doc, 'Sale finalized successfully.');
    }

    public function recordPayment(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'method' => ['required', 'string', 'max:40'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'reference' => ['nullable', 'string', 'max:120'],
        ]);

        $doc = DB::transaction(function () use ($tenantId, $branchId, $id, $validated, $request) {
            $sale = DB::table('sales_documents')
                ->where('tenant_id', $tenantId)
                ->where('id', $id)
                ->lockForUpdate()
                ->firstOrFail();

            $due = (float) $sale->due_amount;
            $amount = round((float) $validated['amount'], 2);
            $applied = min($amount, max($due, 0));
            $newPaid = round((float) $sale->paid_amount + $applied, 2);
            $newDue = round(max((float) $sale->total_amount - $newPaid, 0), 2);
            $newChange = round(max($amount - max($due, 0), 0), 2);
            $paymentStatus = $newDue <= 0 ? 'paid' : ($newPaid > 0 ? 'partial' : 'unpaid');

            $payId = DB::table('sales_payments')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'sales_document_id' => $sale->id,
                'method' => $validated['method'],
                'amount' => $amount,
                'reference' => $validated['reference'] ?? null,
                'status' => 'completed',
                'paid_at' => now(),
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('sales_payment_allocations')->insert([
                'tenant_id' => $tenantId,
                'sales_payment_id' => $payId,
                'sales_document_id' => $sale->id,
                'amount' => $applied > 0 ? $applied : $amount,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            DB::table('sales_documents')->where('id', $sale->id)->update([
                'paid_amount' => $newPaid,
                'due_amount' => $newDue,
                'change_due' => round((float) $sale->change_due + $newChange, 2),
                'payment_status' => $paymentStatus,
                'updated_at' => now(),
            ]);

            return $this->checkout->loadDocument($tenantId, (int) $sale->id);
        });

        return ApiResponse::created($doc, 'Payment recorded successfully.');
    }
}
