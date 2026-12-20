<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Sales;

use App\Http\Controllers\Controller;
use App\Services\ProductInventoryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SalesReturnAndLedgerController extends Controller
{
    public function __construct(
        private readonly ProductInventoryService $inventory,
    ) {}

    public function customerLedger(Request $request, int $customerId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $entries = DB::table('customer_ledger_entries')
            ->where('tenant_id', $tenantId)
            ->where('customer_id', $customerId)
            ->orderBy('id')
            ->get();

        return ApiResponse::success([
            'customer_id' => $customerId,
            'balance' => (float) ($entries->last()?->running_balance ?? 0),
            'entries' => $entries,
        ]);
    }

    public function collectCustomerPayment(Request $request, int $customerId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0'],
            'description' => ['nullable', 'string', 'max:255'],
            'reference_no' => ['nullable', 'string', 'max:80'],
        ]);

        $balance = DB::transaction(function () use ($tenantId, $customerId, $validated, $request) {
            $last = DB::table('customer_ledger_entries')
                ->where('tenant_id', $tenantId)
                ->where('customer_id', $customerId)
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $prev = $last ? (float) $last->running_balance : 0.0;
            $credit = round((float) $validated['amount'], 2);
            $newBalance = round($prev - $credit, 2);

            DB::table('customer_ledger_entries')->insert([
                'tenant_id' => $tenantId,
                'customer_id' => $customerId,
                'entry_type' => 'payment',
                'reference_no' => $validated['reference_no'] ?? ('RCPT-'.strtoupper(Str::random(5))),
                'description' => $validated['description'] ?? 'Customer payment collection',
                'debit' => 0,
                'credit' => $credit,
                'running_balance' => $newBalance,
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $newBalance;
        });

        return ApiResponse::created(['customer_id' => $customerId, 'balance' => $balance], 'Payment recorded in customer ledger.');
    }

    public function createReturn(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'sales_document_id' => ['required', Rule::exists('sales_documents', 'id')->where('tenant_id', $tenantId)],
            'reason' => ['required', 'string', 'max:255'],
            'restock' => ['boolean'],
            'refund_method' => [Rule::in(['cash', 'bank', 'wallet', 'credit_note'])],
            'items' => ['required', 'array', 'min:1'],
            'items.*.sales_document_line_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
        ]);

        $result = DB::transaction(function () use ($tenantId, $branchId, $validated, $request) {
            $doc = DB::table('sales_documents')
                ->where('tenant_id', $tenantId)
                ->where('id', $validated['sales_document_id'])
                ->firstOrFail();

            $returnNo = sprintf('RET-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5)));
            $cnNo = sprintf('CN-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5)));
            $restock = (bool) ($validated['restock'] ?? true);

            $subtotal = 0.0;
            $taxTotal = 0.0;
            $grandTotal = 0.0;
            $prepared = [];

            foreach ($validated['items'] as $item) {
                $line = DB::table('sales_document_lines')
                    ->where('sales_document_id', $doc->id)
                    ->where('id', $item['sales_document_line_id'])
                    ->first();

                if (! $line) {
                    throw ValidationException::withMessages([
                        'items' => ['Return item does not belong to the specified sales document.'],
                    ]);
                }

                $alreadyReturned = (float) DB::table('sales_return_lines')
                    ->where('sales_document_line_id', $line->id)
                    ->sum('quantity');

                $reqQty = (float) $item['quantity'];
                if ($alreadyReturned + $reqQty > (float) $line->quantity) {
                    throw ValidationException::withMessages([
                        'items' => ["Cannot return {$reqQty} of {$line->product_name}; max returnable is ".((float) $line->quantity - $alreadyReturned).'.'],
                    ]);
                }

                $ratio = $reqQty / (float) $line->quantity;
                $lineTax = round((float) $line->tax_amount * $ratio, 2);
                $lineTotal = round((float) $line->line_total * $ratio, 2);
                $lineBase = round($lineTotal - $lineTax, 2);

                $subtotal += $lineBase;
                $taxTotal += $lineTax;
                $grandTotal += $lineTotal;

                $prepared[] = [
                    'line' => $line,
                    'qty' => $reqQty,
                    'tax' => $lineTax,
                    'total' => $lineTotal,
                ];
            }

            $returnId = DB::table('sales_returns')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'sales_document_id' => $doc->id,
                'customer_id' => $doc->customer_id,
                'return_no' => $returnNo,
                'reason' => $validated['reason'],
                'restock' => $restock,
                'refund_method' => $validated['refund_method'] ?? 'credit_note',
                'subtotal' => round($subtotal, 2),
                'tax_amount' => round($taxTotal, 2),
                'total_amount' => round($grandTotal, 2),
                'status' => 'completed',
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $cnId = DB::table('sales_credit_notes')->insertGetId([
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'sales_document_id' => $doc->id,
                'sales_return_id' => $returnId,
                'customer_id' => $doc->customer_id,
                'credit_note_no' => $cnNo,
                'reason' => $validated['reason'],
                'taxable_amount' => round($subtotal, 2),
                'tax_amount' => round($taxTotal, 2),
                'total_amount' => round($grandTotal, 2),
                'status' => 'issued',
                'issued_at' => now(),
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $warehouse = $this->inventory->getOrCreateDefaultWarehouse($tenantId, $branchId);
            foreach ($prepared as $row) {
                $line = $row['line'];
                DB::table('sales_return_lines')->insert([
                    'sales_return_id' => $returnId,
                    'sales_document_line_id' => $line->id,
                    'product_id' => $line->product_id,
                    'product_variant_id' => $line->product_variant_id,
                    'quantity' => $row['qty'],
                    'unit_price' => $line->unit_price,
                    'tax_amount' => $row['tax'],
                    'line_total' => $row['total'],
                    'restocked' => $restock,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                if ($restock) {
                    $this->inventory->recordMovement(
                        $tenantId,
                        $branchId,
                        (int) $warehouse->id,
                        (int) $line->product_id,
                        $line->product_variant_id,
                        'return',
                        (float) $row['qty'],
                        (float) $line->unit_price,
                        'sales_return',
                        $returnId,
                        "Return {$returnNo}",
                        $request->user()->id,
                    );
                }
            }

            if ($doc->customer_id) {
                $last = DB::table('customer_ledger_entries')
                    ->where('tenant_id', $tenantId)
                    ->where('customer_id', $doc->customer_id)
                    ->orderByDesc('id')
                    ->lockForUpdate()
                    ->first();
                $prev = $last ? (float) $last->running_balance : 0.0;
                DB::table('customer_ledger_entries')->insert([
                    'tenant_id' => $tenantId,
                    'customer_id' => $doc->customer_id,
                    'entry_type' => 'credit_note',
                    'reference_type' => 'sales_credit_note',
                    'reference_id' => $cnId,
                    'reference_no' => $cnNo,
                    'description' => "Credit note {$cnNo} for return {$returnNo}",
                    'debit' => 0,
                    'credit' => round($grandTotal, 2),
                    'running_balance' => round($prev - $grandTotal, 2),
                    'created_by' => $request->user()->id,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return [
                'return_id' => $returnId,
                'return_no' => $returnNo,
                'credit_note_id' => $cnId,
                'credit_note_no' => $cnNo,
                'total_amount' => round($grandTotal, 2),
                'tax_amount' => round($taxTotal, 2),
            ];
        });

        return ApiResponse::created($result, 'Sales return and credit note issued.');
    }

    public function expenses(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;

        return ApiResponse::success(
            DB::table('expenses')->where('tenant_id', $tenantId)->orderByDesc('expense_date')->paginate(30)
        );
    }

    public function storeExpense(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'category' => ['required', 'string', 'max:80'],
            'expense_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'payment_method' => ['string', 'max:40'],
            'reference' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
        ]);

        $id = DB::table('expenses')->insertGetId([
            ...$validated,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'payment_method' => $validated['payment_method'] ?? 'cash',
            'status' => 'draft',
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('expenses')->where('id', $id)->first(), 'Expense recorded.');
    }
}
