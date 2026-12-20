<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\BusinessType;
use App\Models\Order;
use App\Models\RestaurantSetting;
use App\Models\Subscription;
use App\Models\SubscriptionInvoice;
use App\Models\Tenant;
use App\Models\TenantBusinessProfile;
use App\Models\TenantModule;
use App\Models\User;
use App\Services\BusinessModuleService;
use App\Services\PlanEntitlementService;
use App\Services\TenantProvisioningService;
use App\Support\ApiResponse;
use App\Support\Presenters;
use App\Support\AuditLogger;
use App\Support\PlanFeatureCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PlatformRestaurantController extends Controller
{
    public function __construct(
        private readonly TenantProvisioningService $provisioning,
        private readonly PlanEntitlementService $entitlements,
        private readonly BusinessModuleService $businessModules,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Tenant::query()
            ->with(['activeSubscription.plan'])
            ->withCount(['branches', 'users as staff_count']);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('owner_name', 'like', "%{$search}%")
                ->orWhere('owner_email', 'like', "%{$search}%")
                ->orWhere('city', 'like', "%{$search}%"));
        }

        if ($status = $request->string('status')->trim()->value()) {
            if ($status === 'trial') {
                $query->whereHas('subscriptions', fn ($q) => $q->where('status', 'trialing'));
            } else {
                $query->where('status', $status);
            }
        }

        if ($planId = $request->integer('plan_id')) {
            $query->whereHas('subscriptions', fn ($q) => $q->where('subscription_plan_id', $planId)->whereIn('status', ['active', 'trialing']));
        }

        if ($businessTypeCode = $request->string('business_type')->trim()->value()) {
            $matchingTenantIds = TenantBusinessProfile::query()
                ->withoutGlobalScope('tenant')
                ->where('is_primary', true)
                ->whereHas('businessType', fn ($q) => $q->where('code', $businessTypeCode))
                ->pluck('tenant_id')
                ->all();

            if ($businessTypeCode === 'restaurant') {
                $tenantsWithAnyProfile = TenantBusinessProfile::query()
                    ->withoutGlobalScope('tenant')
                    ->where('is_primary', true)
                    ->pluck('tenant_id')
                    ->all();

                $query->where(function ($q) use ($matchingTenantIds, $tenantsWithAnyProfile) {
                    $q->whereIn('id', $matchingTenantIds)
                        ->orWhereNotIn('id', $tenantsWithAnyProfile);
                });
            } else {
                $query->whereIn('id', $matchingTenantIds ?: [-1]);
            }
        }

        $sortBy = in_array($request->string('sort_by')->value(), ['name', 'status', 'created_at'], true)
            ? $request->string('sort_by')->value()
            : 'created_at';
        $sortDir = $request->string('sort_dir')->value() === 'asc' ? 'asc' : 'desc';

        $paginator = $query->orderBy($sortBy, $sortDir)
            ->paginate(min(100, max(1, $request->integer('per_page', 15))));

        $paginator->getCollection()->transform(fn (Tenant $tenant) => $this->presentRestaurant($tenant));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'owner_name' => ['required', 'string', 'max:120'],
            'owner_email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:32'],
            'city' => ['nullable', 'string', 'max:80'],
            'plan_id' => ['required', 'exists:subscription_plans,id'],
            'trial_days' => ['nullable', 'integer', 'min:0', 'max:90'],
            'business_type_code' => ['nullable', 'string', Rule::exists('business_types', 'code')],
        ]);

        $result = $this->provisioning->provision($validated);
        $tenant = $result['tenant']->load(['activeSubscription.plan'])->loadCount(['branches', 'users as staff_count']);

        $categoryCode = $validated['business_type_code'] ?? 'restaurant';
        $businessType = BusinessType::query()->where('code', $categoryCode)->first();
        if ($businessType) {
            $this->businessModules->setPrimaryBusinessType($tenant, $businessType, [
                'legal_name' => $tenant->name,
                'onboarding_completed_at' => now(),
            ], $request->user());
        }

        AuditLogger::log('tenant.created', "Registered business {$tenant->name}", $tenant, [
            'plan_id' => $validated['plan_id'],
            'business_type' => $categoryCode,
        ], $request);

        return ApiResponse::created($this->presentRestaurant($tenant), 'Business workspace created.');
    }

    public function show(int $id): JsonResponse
    {
        $tenant = Tenant::query()
            ->with(['activeSubscription.plan.features', 'subscriptions.plan'])
            ->withCount(['branches', 'users as staff_count'])
            ->findOrFail($id);

        $branches = Branch::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenant->id)->get();
        $subscription = $tenant->subscriptions()->with('plan.features')->latest('starts_at')->first();
        $plan = $subscription?->plan;

        $invoices = SubscriptionInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->latest('issued_at')
            ->limit(15)
            ->get()
            ->map(fn (SubscriptionInvoice $inv) => [
                'id' => $inv->id,
                'number' => $inv->number,
                'amount' => (float) $inv->total,
                'currency' => $inv->currency,
                'status' => $inv->status,
                'issued_at' => $inv->issued_at?->toIso8601String(),
                'paid_at' => $inv->paid_at?->toIso8601String(),
            ]);

        $recentOrders = Order::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->with(['branch:id,name', 'table:id,number,name'])
            ->latest('created_at')
            ->limit(10)
            ->get()
            ->map(fn (Order $o) => [
                'id' => $o->id,
                'order_number' => $o->number,
                'branch_id' => $o->branch_id,
                'branch' => $o->branch ? ['id' => $o->branch->id, 'name' => $o->branch->name] : null,
                'table' => $o->table ? ['id' => $o->table->id, 'number' => $o->table->number, 'name' => $o->table->name] : null,
                'type' => $o->type,
                'status' => $o->status,
                'payment_status' => $o->payment_status,
                'total' => (float) $o->total,
                'paid_amount' => (float) $o->paid_amount,
                'created_at' => $o->created_at?->toIso8601String(),
                'updated_at' => $o->updated_at?->toIso8601String(),
            ]);

        return ApiResponse::success([
            'restaurant' => $this->presentRestaurant($tenant),
            'branches' => $branches->map(fn (Branch $b) => [
                'id' => $b->id,
                'tenant_id' => $b->tenant_id,
                'name' => $b->name,
                'code' => $b->code,
                'phone' => $b->phone,
                'email' => $b->email,
                'address' => $b->address,
                'city' => $b->city,
                'is_active' => (bool) $b->is_active,
                'created_at' => $b->created_at?->toIso8601String(),
            ]),
            'subscription' => $subscription ? $this->presentSubscription($subscription) : null,
            'feature_access' => $this->entitlements->featureAccess($tenant),
            'subscription_history' => $tenant->subscriptions->map(fn (Subscription $s) => $this->presentSubscription($s)),
            'invoices' => $invoices,
            'usage' => [
                'branches' => ['used' => $branches->count(), 'limit' => $plan?->max_branches],
                'staff' => ['used' => (int) $tenant->staff_count, 'limit' => $plan?->max_staff],
                'orders_this_month' => Order::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenant->id)->where('created_at', '>=', now()->startOfMonth())->count(),
                'revenue_this_month' => (float) Order::query()->withoutGlobalScope('tenant')->where('tenant_id', $tenant->id)->where('status', 'completed')->where('created_at', '>=', now()->startOfMonth())->sum('total'),
            ],
            'recent_orders' => $recentOrders,
        ]);
    }

    public function updateFeatureAccess(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'overrides' => ['required', 'array'],
            'overrides.*' => ['boolean'],
        ]);
        $unknownFeatures = array_diff(array_keys($validated['overrides']), PlanFeatureCatalog::keys());
        if ($unknownFeatures !== []) {
            throw ValidationException::withMessages([
                'overrides' => ['One or more feature keys are not supported.'],
            ]);
        }

        $tenant = Tenant::query()->findOrFail($id);
        $settings = is_array($tenant->settings) ? $tenant->settings : [];
        $settings['feature_overrides'] = collect($validated['overrides'])
            ->map(fn ($enabled) => (bool) $enabled)
            ->all();
        $tenant->update(['settings' => $settings]);

        AuditLogger::log(
            'tenant.features_updated',
            "Updated feature access for {$tenant->name}",
            $tenant,
            ['overrides' => $settings['feature_overrides']],
            $request,
        );

        return ApiResponse::success(
            $this->entitlements->featureAccess($tenant->fresh()),
            'Restaurant feature access updated.',
        );
    }

    public function uploadLogo(Request $request, int $id): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail($id);
        $validated = $request->validate([
            'file' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif', 'max:4096'],
        ]);

        $file = $validated['file'];
        $extension = $file->extension();
        if (! $extension || ! in_array(strtolower($extension), ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
            return ApiResponse::error('Unsupported image type.', 422, [
                'file' => ['Upload a JPEG, PNG, WebP or GIF image.'],
            ]);
        }

        $path = $file->storeAs(
            "tenants/{$tenant->id}/logos",
            Str::uuid()->toString().'.'.strtolower($extension),
            'public',
        );

        return ApiResponse::created([
            'path' => $path,
            'url' => Storage::disk('public')->url($path),
        ], 'Image uploaded.');
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail($id);
        $owner = $tenant->users()
            ->whereHas('roles', fn ($query) => $query->where('slug', 'owner'))
            ->first();
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'owner_name' => ['sometimes', 'string', 'max:120'],
            'owner_email' => ['sometimes', 'email', Rule::unique('users', 'email')->ignore($owner?->id)],
            'phone' => ['nullable', 'string', 'max:32'],
            'city' => ['nullable', 'string', 'max:80'],
            'logo_url' => [
                'sometimes',
                'nullable',
                'string',
                'max:500',
                function ($attribute, $value, $fail) use ($id): void {
                    if ($value === null || $value === '') {
                        return;
                    }

                    $normalized = Presenters::normalizeMediaPath($value);
                    $isRestaurantUpload = $normalized !== null
                        && str_starts_with($normalized, "tenants/{$id}/logos/")
                        && ! str_contains($normalized, '..');
                    $isHostedImage = filter_var($value, FILTER_VALIDATE_URL) !== false
                        && in_array(parse_url($value, PHP_URL_SCHEME), ['http', 'https'], true);

                    if (! $isRestaurantUpload && ! $isHostedImage) {
                        $fail('The restaurant logo must be an uploaded image for this restaurant or an HTTP(S) image URL.');
                    }
                },
            ],
            'status' => ['sometimes', 'in:pending,active,suspended,cancelled'],
        ]);

        DB::transaction(function () use ($tenant, $owner, $validated): void {
            $tenantUpdates = $validated;
            unset($tenantUpdates['logo_url']);
            if (array_key_exists('logo_url', $validated)) {
                $logoPath = Presenters::normalizeMediaPath($validated['logo_url']);
                $tenantUpdates['logo_path'] = $logoPath;
                RestaurantSetting::query()->withoutGlobalScope('tenant')->updateOrCreate(
                    ['tenant_id' => $tenant->id, 'branch_id' => null, 'key' => 'logo_url'],
                    ['group' => 'general', 'value' => $logoPath],
                );
            }

            $tenant->update($tenantUpdates);

            if ($owner) {
                $ownerUpdates = [];
                foreach ([
                    'owner_name' => 'name',
                    'owner_email' => 'email',
                    'phone' => 'phone',
                ] as $tenantField => $userField) {
                    if (array_key_exists($tenantField, $validated)) {
                        $ownerUpdates[$userField] = $validated[$tenantField];
                    }
                }

                if ($ownerUpdates !== []) {
                    $owner->update($ownerUpdates);
                }
            }
        });

        AuditLogger::log('tenant.updated', "Updated restaurant {$tenant->name}", $tenant, $validated, $request);

        return ApiResponse::success($this->presentRestaurant($tenant->load(['activeSubscription.plan'])->loadCount(['branches', 'users as staff_count'])));
    }

    public function approve(Request $request, int $id): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail($id);
        $tenant->update([
            'status' => 'active',
            'approved_at' => now(),
            'suspended_at' => null,
            'suspension_reason' => null,
        ]);

        AuditLogger::log('tenant.approved', "Approved restaurant {$tenant->name}", $tenant, [], $request);

        return ApiResponse::success($this->presentRestaurant($tenant->load(['activeSubscription.plan'])->loadCount(['branches', 'users as staff_count'])), 'Restaurant approved.');
    }

    public function suspend(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate(['reason' => ['required', 'string', 'max:255']]);
        $tenant = Tenant::query()->findOrFail($id);
        $tenant->update([
            'status' => 'suspended',
            'suspended_at' => now(),
            'suspension_reason' => $validated['reason'],
        ]);

        AuditLogger::log('tenant.suspended', "Suspended restaurant {$tenant->name}", $tenant, ['reason' => $validated['reason']], $request);

        return ApiResponse::success($this->presentRestaurant($tenant->load(['activeSubscription.plan'])->loadCount(['branches', 'users as staff_count'])), 'Restaurant suspended.');
    }

    public function impersonate(Request $request, int $id): JsonResponse
    {
        $tenant = Tenant::query()->findOrFail($id);
        $owner = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->whereHas('roles', fn ($q) => $q->where('slug', 'owner'))
            ->first()
            ?? User::query()->where('tenant_id', $tenant->id)->where('is_active', true)->first();

        if (! $owner) {
            return ApiResponse::error('No active user found to impersonate for this restaurant.', 422);
        }

        $expiresAt = now()->addMinutes(30);
        $token = $owner->createToken('platform-impersonation', ['*'], $expiresAt)->plainTextToken;

        AuditLogger::log(
            'impersonation.started',
            "Platform admin {$request->user()->email} impersonated {$tenant->name} ({$owner->email})",
            $tenant,
            ['impersonated_user_id' => $owner->id, 'expires_at' => $expiresAt->toIso8601String()],
            $request,
        );

        return ApiResponse::success([
            'token' => $token,
            'expires_at' => $expiresAt->toIso8601String(),
            'message' => "Time-limited support session started for {$tenant->name}. Expires in 30 minutes.",
        ]);
    }

    private function presentRestaurant(Tenant $tenant): array
    {
        $sub = $tenant->activeSubscription;
        $primaryProfile = TenantBusinessProfile::query()
            ->withoutGlobalScope('tenant')
            ->with('businessType')
            ->where('tenant_id', $tenant->id)
            ->where('is_primary', true)
            ->first();

        $enabledModulesCount = TenantModule::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'enabled')
            ->count();

        return [
            'id' => $tenant->id,
            'uuid' => $tenant->uuid,
            'name' => $tenant->name,
            'slug' => $tenant->slug,
            'business_type_code' => $primaryProfile?->businessType?->code ?? 'restaurant',
            'business_type_name' => $primaryProfile?->businessType?->name ?? 'Restaurant & Cafe',
            'enabled_modules_count' => $enabledModulesCount > 0 ? $enabledModulesCount : count($this->businessModules->enabledModuleKeys($tenant)),
            'owner_name' => $tenant->owner_name,
            'owner_email' => $tenant->owner_email,
            'phone' => $tenant->phone,
            'address' => $tenant->address,
            'city' => $tenant->city,
            'country' => $tenant->country,
            'logo_url' => Presenters::mediaUrl($tenant->logo_path),
            'currency' => $tenant->currency,
            'timezone' => $tenant->timezone,
            'status' => $tenant->status,
            'branches_count' => (int) ($tenant->branches_count ?? 0),
            'staff_count' => (int) ($tenant->staff_count ?? 0),
            'plan_name' => $sub?->plan?->name,
            'subscription' => $sub ? $this->presentSubscription($sub) : null,
            'created_at' => $tenant->created_at?->toIso8601String(),
        ];
    }

    private function presentSubscription(Subscription $sub): array
    {
        return [
            'id' => $sub->id,
            'tenant_id' => $sub->tenant_id,
            'plan' => $sub->plan ? [
                'id' => $sub->plan->id,
                'name' => $sub->plan->name,
                'slug' => $sub->plan->slug,
                'description' => $sub->plan->description,
                'monthly_price' => (float) $sub->plan->monthly_price,
                'annual_price' => (float) $sub->plan->annual_price,
                'trial_days' => (int) $sub->plan->trial_days,
                'max_branches' => $sub->plan->max_branches,
                'max_staff' => $sub->plan->max_staff,
                'features' => $sub->plan->relationLoaded('features') ? $sub->plan->features : [],
                'is_active' => (bool) $sub->plan->is_active,
                'sort_order' => (int) $sub->plan->sort_order,
            ] : null,
            'status' => $sub->status,
            'billing_cycle' => $sub->billing_cycle,
            'starts_at' => $sub->starts_at?->toIso8601String(),
            'ends_at' => $sub->ends_at?->toIso8601String(),
            'trial_ends_at' => $sub->trial_ends_at?->toIso8601String(),
            'cancelled_at' => $sub->cancelled_at?->toIso8601String(),
            'amount' => (float) $sub->amount,
            'currency' => $sub->currency,
        ];
    }
}
