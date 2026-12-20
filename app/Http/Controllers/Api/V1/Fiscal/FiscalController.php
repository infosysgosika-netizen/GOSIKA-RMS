<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Fiscal;

use App\Http\Controllers\Controller;
use App\Services\FiscalInvoiceService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FiscalController extends Controller
{
    public function __construct(
        private readonly FiscalInvoiceService $fiscal,
    ) {}

    public function taxpayerProfile(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $profile = DB::table('taxpayer_profiles')->where('tenant_id', $tenantId)->orderByDesc('id')->first();

        return ApiResponse::success([
            'profile' => $profile,
            'ird_integration_status' => 'unverified_pending_official_spec',
        ]);
    }

    public function saveTaxpayerProfile(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'legal_name' => ['required', 'string', 'max:180'],
            'pan_number' => ['nullable', 'string', 'max:50'],
            'vat_registered' => ['boolean'],
            'vat_number' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        $existing = DB::table('taxpayer_profiles')->where('tenant_id', $tenantId)->first();
        if ($existing) {
            DB::table('taxpayer_profiles')->where('id', $existing->id)->update([
                ...$validated,
                'updated_at' => now(),
            ]);
            $id = $existing->id;
        } else {
            $id = DB::table('taxpayer_profiles')->insertGetId([
                ...$validated,
                'tenant_id' => $tenantId,
                'status' => 'active',
                'compliance_status' => 'unverified_pending_ird',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return ApiResponse::success(DB::table('taxpayer_profiles')->where('id', $id)->first(), 'Taxpayer profile saved.');
    }

    public function invoices(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;

        return ApiResponse::success(
            DB::table('electronic_invoices')->where('tenant_id', $tenantId)->orderByDesc('id')->paginate(30)
        );
    }

    public function finalize(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'sales_document_id' => ['required', Rule::exists('sales_documents', 'id')->where('tenant_id', $tenantId)],
        ]);

        $invoice = $this->fiscal->finalizeFromSalesDocument(
            $tenantId,
            $branchId,
            (int) $validated['sales_document_id'],
            $request->user()->id,
        );

        return ApiResponse::created($invoice, 'Fiscal invoice finalized (mock CBMS pending official spec).');
    }

    public function reprint(Request $request, int $invoiceId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate(['reason' => ['nullable', 'string', 'max:255']]);

        return ApiResponse::success(
            $this->fiscal->logReprint($tenantId, $invoiceId, $request->user()->id, $validated['reason'] ?? null),
            'Reprint logged.'
        );
    }

    public function auditEvents(Request $request, int $invoiceId): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $events = DB::table('invoice_audit_events')
            ->where('tenant_id', $tenantId)
            ->where('electronic_invoice_id', $invoiceId)
            ->orderBy('id')
            ->get();

        return ApiResponse::success($events);
    }
}
