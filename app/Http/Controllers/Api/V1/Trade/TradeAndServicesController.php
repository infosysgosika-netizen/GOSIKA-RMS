<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Trade;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TradeAndServicesController extends Controller
{
    // --- Electronics & Appliances: Serial / IMEI Registry ---

    public function serials(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');

        $query = DB::table('stock_serial_numbers')
            ->join('products', 'products.id', '=', 'stock_serial_numbers.product_id')
            ->leftJoin('customers', 'customers.id', '=', 'stock_serial_numbers.customer_id')
            ->where('stock_serial_numbers.tenant_id', $tenantId)
            ->select(
                'stock_serial_numbers.*',
                'products.name as product_name',
                'products.sku as product_sku',
                'customers.name as customer_name',
            );

        if ($search !== '') {
            $query->where(fn ($q) => $q
                ->where('stock_serial_numbers.serial_number', 'like', "%{$search}%")
                ->orWhere('stock_serial_numbers.imei_1', 'like', "%{$search}%")
                ->orWhere('stock_serial_numbers.imei_2', 'like', "%{$search}%")
                ->orWhere('products.name', 'like', "%{$search}%"));
        }

        if ($status) {
            $query->where('stock_serial_numbers.status', $status);
        }

        return ApiResponse::success($query->orderByDesc('stock_serial_numbers.id')->paginate(40));
    }

    public function storeSerial(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('tenant_id', $tenantId)],
            'serial_number' => [
                'required',
                'string',
                'max:100',
                Rule::unique('stock_serial_numbers', 'serial_number')->where('tenant_id', $tenantId),
            ],
            'imei_1' => [
                'nullable',
                'string',
                'max:60',
                Rule::unique('stock_serial_numbers', 'imei_1')->where('tenant_id', $tenantId),
            ],
            'imei_2' => ['nullable', 'string', 'max:60'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'warranty_months' => ['nullable', 'integer', 'min:0', 'max:120'],
            'notes' => ['nullable', 'string'],
        ]);

        $id = DB::table('stock_serial_numbers')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $validated['product_id'],
            'supplier_id' => $validated['supplier_id'] ?? null,
            'serial_number' => trim($validated['serial_number']),
            'imei_1' => ! empty($validated['imei_1']) ? trim($validated['imei_1']) : null,
            'imei_2' => ! empty($validated['imei_2']) ? trim($validated['imei_2']) : null,
            'unit_cost' => $validated['unit_cost'] ?? 0,
            'warranty_months' => (int) ($validated['warranty_months'] ?? 0),
            'status' => 'in_stock',
            'notes' => $validated['notes'] ?? null,
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('stock_serial_numbers')->where('id', $id)->first(), 'Device registered.');
    }

    public function sellSerial(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'sales_document_id' => ['nullable', Rule::exists('sales_documents', 'id')->where('tenant_id', $tenantId)],
        ]);

        $device = DB::table('stock_serial_numbers')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (! $device) {
            return ApiResponse::error('Device not found.', 404);
        }

        if ($device->status !== 'in_stock') {
            throw ValidationException::withMessages([
                'status' => ["Device {$device->serial_number} cannot be sold (current status: {$device->status})."],
            ]);
        }

        $start = now()->toDateString();
        $end = $device->warranty_months > 0 ? now()->addMonths((int) $device->warranty_months)->toDateString() : null;

        DB::table('stock_serial_numbers')->where('id', $id)->update([
            'customer_id' => $validated['customer_id'] ?? null,
            'sales_document_id' => $validated['sales_document_id'] ?? null,
            'warranty_start_date' => $start,
            'warranty_end_date' => $end,
            'status' => 'sold',
            'updated_at' => now(),
        ]);

        return ApiResponse::success(DB::table('stock_serial_numbers')->where('id', $id)->first(), 'Device marked sold & warranty activated.');
    }

    // --- Electronics & Appliances: Repair / Installation Jobs ---

    public function repairJobs(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('service_repair_jobs')
            ->leftJoin('customers', 'customers.id', '=', 'service_repair_jobs.customer_id')
            ->leftJoin('users', 'users.id', '=', 'service_repair_jobs.assigned_user_id')
            ->where('service_repair_jobs.tenant_id', $tenantId)
            ->select('service_repair_jobs.*', 'customers.name as customer_name', 'users.name as technician_name')
            ->orderByDesc('service_repair_jobs.id')
            ->paginate(30);

        return ApiResponse::success($rows);
    }

    public function storeRepairJob(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'job_type' => ['nullable', Rule::in(['repair', 'installation', 'service'])],
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'stock_serial_id' => ['nullable', Rule::exists('stock_serial_numbers', 'id')->where('tenant_id', $tenantId)],
            'assigned_user_id' => ['nullable', Rule::exists('users', 'id')->where('tenant_id', $tenantId)],
            'device_label' => ['required', 'string', 'max:160'],
            'reported_issue' => ['required', 'string'],
            'address' => ['nullable', 'string', 'max:255'],
            'scheduled_date' => ['nullable', 'date'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
        ]);

        $jobNo = sprintf('JOB-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5)));
        $id = DB::table('service_repair_jobs')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'job_no' => $jobNo,
            'job_type' => $validated['job_type'] ?? 'repair',
            'customer_id' => $validated['customer_id'] ?? null,
            'stock_serial_id' => $validated['stock_serial_id'] ?? null,
            'assigned_user_id' => $validated['assigned_user_id'] ?? null,
            'device_label' => $validated['device_label'],
            'reported_issue' => $validated['reported_issue'],
            'address' => $validated['address'] ?? null,
            'scheduled_date' => $validated['scheduled_date'] ?? null,
            'estimated_cost' => $validated['estimated_cost'] ?? 0,
            'status' => 'received',
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('service_repair_jobs')->where('id', $id)->first(), 'Service job created.');
    }

    public function updateRepairJobStatus(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'status' => ['required', Rule::in(['received', 'inspection', 'diagnosis', 'waiting_approval', 'waiting_parts', 'repairing', 'quality_check', 'ready', 'delivered', 'cancelled'])],
            'diagnosis' => ['nullable', 'string'],
            'final_cost' => ['nullable', 'numeric', 'min:0'],
        ]);

        $job = DB::table('service_repair_jobs')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (! $job) {
            return ApiResponse::error('Service job not found.', 404);
        }

        DB::table('service_repair_jobs')->where('id', $id)->update([
            'status' => $validated['status'],
            'diagnosis' => $validated['diagnosis'] ?? $job->diagnosis,
            'final_cost' => $validated['final_cost'] ?? $job->final_cost,
            'updated_at' => now(),
        ]);

        return ApiResponse::success(DB::table('service_repair_jobs')->where('id', $id)->first(), 'Job updated.');
    }

    // --- Wholesale, Hardware & Furniture: Orders, Quotations & Deliveries ---

    public function tradeOrders(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $kind = $request->query('order_kind');

        $query = DB::table('trade_orders')
            ->leftJoin('customers', 'customers.id', '=', 'trade_orders.customer_id')
            ->where('trade_orders.tenant_id', $tenantId)
            ->select('trade_orders.*', 'customers.name as customer_name');

        if ($kind) {
            $query->where('trade_orders.order_kind', $kind);
        }

        return ApiResponse::success($query->orderByDesc('trade_orders.id')->paginate(30));
    }

    public function storeTradeOrder(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'order_kind' => ['required', Rule::in(['quotation', 'sales_order', 'custom_order'])],
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'total_amount' => ['required', 'numeric', 'min:0'],
            'advance_amount' => ['nullable', 'numeric', 'min:0'],
            'expected_date' => ['nullable', 'date'],
            'delivery_address' => ['nullable', 'string', 'max:255'],
            'production_stage' => ['nullable', 'string', 'max:40'],
            'specs' => ['nullable', 'array'],
            'notes' => ['nullable', 'string'],
        ]);

        $prefix = match ($validated['order_kind']) {
            'quotation' => 'QTN',
            'custom_order' => 'CST',
            default => 'SO',
        };

        $id = DB::table('trade_orders')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'order_no' => sprintf('%s-%s-%s', $prefix, now()->format('Ymd'), strtoupper(Str::random(5))),
            'order_kind' => $validated['order_kind'],
            'customer_id' => $validated['customer_id'] ?? null,
            'total_amount' => round((float) $validated['total_amount'], 2),
            'advance_amount' => round((float) ($validated['advance_amount'] ?? 0), 2),
            'production_stage' => $validated['production_stage'] ?? ($validated['order_kind'] === 'custom_order' ? 'confirmed' : null),
            'status' => $validated['order_kind'] === 'quotation' ? 'draft' : 'confirmed',
            'expected_date' => $validated['expected_date'] ?? null,
            'delivery_address' => $validated['delivery_address'] ?? null,
            'specs' => isset($validated['specs']) ? json_encode($validated['specs']) : null,
            'notes' => $validated['notes'] ?? null,
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('trade_orders')->where('id', $id)->first(), 'Order saved.');
    }

    public function convertQuotation(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $order = DB::table('trade_orders')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (! $order) {
            return ApiResponse::error('Quotation not found.', 404);
        }

        if ($order->order_kind !== 'quotation') {
            return ApiResponse::error('Only quotations can be converted to sales orders.', 422);
        }

        DB::table('trade_orders')->where('id', $id)->update([
            'order_kind' => 'sales_order',
            'status' => 'confirmed',
            'updated_at' => now(),
        ]);

        return ApiResponse::success(DB::table('trade_orders')->where('id', $id)->first(), 'Quotation converted to Sales Order.');
    }

    public function updateTradeOrderStage(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'production_stage' => ['nullable', Rule::in(['confirmed', 'material_prep', 'cutting', 'assembly', 'finishing', 'qc', 'ready_for_delivery'])],
            'status' => ['nullable', Rule::in(['draft', 'confirmed', 'partially_fulfilled', 'fulfilled', 'invoiced', 'cancelled'])],
        ]);

        $order = DB::table('trade_orders')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (! $order) {
            return ApiResponse::error('Order not found.', 404);
        }

        DB::table('trade_orders')->where('id', $id)->update([
            'production_stage' => $validated['production_stage'] ?? $order->production_stage,
            'status' => $validated['status'] ?? $order->status,
            'updated_at' => now(),
        ]);

        return ApiResponse::success(DB::table('trade_orders')->where('id', $id)->first(), 'Order updated.');
    }

    public function deliveries(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $rows = DB::table('trade_deliveries')
            ->join('trade_orders', 'trade_orders.id', '=', 'trade_deliveries.trade_order_id')
            ->where('trade_deliveries.tenant_id', $tenantId)
            ->select('trade_deliveries.*', 'trade_orders.order_no')
            ->orderByDesc('trade_deliveries.id')
            ->paginate(30);

        return ApiResponse::success($rows);
    }

    public function storeDelivery(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'trade_order_id' => ['required', Rule::exists('trade_orders', 'id')->where('tenant_id', $tenantId)],
            'vehicle_number' => ['nullable', 'string', 'max:60'],
            'driver_name' => ['nullable', 'string', 'max:120'],
            'site_address' => ['nullable', 'string', 'max:255'],
            'dispatch_date' => ['nullable', 'date'],
            'delivery_charge' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
        ]);

        $id = DB::table('trade_deliveries')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'trade_order_id' => $validated['trade_order_id'],
            'delivery_no' => sprintf('DLV-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5))),
            'vehicle_number' => $validated['vehicle_number'] ?? null,
            'driver_name' => $validated['driver_name'] ?? null,
            'site_address' => $validated['site_address'] ?? null,
            'dispatch_date' => $validated['dispatch_date'] ?? now()->toDateString(),
            'delivery_charge' => $validated['delivery_charge'] ?? 0,
            'status' => 'dispatched',
            'notes' => $validated['notes'] ?? null,
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('trade_deliveries')->where('id', $id)->first(), 'Delivery dispatched.');
    }

    // --- Services: Bookings with Anti-Double-Booking Check ---

    public function bookings(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $date = $request->query('booking_date');

        $query = DB::table('service_bookings')
            ->leftJoin('customers', 'customers.id', '=', 'service_bookings.customer_id')
            ->leftJoin('products', 'products.id', '=', 'service_bookings.product_id')
            ->leftJoin('users', 'users.id', '=', 'service_bookings.assigned_user_id')
            ->where('service_bookings.tenant_id', $tenantId)
            ->select(
                'service_bookings.*',
                'customers.name as customer_name',
                'products.name as service_name',
                'users.name as staff_name',
            );

        if ($date) {
            $query->where('service_bookings.booking_date', $date);
        }

        return ApiResponse::success($query->orderBy('service_bookings.booking_date')->orderBy('service_bookings.start_time')->paginate(50));
    }

    public function storeBooking(Request $request): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $branchId = (int) app('currentBranchId');
        $validated = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('tenant_id', $tenantId)],
            'product_id' => ['nullable', Rule::exists('products', 'id')->where('tenant_id', $tenantId)],
            'assigned_user_id' => ['nullable', Rule::exists('users', 'id')->where('tenant_id', $tenantId)],
            'booking_date' => ['required', 'date'],
            'start_time' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'end_time' => ['required', 'regex:/^\d{2}:\d{2}$/', 'after:start_time'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
        ]);

        // Prevent double-booking for the same employee on the same date.
        if (! empty($validated['assigned_user_id'])) {
            $conflict = DB::table('service_bookings')
                ->where('tenant_id', $tenantId)
                ->where('assigned_user_id', (int) $validated['assigned_user_id'])
                ->where('booking_date', $validated['booking_date'])
                ->whereNotIn('status', ['cancelled', 'no_show'])
                ->where(function ($q) use ($validated) {
                    $q->where('start_time', '<', $validated['end_time'])
                        ->where('end_time', '>', $validated['start_time']);
                })
                ->exists();

            if ($conflict) {
                throw ValidationException::withMessages([
                    'start_time' => ['This staff member already has a conflicting booking during this time slot.'],
                ]);
            }
        }

        $id = DB::table('service_bookings')->insertGetId([
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'booking_no' => sprintf('BKG-%s-%s', now()->format('Ymd'), strtoupper(Str::random(5))),
            'customer_id' => $validated['customer_id'] ?? null,
            'product_id' => $validated['product_id'] ?? null,
            'assigned_user_id' => $validated['assigned_user_id'] ?? null,
            'booking_date' => $validated['booking_date'],
            'start_time' => $validated['start_time'],
            'end_time' => $validated['end_time'],
            'price' => $validated['price'] ?? 0,
            'status' => 'confirmed',
            'notes' => $validated['notes'] ?? null,
            'created_by' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return ApiResponse::created(DB::table('service_bookings')->where('id', $id)->first(), 'Booking scheduled.');
    }

    public function updateBookingStatus(Request $request, int $id): JsonResponse
    {
        $tenantId = (int) $request->user()->tenant_id;
        $validated = $request->validate([
            'status' => ['required', Rule::in(['pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'])],
        ]);

        $booking = DB::table('service_bookings')->where('tenant_id', $tenantId)->where('id', $id)->first();
        if (! $booking) {
            return ApiResponse::error('Booking not found.', 404);
        }

        DB::table('service_bookings')->where('id', $id)->update([
            'status' => $validated['status'],
            'updated_at' => now(),
        ]);

        return ApiResponse::success(DB::table('service_bookings')->where('id', $id)->first(), 'Booking status updated.');
    }
}
