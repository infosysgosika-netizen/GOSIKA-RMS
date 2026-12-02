<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Models\OrderPayment;
use App\Models\Shift;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ShiftController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $paginator = Shift::query()
            ->with(['branch:id,name', 'cashier:id,name'])
            ->where('tenant_id', $tenantId)
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->latest('opened_at')
            ->paginate(min(100, max(1, $request->integer('per_page', 20))));

        $paginator->getCollection()->transform(fn (Shift $s) => $this->present($s));

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $branchId = (int) app('currentBranchId');

        $validated = $request->validate([
            'opening_float' => ['required', 'numeric', 'min:0'],
        ]);

        $existingOpen = Shift::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('status', 'open')
            ->exists();

        if ($existingOpen) {
            return ApiResponse::error('There is already an open shift on this branch. Close it before opening a new one.', 422);
        }

        $shift = Shift::query()->create([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'user_id' => $request->user()->id,
            'opening_float' => $validated['opening_float'],
            'cash_sales' => 0,
            'card_sales' => 0,
            'digital_sales' => 0,
            'status' => 'open',
            'opened_at' => now(),
        ]);

        return ApiResponse::created($this->present($shift->load(['branch:id,name', 'cashier:id,name'])));
    }

    public function close(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) app('currentTenantId');
        $shift = Shift::query()->where('tenant_id', $tenantId)->findOrFail($id);

        if ($shift->status === 'closed') {
            return ApiResponse::error('Shift is already closed.', 422);
        }

        $validated = $request->validate([
            'closing_count' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $payments = OrderPayment::query()
            ->where('tenant_id', $tenantId)
            ->where('shift_id', $shift->id)
            ->where('status', 'completed')
            ->get();

        $cashSales = (float) $payments->where('method', 'cash')->sum('amount');
        $cardSales = (float) $payments->where('method', 'card')->sum('amount');
        $digitalSales = (float) $payments->whereNotIn('method', ['cash', 'card'])->sum('amount');
        $expectedCash = round((float) $shift->opening_float + $cashSales, 2);
        $variance = round((float) $validated['closing_count'] - $expectedCash, 2);

        $shift->update([
            'cash_sales' => round($cashSales, 2),
            'card_sales' => round($cardSales, 2),
            'digital_sales' => round($digitalSales, 2),
            'expected_cash' => $expectedCash,
            'closing_count' => round((float) $validated['closing_count'], 2),
            'variance' => $variance,
            'status' => 'closed',
            'closed_at' => now(),
            'notes' => $validated['notes'] ?? null,
        ]);

        return ApiResponse::success($this->present($shift->refresh()->load(['branch:id,name', 'cashier:id,name'])), 'Shift closed.');
    }

    private function present(Shift $shift): array
    {
        $cash = (float) $shift->cash_sales;
        $card = (float) $shift->card_sales;
        $digital = (float) $shift->digital_sales;

        if ($shift->status === 'open') {
            $payments = OrderPayment::query()
                ->where('tenant_id', $shift->tenant_id)
                ->where('shift_id', $shift->id)
                ->where('status', 'completed')
                ->get();
            $cash = (float) $payments->where('method', 'cash')->sum('amount');
            $card = (float) $payments->where('method', 'card')->sum('amount');
            $digital = (float) $payments->whereNotIn('method', ['cash', 'card'])->sum('amount');
        }

        return [
            'id' => $shift->id,
            'shift_number' => 'SHF-'.str_pad((string) $shift->id, 4, '0', STR_PAD_LEFT),
            'branch' => $shift->branch ? ['id' => $shift->branch->id, 'name' => $shift->branch->name] : null,
            'cashier' => $shift->cashier ? ['id' => $shift->cashier->id, 'name' => $shift->cashier->name] : null,
            'opened_at' => $shift->opened_at?->toIso8601String(),
            'closed_at' => $shift->closed_at?->toIso8601String(),
            'opening_float' => (float) $shift->opening_float,
            'cash_sales' => round($cash, 2),
            'card_sales' => round($card, 2),
            'total_sales' => round($cash + $card + $digital, 2),
            'expected_closing' => round((float) ($shift->expected_cash ?? ((float) $shift->opening_float + $cash)), 2),
            'closing_count' => $shift->closing_count !== null ? (float) $shift->closing_count : null,
            'variance' => $shift->variance !== null ? (float) $shift->variance : null,
            'status' => $shift->status,
            'notes' => $shift->notes,
        ];
    }
}
