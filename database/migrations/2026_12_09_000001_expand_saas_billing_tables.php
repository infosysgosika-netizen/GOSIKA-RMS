<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->string('billing_name', 150)->nullable()->after('owner_email');
            $table->string('billing_email', 254)->nullable()->after('billing_name');
            $table->string('billing_phone', 32)->nullable()->after('billing_email');
            $table->string('billing_address', 255)->nullable()->after('billing_phone');
            $table->string('tax_number', 64)->nullable()->after('billing_address');
        });

        Schema::table('subscription_plans', function (Blueprint $table) {
            $table->boolean('is_visible')->default(true)->after('is_active');
            $table->boolean('is_archived')->default(false)->after('is_visible');
            $table->decimal('promo_monthly_price', 12, 2)->nullable()->after('annual_price');
            $table->decimal('promo_annual_price', 12, 2)->nullable()->after('promo_monthly_price');
            $table->string('promo_label', 80)->nullable()->after('promo_annual_price');
            $table->boolean('allow_trial')->default(true)->after('trial_days');
            $table->string('upgrade_policy', 32)->default('prorate')->after('sort_order');
            $table->string('downgrade_policy', 32)->default('end_of_period')->after('upgrade_policy');
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->timestamp('grace_ends_at')->nullable()->after('trial_ends_at');
            $table->timestamp('past_due_at')->nullable()->after('grace_ends_at');
            $table->timestamp('expired_at')->nullable()->after('past_due_at');
            $table->timestamp('suspended_at')->nullable()->after('expired_at');
            $table->foreignId('pending_plan_id')->nullable()->after('auto_renew')->constrained('subscription_plans')->nullOnDelete();
            $table->string('pending_billing_cycle', 12)->nullable()->after('pending_plan_id');
            $table->timestamp('pending_effective_at')->nullable()->after('pending_billing_cycle');
            $table->timestamp('last_renewed_at')->nullable()->after('pending_effective_at');
        });

        Schema::table('subscription_invoices', function (Blueprint $table) {
            $table->string('type', 32)->default('subscription')->after('number');
            $table->foreignId('subscription_plan_id')->nullable()->after('subscription_id')->constrained('subscription_plans')->nullOnDelete();
            $table->string('billing_cycle', 12)->nullable()->after('subscription_plan_id');
            $table->timestamp('period_start')->nullable()->after('billing_cycle');
            $table->timestamp('period_end')->nullable()->after('period_start');
            $table->decimal('subtotal', 12, 2)->default(0)->after('period_end');
            $table->decimal('discount_amount', 12, 2)->default(0)->after('subtotal');
            $table->decimal('proration_credit', 12, 2)->default(0)->after('discount_amount');
            $table->decimal('amount_paid', 12, 2)->default(0)->after('total');
            $table->decimal('balance_due', 12, 2)->default(0)->after('amount_paid');
            $table->text('notes')->nullable()->after('line_items');
            $table->text('terms')->nullable()->after('notes');
            $table->json('metadata')->nullable()->after('terms');
            $table->foreignId('created_by')->nullable()->after('metadata')->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable()->after('paid_at');
            $table->string('cancel_reason', 255)->nullable()->after('cancelled_at');
            $table->string('unique_renewal_key', 120)->nullable()->unique()->after('cancel_reason');
        });

        DB::table('subscription_invoices')->update([
            'subtotal' => DB::raw('amount'),
            'amount_paid' => DB::raw("CASE WHEN status = 'paid' THEN total ELSE 0 END"),
            'balance_due' => DB::raw("CASE WHEN status = 'paid' THEN 0 ELSE total END"),
        ]);

        Schema::table('platform_payments', function (Blueprint $table) {
            $table->string('transaction_uuid', 100)->nullable()->index()->after('gateway_reference');
            $table->timestamp('payment_date')->nullable()->after('paid_at');
            $table->text('notes')->nullable()->after('verified_by');
            $table->string('proof_path', 500)->nullable()->after('notes');
            $table->foreignId('recorded_by')->nullable()->after('proof_path')->constrained('users')->nullOnDelete();
            $table->decimal('refunded_amount', 12, 2)->default(0)->after('recorded_by');
            $table->string('failure_reason', 500)->nullable()->after('refunded_amount');
        });

        Schema::create('subscription_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subscription_id')->constrained()->cascadeOnDelete();
            $table->foreignId('from_plan_id')->nullable()->constrained('subscription_plans')->nullOnDelete();
            $table->foreignId('to_plan_id')->constrained('subscription_plans');
            $table->string('change_type', 32);
            $table->string('billing_cycle', 12);
            $table->decimal('previous_amount', 12, 2)->nullable();
            $table->decimal('new_amount', 12, 2);
            $table->string('currency', 8)->default('NPR');
            $table->timestamp('effective_at');
            $table->timestamp('period_start')->nullable();
            $table->timestamp('period_end')->nullable();
            $table->foreignId('subscription_invoice_id')->nullable()->constrained('subscription_invoices')->nullOnDelete();
            $table->foreignId('platform_payment_id')->nullable()->constrained('platform_payments')->nullOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('reason', 255)->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'effective_at']);
        });

        Schema::create('subscription_change_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subscription_id')->constrained()->cascadeOnDelete();
            $table->foreignId('from_plan_id')->constrained('subscription_plans');
            $table->foreignId('to_plan_id')->constrained('subscription_plans');
            $table->string('from_billing_cycle', 12);
            $table->string('to_billing_cycle', 12);
            $table->string('change_type', 32);
            $table->string('status', 24)->default('scheduled');
            $table->timestamp('effective_at');
            $table->decimal('proration_credit', 12, 2)->default(0);
            $table->decimal('payable_amount', 12, 2)->default(0);
            $table->foreignId('subscription_invoice_id')->nullable()->constrained('subscription_invoices')->nullOnDelete();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('applied_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->string('reason', 255)->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['subscription_id', 'status']);
        });

        Schema::create('subscription_invoice_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subscription_invoice_id')->constrained('subscription_invoices')->cascadeOnDelete();
            $table->string('description', 255);
            $table->string('item_type', 24)->default('plan');
            $table->decimal('quantity', 10, 2)->default(1);
            $table->decimal('unit_price', 12, 2);
            $table->decimal('amount', 12, 2);
            $table->json('meta')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('invoice_sequences', function (Blueprint $table) {
            $table->id();
            $table->string('prefix', 24);
            $table->unsignedSmallInteger('year');
            $table->unsignedInteger('last_number')->default(0);
            $table->timestamps();

            $table->unique(['prefix', 'year']);
        });

        Schema::create('credit_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subscription_invoice_id')->constrained('subscription_invoices')->cascadeOnDelete();
            $table->string('number', 64)->unique();
            $table->decimal('amount', 12, 2);
            $table->string('currency', 8)->default('NPR');
            $table->string('reason', 255);
            $table->string('status', 24)->default('issued');
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('issued_at');
            $table->json('meta')->nullable();
            $table->timestamps();
        });

        Schema::create('billing_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subscription_id')->nullable()->constrained('subscriptions')->nullOnDelete();
            $table->foreignId('subscription_invoice_id')->nullable()->constrained('subscription_invoices')->nullOnDelete();
            $table->string('type', 48);
            $table->string('recipient', 254);
            $table->string('status', 24)->default('queued');
            $table->string('event_key', 191)->unique();
            $table->timestamp('sent_at')->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('billing_notifications');
        Schema::dropIfExists('credit_notes');
        Schema::dropIfExists('invoice_sequences');
        Schema::dropIfExists('subscription_invoice_items');
        Schema::dropIfExists('subscription_change_requests');
        Schema::dropIfExists('subscription_histories');

        Schema::table('platform_payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('recorded_by');
            $table->dropIndex(['transaction_uuid']);
            $table->dropColumn([
                'transaction_uuid',
                'payment_date',
                'notes',
                'proof_path',
                'refunded_amount',
                'failure_reason',
            ]);
        });

        Schema::table('subscription_invoices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('subscription_plan_id');
            $table->dropConstrainedForeignId('created_by');
            $table->dropUnique(['unique_renewal_key']);
            $table->dropColumn([
                'type',
                'billing_cycle',
                'period_start',
                'period_end',
                'subtotal',
                'discount_amount',
                'proration_credit',
                'amount_paid',
                'balance_due',
                'notes',
                'terms',
                'metadata',
                'cancelled_at',
                'cancel_reason',
                'unique_renewal_key',
            ]);
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('pending_plan_id');
            $table->dropColumn([
                'grace_ends_at',
                'past_due_at',
                'expired_at',
                'suspended_at',
                'pending_billing_cycle',
                'pending_effective_at',
                'last_renewed_at',
            ]);
        });

        Schema::table('subscription_plans', function (Blueprint $table) {
            $table->dropColumn([
                'is_visible',
                'is_archived',
                'promo_monthly_price',
                'promo_annual_price',
                'promo_label',
                'allow_trial',
                'upgrade_policy',
                'downgrade_policy',
            ]);
        });

        Schema::table('tenants', function (Blueprint $table) {
            $table->dropColumn([
                'billing_name',
                'billing_email',
                'billing_phone',
                'billing_address',
                'tax_number',
            ]);
        });
    }
};
