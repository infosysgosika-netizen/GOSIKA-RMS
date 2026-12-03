<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use App\Support\ApiResponse;
use App\Support\Presenters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $query = Customer::query()->where('tenant_id', $tenantId);

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('phone', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%"));
        }

        $paginator = $query->orderByDesc('total_spent')->orderBy('name')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (Customer $c) => Presenters::customer($c));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $customer = Customer::query()->create(array_merge($validated, ['tenant_id' => $tenantId]));

        return ApiResponse::created(Presenters::customer($customer));
    }

    public function show(int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $customer = Customer::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $orders = $customer->orders()
            ->with(['branch:id,name', 'table:id,number,name'])
            ->latest('created_at')
            ->limit(20)
            ->get()
            ->map(fn (Order $o) => Presenters::order($o));

        return ApiResponse::success([
            'customer' => Presenters::customer($customer),
            'orders' => $orders,
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $customer = Customer::query()->where('tenant_id', $tenantId)->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $customer->update($validated);

        return ApiResponse::success(Presenters::customer($customer->refresh()));
    }
}
