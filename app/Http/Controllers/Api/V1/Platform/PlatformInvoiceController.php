<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Jobs\SendTransactionalEmail;
use App\Models\BillingNotification;
use App\Models\PlatformPayment;
use App\Models\SubscriptionInvoice;
use App\Models\Tenant;
use App\Services\Billing\InvoicePdfService;
use App\Services\Billing\InvoiceService;
use App\Services\Billing\OfflinePaymentService;
use App\Services\Billing\BillingNotificationService;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\TenantCategoryFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

class PlatformInvoiceController extends Controller
{
    public function __construct(
        private readonly InvoiceService $invoiceService,
        private readonly InvoicePdfService $invoicePdf,
        private readonly OfflinePaymentService $offlinePayments,
        private readonly BillingNotificationService $billingNotifications,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = SubscriptionInvoice::query()->with(['tenant:id,name,slug,owner_email', 'plan:id,name']);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($type = $request->string('type')->trim()->value()) {
            $query->where('type', $type);
        }

        if ($tenantId = $request->integer('tenant_id')) {
            $query->where('tenant_id', $tenantId);
        }

        if ($from = $request->string('from')->trim()->value()) {
            $query->whereDate('issued_at', '>=', $from);
        }

        if ($to = $request->string('to')->trim()->value()) {
            $query->whereDate('issued_at', '<=', $to);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(function ($q) use ($search): void {
                $q->where('number', 'like', "%{$search}%")
                    ->orWhereHas('tenant', fn ($tq) => $tq->where('name', 'like', "%{$search}%"));
            });
        }

        TenantCategoryFilter::apply($query, $request->string('business_type')->trim()->value());

        $paginator = $query->latest('issued_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $categoryMap = TenantCategoryFilter::mapForTenants($paginator->getCollection()->pluck('tenant_id')->all());
        $paginator->getCollection()->transform(fn (SubscriptionInvoice $inv) => [
            'id' => $inv->id,
            'number' => $inv->number,
            'invoice_number' => $inv->number,
            'type' => $inv->type,
            'status' => $inv->status,
            'billing_cycle' => $inv->billing_cycle,
            'business_type_code' => $categoryMap[$inv->tenant_id]['code'] ?? 'restaurant',
            'business_type_name' => $categoryMap[$inv->tenant_id]['name'] ?? 'Restaurant & Cafe',
            'tenant' => $inv->tenant ? [
                'id' => $inv->tenant->id,
                'name' => $inv->tenant->name,
                'slug' => $inv->tenant->slug,
                'email' => $inv->tenant->owner_email,
            ] : null,
            'plan_name' => $inv->plan?->name,
            'subtotal' => (float) $inv->subtotal,
            'discount_amount' => (float) $inv->discount_amount,
            'proration_credit' => (float) $inv->proration_credit,
            'tax_amount' => (float) $inv->tax_amount,
            'total' => (float) $inv->total,
            'amount_paid' => (float) $inv->amount_paid,
            'balance_due' => (float) $inv->balance_due,
            'currency' => $inv->currency,
            'issued_at' => $inv->issued_at?->toIso8601String(),
            'due_at' => $inv->due_at?->toIso8601String(),
            'paid_at' => $inv->paid_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['required', 'exists:tenants,id'],
            'subscription_id' => ['nullable', 'exists:subscriptions,id'],
            'subscription_plan_id' => ['nullable', 'exists:subscription_plans,id'],
            'type' => ['nullable', 'in:manual,subscription,adjustment,setup,addon'],
            'billing_cycle' => ['nullable', 'in:monthly,annual'],
            'issued_at' => ['nullable', 'date'],
            'due_at' => ['nullable', 'date'],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'tax_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'currency' => ['nullable', 'string', 'max:8'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'terms' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:255'],
            'items.*.quantity' => ['nullable', 'numeric', 'min:0.01'],
            'items.*.unit_price' => ['required', 'numeric'],
            'items.*.item_type' => ['nullable', 'string', 'max:24'],
        ]);

        $tenant = Tenant::query()->findOrFail($validated['tenant_id']);
        $invoice = $this->invoiceService->createManualInvoice($tenant, $validated, $request->user());
        $detail = $this->invoiceService->presentInvoiceDetail($invoice);
        $detail['id'] = $detail['invoice']['id'];
        $detail['invoice_number'] = $detail['invoice']['number'];

        return ApiResponse::created($detail, 'Manual invoice created.');
    }

    public function show(int $id): JsonResponse
    {
        $invoice = SubscriptionInvoice::query()->findOrFail($id);

        return ApiResponse::success($this->invoiceService->presentInvoiceDetail($invoice));
    }

