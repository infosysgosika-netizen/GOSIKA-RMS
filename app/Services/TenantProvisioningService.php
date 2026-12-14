<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Branch;
use App\Models\Permission;
use App\Models\RestaurantSetting;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionHistory;
use App\Models\SubscriptionInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Billing\BillingStatuses;
use App\Services\Billing\InvoiceNumberService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class TenantProvisioningService
{
    public function provision(array $data): array
    {
        return DB::transaction(function () use ($data) {
            $baseSlug = Str::slug($data['name']);
            $slug = $baseSlug;
            $suffix = 1;

            while (Tenant::withTrashed()->where('slug', $slug)->exists()) {
                $slug = "{$baseSlug}-{$suffix}";
                $suffix++;
            }

            $trialDays = max(0, (int) ($data['trial_days'] ?? 14));
            $trialEndsAt = $trialDays > 0 ? now()->addDays($trialDays) : null;

            $tenant = Tenant::query()->create([
                'name' => $data['name'],
                'slug' => $slug,
                'owner_name' => $data['owner_name'],
                'owner_email' => $data['owner_email'],
                'phone' => $data['phone'] ?? null,
                'city' => $data['city'] ?? null,
                'country' => $data['country'] ?? 'Nepal',
                'currency' => $data['currency'] ?? 'NPR',
                'timezone' => $data['timezone'] ?? 'Asia/Kathmandu',
                'status' => $data['status'] ?? 'active',
                'trial_ends_at' => $trialEndsAt,
                'approved_at' => now(),
                'settings' => ['tax_inclusive' => false],
            ]);

            $branch = Branch::query()->create([
                'tenant_id' => $tenant->id,
                'name' => "{$tenant->name} · Main",
                'code' => 'MAIN',
                'slug' => 'main',
                'phone' => $tenant->phone,
                'email' => $tenant->owner_email,
                'city' => $tenant->city,
                'country' => $tenant->country,
                'is_active' => true,
            ]);

            $roles = $this->seedDefaultRoles($tenant);

            $owner = User::query()->create([
                'tenant_id' => $tenant->id,
                'name' => $data['owner_name'],
                'email' => $data['owner_email'],
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make(Str::random(64)),
                'is_active' => true,
                'password_setup_required' => true,
            ]);

            $owner->roles()->syncWithoutDetaching([$roles['owner']->id => ['tenant_id' => $tenant->id]]);
            $owner->branches()->syncWithoutDetaching([$branch->id => ['tenant_id' => $tenant->id]]);
            $branch->update(['manager_id' => $owner->id]);

            $plan = SubscriptionPlan::query()->findOrFail($data['plan_id']);
            $cycle = $data['billing_cycle'] ?? 'monthly';
            $amount = $cycle === 'annual' ? $plan->annual_price : $plan->monthly_price;

            $subscription = Subscription::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_plan_id' => $plan->id,
                'status' => $trialDays > 0 ? 'trialing' : 'active',
                'billing_cycle' => $cycle,
                'starts_at' => now(),
                'ends_at' => $trialDays > 0 ? now()->addDays($trialDays) : ($cycle === 'annual' ? now()->addYear() : now()->addMonth()),
                'trial_ends_at' => $trialEndsAt,
                'amount' => $amount,
                'currency' => $tenant->currency,
                'auto_renew' => true,
            ]);

            $initialInvoice = null;
            if ($trialDays === 0 && (float) $amount > 0) {
                $initialInvoice = SubscriptionInvoice::query()->create([
                    'tenant_id' => $tenant->id,
                    'subscription_id' => $subscription->id,
                    'subscription_plan_id' => $plan->id,
                    'number' => app(InvoiceNumberService::class)->generate(),
                    'type' => 'subscription',
                    'billing_cycle' => $cycle,
                    'period_start' => $subscription->starts_at,
                    'period_end' => $subscription->ends_at,
                    'subtotal' => $amount,
                    'discount_amount' => 0,
                    'proration_credit' => 0,
                    'amount' => $amount,
                    'tax_amount' => 0,
                    'total' => $amount,
                    'amount_paid' => 0,
                    'balance_due' => $amount,
                    'currency' => $tenant->currency,
                    'status' => BillingStatuses::INVOICE_UNPAID,
                    'issued_at' => now(),
                    'due_at' => now()->addDays(7),
                    'line_items' => [['description' => "{$plan->name} plan — {$cycle}", 'amount' => (float) $amount]],
                ]);
            }

            SubscriptionHistory::query()->create([
                'tenant_id' => $tenant->id,
                'subscription_id' => $subscription->id,
                'from_plan_id' => null,
                'to_plan_id' => $plan->id,
                'change_type' => 'initial',
                'billing_cycle' => $cycle,
                'previous_amount' => null,
                'new_amount' => $amount,
                'currency' => $tenant->currency,
                'effective_at' => $subscription->starts_at,
                'period_start' => $subscription->starts_at,
                'period_end' => $subscription->ends_at,
                'subscription_invoice_id' => $initialInvoice?->id,
                'reason' => $trialDays > 0 ? "Initial {$trialDays}-day trial provisioned" : 'Initial subscription provisioned',
            ]);

            $this->seedDefaultSettings($tenant);

            DB::afterCommit(function () use ($owner, $tenant): void {
                $token = Password::broker()->createToken($owner);
                $query = http_build_query(['token' => $token, 'email' => $owner->email]);
                $url = url('/reset-password?'.$query);

                app(TransactionalEmailService::class)->queue(
                    'owner_setup',
                    $owner->email,
                    ['owner_name' => $owner->name, 'restaurant_name' => $tenant->name],
                    $url,
                );
            });

            return [
                'tenant' => $tenant,
                'owner' => $owner,
                'branch' => $branch,
                'subscription' => $subscription,
            ];
        });
    }

    public function seedDefaultRoles(Tenant $tenant): array
    {
        $allKeys = Permission::query()->pluck('key')->all();
        $definitions = [
            'owner' => ['Owner', 'Full access to the restaurant workspace.', $allKeys],
            'admin' => ['Administrator', 'Operational administration across all modules.', array_values(array_diff($allKeys, ['audit.view']))],
            'manager' => ['Branch Manager', 'Day-to-day operations and reporting.', ['dashboard.view', 'branches.view', 'staff.view', 'roles.view', 'products.view', 'products.manage', 'categories.view', 'categories.manage', 'tables.view', 'tables.manage', 'orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'orders.discount', 'kitchen.view', 'customers.view', 'customers.manage', 'inventory.view', 'inventory.manage', 'suppliers.view', 'suppliers.manage', 'purchase-orders.view', 'purchase-orders.manage', 'payments.view', 'payments.process', 'payments.refund', 'shifts.view', 'shifts.manage', 'reports.view', 'reports.export', 'reports.financial', 'settings.view']],
            'cashier' => ['Cashier', 'Front desk billing and payment handling.', ['dashboard.view', 'orders.view', 'orders.create', 'orders.update', 'orders.cancel', 'products.view', 'categories.view', 'tables.view', 'customers.view', 'customers.manage', 'payments.view', 'payments.process', 'shifts.view', 'shifts.manage', 'kitchen.view']],
            'waiter' => ['Waiter', 'Table service and order taking.', ['dashboard.view', 'orders.view', 'orders.create', 'orders.update', 'products.view', 'categories.view', 'tables.view', 'customers.view', 'kitchen.view']],
            'kitchen' => ['Kitchen Staff', 'Kitchen display and ticket preparation.', ['dashboard.view', 'orders.view', 'kitchen.view', 'kitchen.manage']],
            'inventory' => ['Inventory Manager', 'Ingredients, suppliers, and purchase orders.', ['dashboard.view', 'inventory.view', 'inventory.manage', 'suppliers.view', 'suppliers.manage', 'purchase-orders.view', 'purchase-orders.manage', 'reports.view']],
            'accountant' => ['Accountant', 'Payments, shifts, and financial reporting.', ['dashboard.view', 'orders.view', 'payments.view', 'shifts.view', 'reports.view', 'reports.export', 'reports.financial']],
        ];

        $result = [];

        foreach ($definitions as $slug => [$name, $description, $perms]) {
            $role = Role::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'slug' => $slug],
                ['name' => $name, 'description' => $description, 'is_system' => true],
            );
            $role->permissions()->sync(Permission::query()->whereIn('key', $perms)->pluck('id'));
            $result[$slug] = $role;
        }

        return $result;
    }

    private function seedDefaultSettings(Tenant $tenant): void
    {
        $defaults = [
            ['general', 'restaurant_name', $tenant->name],
            ['general', 'phone', $tenant->phone ?? ''],
            ['general', 'email', $tenant->owner_email],
            ['general', 'address', $tenant->address ?? ''],
            ['general', 'currency', $tenant->currency],
            ['general', 'timezone', $tenant->timezone],
            ['tax', 'tax_inclusive', false],
            ['tax', 'default_tax_rate', 13],
            ['tax', 'service_charge_percent', 0],
            ['receipt', 'header', $tenant->name],
            ['receipt', 'footer', 'Thank you for dining with us.'],
            ['receipt', 'show_logo', true],
            ['receipt', 'show_tax', true],
            ['receipt', 'paper_size', '80mm'],
            ['qr', 'enabled', true],
            ['qr', 'require_customer_phone', true],
            ['qr', 'payment_methods', ['cash', 'esewa', 'khalti', 'fonepay']],
            ['notifications', 'email', true],
            ['notifications', 'in_app', true],
            ['notifications', 'order_notifications', true],
            ['notifications', 'inventory_notifications', true],
        ];

        foreach ($defaults as [$group, $key, $value]) {
            RestaurantSetting::query()->updateOrCreate(
                ['tenant_id' => $tenant->id, 'branch_id' => null, 'key' => $key],
                ['group' => $group, 'value' => $value],
            );
        }
    }
}
