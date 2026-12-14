<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Models\AuditLog;
use App\Models\CreditNote;
use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Models\SubscriptionChangeRequest;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionInvoiceItem;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class InvoiceService
{
    public function __construct(
        private readonly InvoiceNumberService $invoiceNumberService,
        private readonly ProrationCalculatorService $prorationCalculator,
    ) {
    }

    public function createSubscriptionInvoice(
        Tenant $tenant,
        ?Subscription $subscription,
        SubscriptionPlan $plan,
        string $billingCycle,
        array $pricing,
        string $type = 'subscription',
        ?User $actor = null,
        ?string $uniqueRenewalKey = null,
    ): SubscriptionInvoice {
        return DB::transaction(function () use (
            $tenant,
            $subscription,
            $plan,
            $billingCycle,
            $pricing,
            $type,
            $actor,
            $uniqueRenewalKey,
        ): SubscriptionInvoice {
            if ($uniqueRenewalKey !== null && $uniqueRenewalKey !== '') {
                $existing = SubscriptionInvoice::query()
                    ->with('items')
                    ->where('unique_renewal_key', $uniqueRenewalKey)
                    ->first();

                if ($existing) {
                    return $existing;
                }
            }

            $issuedAt = now();
            $dueDays = $this->resolvePaymentTermsDays();
            $dueAt = $issuedAt->copy()->addDays($dueDays);

            $listPrice = round((float) ($pricing['list_price'] ?? $this->prorationCalculator->resolvePlanPrice($plan, $billingCycle)), 2);
            $prorationCredit = round(max(0.0, (float) ($pricing['unused_credit'] ?? $pricing['proration_credit'] ?? 0)), 2);
            $discountAmount = round(max(0.0, (float) ($pricing['discount_amount'] ?? 0)), 2);
            $subtotal = round((float) ($pricing['subtotal'] ?? max(0.0, $listPrice - $prorationCredit - $discountAmount)), 2);
            $taxPercent = round((float) ($pricing['tax_percent'] ?? $this->prorationCalculator->resolveTaxPercent()), 2);
            $taxAmount = round((float) ($pricing['tax_amount'] ?? ($subtotal * ($taxPercent / 100))), 2);
            $total = round((float) ($pricing['total_payable'] ?? $pricing['total'] ?? max(0.0, $subtotal + $taxAmount)), 2);

            $periodStart = $pricing['effective_at'] ?? $subscription?->starts_at ?? $issuedAt;
            $periodEnd = $pricing['renewal_date'] ?? $subscription?->ends_at;

            $itemsPayload = [
                [
                    'description' => "{$plan->name} Plan ({$billingCycle})",
                    'item_type' => 'plan',
                    'quantity' => 1.0,
                    'unit_price' => $listPrice,
                    'amount' => $listPrice,
                    'meta' => [
                        'plan_id' => $plan->id,
                        'plan_slug' => $plan->slug,
                        'billing_cycle' => $billingCycle,
                    ],
                ],
            ];

            if ($prorationCredit > 0) {
                $itemsPayload[] = [
                    'description' => 'Unused subscription proration credit',
                    'item_type' => 'credit',
                    'quantity' => 1.0,
                    'unit_price' => -$prorationCredit,
                    'amount' => -$prorationCredit,
                    'meta' => [
                        'remaining_days' => $pricing['remaining_days'] ?? null,
                        'cycle_days' => $pricing['cycle_days'] ?? null,
                    ],
                ];
            }

            if ($discountAmount > 0) {
                $itemsPayload[] = [
                    'description' => 'Discount',
                    'item_type' => 'discount',
                    'quantity' => 1.0,
                    'unit_price' => -$discountAmount,
                    'amount' => -$discountAmount,
                    'meta' => null,
                ];
            }

            if ($taxAmount > 0) {
                $itemsPayload[] = [
                    'description' => "VAT / Tax ({$taxPercent}%)",
                    'item_type' => 'tax',
                    'quantity' => 1.0,
                    'unit_price' => $taxAmount,
                    'amount' => $taxAmount,
                    'meta' => ['tax_percent' => $taxPercent],
                ];
            }

            $number = $this->invoiceNumberService->generate($issuedAt);
            $metadata = [
                'issuer' => $this->resolveIssuerSnapshot(),
                'bill_to' => $this->resolveBillToSnapshot($tenant),
                'tax_percent' => $taxPercent,
                'change_type' => $pricing['change_type'] ?? $type,
                'regular_price' => $pricing['regular_price'] ?? $listPrice,
            ];

            $invoice = SubscriptionInvoice::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription?->id,
                'subscription_plan_id' => $plan->id,
                'number' => $number,
                'type' => $type,
                'billing_cycle' => $billingCycle,
                'period_start' => $periodStart,
                'period_end' => $periodEnd,
                'subtotal' => $subtotal,
                'discount_amount' => $discountAmount,
                'proration_credit' => $prorationCredit,
                'amount' => $subtotal,
                'tax_amount' => $taxAmount,
                'total' => $total,
                'amount_paid' => 0.0,
                'balance_due' => $total,
                'currency' => $pricing['currency'] ?? $tenant->currency ?? 'NPR',
                'status' => BillingStatuses::INVOICE_UNPAID,
                'issued_at' => $issuedAt,
                'due_at' => $dueAt,
                'unique_renewal_key' => $uniqueRenewalKey,
                'line_items' => $itemsPayload,
                'metadata' => $metadata,
                'created_by' => $actor?->id,
            ]);

            $this->persistInvoiceItems($invoice, $itemsPayload);

            AuditLogger::log(
                'invoice.created',
                "Generated {$type} invoice {$invoice->number} for {$tenant->name}",
                $invoice,
                [
                    'tenant_id' => $tenant->id,
                    'invoice_number' => $invoice->number,
                    'type' => $type,
                    'total' => (float) $invoice->total,
                ],
            );

            return $invoice->load('items');
        });
    }

    public function createManualInvoice(Tenant $tenant, array $data, User $actor): SubscriptionInvoice
    {
        $rawItems = $data['items'] ?? [];
        if (! is_array($rawItems) || $rawItems === []) {
            throw ValidationException::withMessages([
                'items' => ['At least one line item is required to create a manual invoice.'],
            ]);
        }

        return DB::transaction(function () use ($tenant, $data, $actor, $rawItems): SubscriptionInvoice {
            $issuedAt = isset($data['issued_at']) ? now()->parse((string) $data['issued_at']) : now();
            $dueAt = isset($data['due_at'])
                ? now()->parse((string) $data['due_at'])
                : $issuedAt->copy()->addDays($this->resolvePaymentTermsDays());

            $itemsPayload = [];
            $rawSubtotal = 0.0;

            foreach ($rawItems as $item) {
                $qty = round(max(0.01, (float) ($item['quantity'] ?? 1)), 2);
                $unitPrice = round((float) ($item['unit_price'] ?? 0), 2);
                $lineAmount = round($qty * $unitPrice, 2);
                $rawSubtotal += $lineAmount;

                $itemsPayload[] = [
                    'description' => trim((string) ($item['description'] ?? 'Custom charge')),
                    'item_type' => (string) ($item['item_type'] ?? 'manual'),
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'amount' => $lineAmount,
                    'meta' => $item['meta'] ?? null,
                ];
            }

            $discountAmount = round(max(0.0, (float) ($data['discount_amount'] ?? 0)), 2);
            $subtotal = round(max(0.0, $rawSubtotal - $discountAmount), 2);
            $taxPercent = array_key_exists('tax_percent', $data)
                ? round(min(100.0, max(0.0, (float) $data['tax_percent'])), 2)
                : $this->prorationCalculator->resolveTaxPercent();
            $taxAmount = round($subtotal * ($taxPercent / 100), 2);
            $total = round(max(0.0, $subtotal + $taxAmount), 2);

            if ($discountAmount > 0) {
                $itemsPayload[] = [
                    'description' => 'Discount',
                    'item_type' => 'discount',
                    'quantity' => 1.0,
                    'unit_price' => -$discountAmount,
                    'amount' => -$discountAmount,
                    'meta' => null,
                ];
            }

            if ($taxAmount > 0) {
                $itemsPayload[] = [
                    'description' => "VAT / Tax ({$taxPercent}%)",
                    'item_type' => 'tax',
                    'quantity' => 1.0,
                    'unit_price' => $taxAmount,
                    'amount' => $taxAmount,
                    'meta' => ['tax_percent' => $taxPercent],
                ];
            }

            $number = $this->invoiceNumberService->generate($issuedAt);
            $metadata = [
                'issuer' => $this->resolveIssuerSnapshot(),
                'bill_to' => $this->resolveBillToSnapshot($tenant),
                'tax_percent' => $taxPercent,
                'manual' => true,
            ];

            $invoice = SubscriptionInvoice::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_id' => $data['subscription_id'] ?? null,
                'subscription_plan_id' => $data['subscription_plan_id'] ?? null,
                'number' => $number,
                'type' => (string) ($data['type'] ?? 'manual'),
                'billing_cycle' => $data['billing_cycle'] ?? null,
                'period_start' => $data['period_start'] ?? null,
                'period_end' => $data['period_end'] ?? null,
                'subtotal' => $subtotal,
                'discount_amount' => $discountAmount,
                'proration_credit' => 0.0,
                'amount' => $subtotal,
                'tax_amount' => $taxAmount,
                'total' => $total,
                'amount_paid' => 0.0,
                'balance_due' => $total,
                'currency' => $data['currency'] ?? $tenant->currency ?? 'NPR',
                'status' => BillingStatuses::INVOICE_UNPAID,
                'issued_at' => $issuedAt,
                'due_at' => $dueAt,
                'line_items' => $itemsPayload,
                'notes' => $data['notes'] ?? null,
                'terms' => $data['terms'] ?? null,
                'metadata' => $metadata,
                'created_by' => $actor->id,
            ]);

            $this->persistInvoiceItems($invoice, $itemsPayload);

            AuditLogger::log(
                'invoice.manual_created',
                "Created manual invoice {$invoice->number} for {$tenant->name}",
                $invoice,
                [
                    'tenant_id' => $tenant->id,
                    'invoice_number' => $invoice->number,
                    'total' => (float) $invoice->total,
                    'created_by' => $actor->id,
                ],
            );

            return $invoice->load('items');
        });
    }

    public function cancelInvoice(SubscriptionInvoice $invoice, string $reason, ?User $actor = null): SubscriptionInvoice
    {
        return DB::transaction(function () use ($invoice, $reason, $actor): SubscriptionInvoice {
            $locked = SubscriptionInvoice::query()
                ->whereKey($invoice->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($locked->status, [
                BillingStatuses::INVOICE_PAID,
                BillingStatuses::INVOICE_REFUNDED,
                BillingStatuses::INVOICE_CANCELLED,
            ], true)) {
                throw ValidationException::withMessages([
                    'invoice' => ["Cannot cancel an invoice with status '{$locked->status}'."],
                ]);
            }

            $locked->update([
                'status' => BillingStatuses::INVOICE_CANCELLED,
                'cancelled_at' => now(),
                'cancel_reason' => trim($reason),
                'balance_due' => 0.0,
            ]);

            SubscriptionChangeRequest::query()
                ->where('subscription_invoice_id', $locked->id)
                ->where('status', 'pending_payment')
                ->update([
                    'status' => 'cancelled',
                    'cancelled_at' => now(),
                    'reason' => trim($reason),
                ]);

            AuditLogger::log(
                'invoice.cancelled',
                "Cancelled invoice {$locked->number}",
                $locked,
                [
                    'invoice_number' => $locked->number,
                    'reason' => trim($reason),
                    'actor_id' => $actor?->id,
                ],
            );

            return $locked->fresh('items');
        });
    }

    public function issueCreditNote(
        SubscriptionInvoice $invoice,
        float $amount,
        string $reason,
        ?User $actor = null,
    ): CreditNote {
        $amount = round($amount, 2);

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => ['Credit note amount must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($invoice, $amount, $reason, $actor): CreditNote {
            $locked = SubscriptionInvoice::query()
                ->whereKey($invoice->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === BillingStatuses::INVOICE_CANCELLED) {
                throw ValidationException::withMessages([
                    'invoice' => ['Cannot issue a credit note against a cancelled invoice.'],
                ]);
            }

            $alreadyCredited = (float) $locked->creditNotes()->where('status', 'issued')->sum('amount');
            $remainingCreditable = round(max(0.0, (float) $locked->total - $alreadyCredited), 2);

            if ($amount > $remainingCreditable) {
                throw ValidationException::withMessages([
                    'amount' => ["Credit note amount ({$amount}) exceeds remaining creditable invoice amount ({$remainingCreditable})."],
                ]);
            }

            $creditNumber = $this->invoiceNumberService->generate(now(), 'CN');

            $creditNote = CreditNote::query()->create([
                'tenant_id' => $locked->tenant_id,
                'subscription_invoice_id' => $locked->id,
                'number' => $creditNumber,
                'amount' => $amount,
                'currency' => $locked->currency ?: 'NPR',
                'reason' => trim($reason),
                'status' => 'issued',
                'issued_by' => $actor?->id,
                'issued_at' => now(),
                'meta' => [
                    'invoice_number' => $locked->number,
                    'invoice_status_at_issue' => $locked->status,
                ],
            ]);

            if (in_array($locked->status, [
                BillingStatuses::INVOICE_UNPAID,
                BillingStatuses::INVOICE_OPEN,
                BillingStatuses::INVOICE_PENDING,
                BillingStatuses::INVOICE_OVERDUE,
                BillingStatuses::INVOICE_PARTIALLY_PAID,
            ], true)) {
                $newBalance = round(max(0.0, (float) $locked->balance_due - $amount), 2);
                $locked->update(['balance_due' => $newBalance]);
            }

            AuditLogger::log(
                'credit_note.issued',
                "Issued credit note {$creditNote->number} ({$creditNote->currency} {$amount}) for invoice {$locked->number}",
                $locked,
                [
                    'credit_note_id' => $creditNote->id,
                    'credit_note_number' => $creditNote->number,
                    'amount' => $amount,
                    'reason' => trim($reason),
                    'issued_by' => $actor?->id,
                ],
            );

            return $creditNote;
        });
    }

    public function presentInvoiceDetail(SubscriptionInvoice $invoice): array
    {
        $invoice->load([
            'tenant',
            'subscription.plan',
            'plan',
            'items',
            'payments' => fn ($q) => $q->latest('created_at'),
            'creditNotes.issuer',
            'creator',
        ]);

        $metadata = is_array($invoice->metadata) ? $invoice->metadata : [];
        $issuer = is_array($metadata['issuer'] ?? null)
            ? $metadata['issuer']
            : $this->resolveIssuerSnapshot();

        $billTo = is_array($metadata['bill_to'] ?? null)
            ? $metadata['bill_to']
            : ($invoice->tenant ? $this->resolveBillToSnapshot($invoice->tenant) : []);

        $auditLogs = AuditLog::query()
            ->where('entity_type', SubscriptionInvoice::class)
            ->where('entity_id', $invoice->id)
            ->latest('created_at')
            ->limit(50)
            ->get();

        return [
            'invoice' => [
                'id' => $invoice->id,
                'number' => $invoice->number,
                'type' => $invoice->type,
                'status' => $invoice->status,
                'billing_cycle' => $invoice->billing_cycle,
                'period_start' => $invoice->period_start,
                'period_end' => $invoice->period_end,
                'issued_at' => $invoice->issued_at,
                'due_at' => $invoice->due_at,
                'paid_at' => $invoice->paid_at,
                'cancelled_at' => $invoice->cancelled_at,
                'cancel_reason' => $invoice->cancel_reason,
                'currency' => $invoice->currency,
                'subtotal' => (float) $invoice->subtotal,
                'discount_amount' => (float) $invoice->discount_amount,
                'proration_credit' => (float) $invoice->proration_credit,
                'amount' => (float) $invoice->amount,
                'tax_amount' => (float) $invoice->tax_amount,
                'total' => (float) $invoice->total,
                'amount_paid' => (float) $invoice->amount_paid,
                'balance_due' => (float) $invoice->balance_due,
                'notes' => $invoice->notes,
                'terms' => $invoice->terms,
                'created_by' => $invoice->creator ? [
                    'id' => $invoice->creator->id,
                    'name' => $invoice->creator->name,
                    'email' => $invoice->creator->email,
                ] : null,
            ],
            'issuer' => $issuer,
            'bill_to' => $billTo,
            'subscription' => $invoice->subscription ? [
                'id' => $invoice->subscription->id,
                'status' => $invoice->subscription->status,
                'billing_cycle' => $invoice->subscription->billing_cycle,
                'plan_name' => $invoice->subscription->plan?->name ?? $invoice->plan?->name,
                'starts_at' => $invoice->subscription->starts_at,
                'ends_at' => $invoice->subscription->ends_at,
            ] : null,
            'items' => $invoice->items->isNotEmpty()
                ? $invoice->items->map(fn (SubscriptionInvoiceItem $item) => [
                    'id' => $item->id,
                    'description' => $item->description,
                    'item_type' => $item->item_type,
                    'quantity' => (float) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'amount' => (float) $item->amount,
                    'meta' => $item->meta,
                ])->values()->all()
                : ($invoice->line_items ?? []),
            'payments' => $invoice->payments->map(fn ($payment) => [
                'id' => $payment->id,
                'reference' => $payment->reference,
                'amount' => (float) $payment->amount,
                'refunded_amount' => (float) $payment->refunded_amount,
                'currency' => $payment->currency,
                'method' => $payment->method,
                'gateway' => $payment->gateway,
                'gateway_reference' => $payment->gateway_reference,
                'transaction_uuid' => $payment->transaction_uuid,
                'status' => $payment->status,
                'paid_at' => $payment->paid_at,
                'payment_date' => $payment->payment_date,
                'notes' => $payment->notes,
            ])->values()->all(),
            'credit_notes' => $invoice->creditNotes->map(fn (CreditNote $cn) => [
                'id' => $cn->id,
                'number' => $cn->number,
                'amount' => (float) $cn->amount,
                'currency' => $cn->currency,
                'reason' => $cn->reason,
                'status' => $cn->status,
                'issued_at' => $cn->issued_at,
                'issued_by' => $cn->issuer ? [
                    'id' => $cn->issuer->id,
                    'name' => $cn->issuer->name,
                ] : null,
            ])->values()->all(),
            'audit_logs' => $auditLogs->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'description' => $log->description,
                'meta' => $log->meta,
                'created_at' => $log->created_at,
            ])->values()->all(),
        ];
    }

    public function resolveIssuerSnapshot(): array
    {
        $rows = PlatformSetting::query()
            ->whereIn('key', ['section_company', 'company_name', 'support_email', 'support_phone', 'brand_logo'])
            ->get()
            ->keyBy('key');

        $companySection = $rows->get('section_company')?->value;
        $companySection = is_array($companySection) ? $companySection : [];

        $logoSetting = $rows->get('brand_logo')?->value;
        $logoPath = is_array($logoSetting) ? ($logoSetting['path'] ?? null) : null;

        return [
            'name' => $companySection['name'] ?? $rows->get('company_name')?->value ?? 'GOSIKA INFOSYS PVT. LTD.',
            'legal_name' => $companySection['legal_name'] ?? 'Gosika Infosys Pvt. Ltd.',
            'email' => $companySection['email'] ?? $rows->get('support_email')?->value ?? 'support@gosika.com',
            'phone' => $companySection['phone'] ?? $rows->get('support_phone')?->value ?? '+977-1-4000000',
            'website' => $companySection['website'] ?? 'https://gosika.com',
            'address' => $companySection['address'] ?? 'Kathmandu, Nepal',
            'city' => $companySection['city'] ?? 'Kathmandu',
            'country' => $companySection['country'] ?? 'Nepal',
            'tax_number' => $companySection['tax_number'] ?? $companySection['pan_vat'] ?? null,
            'logo_url' => is_string($logoPath) ? Storage::disk('public')->url($logoPath) : null,
        ];
    }

    public function resolveBillToSnapshot(Tenant $tenant): array
    {
        return [
            'tenant_id' => $tenant->id,
            'tenant_name' => $tenant->name,
            'tenant_slug' => $tenant->slug,
            'name' => $tenant->billing_name ?: $tenant->name,
            'contact_name' => $tenant->owner_name,
            'email' => $tenant->billing_email ?: $tenant->owner_email,
            'phone' => $tenant->billing_phone ?: $tenant->phone,
            'address' => $tenant->billing_address ?: $tenant->address,
            'city' => $tenant->city,
            'country' => $tenant->country,
            'tax_number' => $tenant->tax_number,
        ];
    }

    private function resolvePaymentTermsDays(): int
    {
        $payments = PlatformSetting::query()->where('key', 'section_payments')->first()?->value;
        if (is_array($payments) && isset($payments['payment_terms_days'])) {
            return max(0, (int) $payments['payment_terms_days']);
        }

        $dueDays = PlatformSetting::query()->where('key', 'invoice_due_days')->first()?->value;

        return $dueDays !== null ? max(0, (int) $dueDays) : 7;
    }

    /**
     * @param list<array<string, mixed>> $itemsPayload
     */
    private function persistInvoiceItems(SubscriptionInvoice $invoice, array $itemsPayload): void
    {
        foreach ($itemsPayload as $index => $item) {
            SubscriptionInvoiceItem::query()->create([
                'subscription_invoice_id' => $invoice->id,
                'description' => (string) $item['description'],
                'item_type' => (string) ($item['item_type'] ?? 'plan'),
                'quantity' => (float) ($item['quantity'] ?? 1),
                'unit_price' => (float) ($item['unit_price'] ?? 0),
                'amount' => (float) ($item['amount'] ?? 0),
                'meta' => $item['meta'] ?? null,
                'sort_order' => $index,
            ]);
        }
    }
}