    public function printHtml(int $id): Response
    {
        $invoice = SubscriptionInvoice::query()->findOrFail($id);

        return response($this->invoicePdf->renderHtml($invoice), 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
        ]);
    }

    public function pdf(int $id): Response
    {
        $invoice = SubscriptionInvoice::query()->findOrFail($id);
        $pdf = $this->invoicePdf->generatePdf($invoice);

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="invoice-' . $invoice->number . '.pdf"',
            'Content-Length' => (string) strlen($pdf),
        ]);
    }

    public function sendEmail(Request $request, int $id): JsonResponse
    {
        $invoice = SubscriptionInvoice::query()->with('tenant')->findOrFail($id);
        $tenant = $invoice->tenant;

        $recipient = $tenant?->billing_email ?: $tenant?->owner_email;
        if (! $recipient) {
            return ApiResponse::error('No billing or owner email address is configured for this tenant.', 422);
        }

        if ($invoice->status === 'paid') {
            $payment = PlatformPayment::query()
                ->where('subscription_invoice_id', $invoice->id)
                ->where('status', 'paid')
                ->latest('id')
                ->first();

            if ($payment) {
                $this->billingNotifications->notifyPaymentSuccessful($invoice, $payment, false, true);
                return ApiResponse::success(['recipient' => $recipient], 'Payment receipt email queued.');
            }
        }

        $issuer = $this->invoiceService->resolveIssuerSnapshot();
        $currency = $invoice->currency ?: 'NPR';

        dispatch(new SendTransactionalEmail(
            $recipient,
            "Invoice {$invoice->number} from " . ($issuer['name'] ?? 'GOSIKA RMS'),
            "Invoice {$invoice->number}",
            "Hello " . ($tenant?->owner_name ?: $tenant?->name ?: 'Partner') . ",\n\nPlease find your invoice summary below. Log in to your GOSIKA RMS billing portal to view or pay this invoice.",
            url('/app/billing?invoice=' . $invoice->id),
            'View Invoice',
            $issuer['logo_url'] ?? null,
            [
                'Invoice Number' => $invoice->number,
                'Status' => strtoupper($invoice->status),
                'Total' => "{$currency} " . number_format((float) $invoice->total, 2),
                'Balance Due' => "{$currency} " . number_format((float) $invoice->balance_due, 2),
                'Due Date' => $invoice->due_at?->toDateString() ?? 'N/A',
            ],
            [],
        ));

        BillingNotification::query()->create([
            'tenant_id' => $invoice->tenant_id,
            'subscription_id' => $invoice->subscription_id,
            'subscription_invoice_id' => $invoice->id,
            'type' => 'invoice_emailed',
            'recipient' => $recipient,
            'status' => 'queued',
            'event_key' => 'invoice_email:' . $invoice->id . ':' . Str::uuid(),
            'meta' => ['sent_by' => $request->user()?->id],
        ]);

        AuditLogger::log('invoice.emailed', "Queued invoice {$invoice->number} email to {$recipient}", $invoice, ['recipient' => $recipient], $request);

        return ApiResponse::success(['recipient' => $recipient], 'Invoice email queued.');
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $invoice = SubscriptionInvoice::query()->findOrFail($id);
        $cancelled = $this->invoiceService->cancelInvoice($invoice, $validated['reason'], $request->user());

        return ApiResponse::success($this->invoiceService->presentInvoiceDetail($cancelled), 'Invoice cancelled.');
    }

    public function issueCreditNote(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $invoice = SubscriptionInvoice::query()->findOrFail($id);
        $creditNote = $this->invoiceService->issueCreditNote(
            $invoice,
            (float) $validated['amount'],
            $validated['reason'],
            $request->user(),
        );

        return ApiResponse::created([
            'credit_note' => $creditNote,
            'invoice' => $this->invoiceService->presentInvoiceDetail($invoice->fresh()),
        ], 'Credit note issued.');
    }

    public function recordOfflinePayment(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['required', 'string', 'max:40'],
            'gateway' => ['nullable', 'string', 'max:40'],
            'gateway_reference' => ['nullable', 'string', 'max:120'],
            'payment_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'proof_path' => ['nullable', 'string', 'max:500'],
        ]);

        $invoice = SubscriptionInvoice::query()->findOrFail($id);
        $payment = $this->offlinePayments->recordPayment($invoice, $validated, $request->user());

        return ApiResponse::created([
            'payment' => $payment,
            'invoice' => $this->invoiceService->presentInvoiceDetail($invoice->fresh()),
        ], 'Offline payment recorded.');
    }
}
