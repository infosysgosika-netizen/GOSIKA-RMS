<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\SupportTicket;
use App\Models\SupportTicketReply;
use App\Support\ApiResponse;
use App\Support\TenantCategoryFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlatformSupportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = SupportTicket::query()->with(['tenant', 'creator:id,name,email', 'assignee:id,name,email', 'replies.user:id,name,email']);

        if ($status = $request->string('status')->trim()->value()) {
            $query->where('status', $status);
        }

        if ($priority = $request->string('priority')->trim()->value()) {
            $query->where('priority', $priority);
        }

        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('subject', 'like', "%{$search}%")
                ->orWhereHas('tenant', fn ($tq) => $tq->where('name', 'like', "%{$search}%")));
        }

        if ($businessType = $request->string('business_type')->trim()->value()) {
            TenantCategoryFilter::apply($query, $businessType);
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $categoryMap = TenantCategoryFilter::mapForTenants($paginator->getCollection()->pluck('tenant_id')->filter()->all());
        $paginator->getCollection()->transform(function (SupportTicket $ticket) use ($categoryMap) {
            $data = $this->present($ticket);
            if ($ticket->tenant_id) {
                $cat = $categoryMap[$ticket->tenant_id] ?? ['code' => 'restaurant', 'name' => 'Restaurant & Cafe'];
                $data['business_type_code'] = $cat['code'];
                $data['business_type_name'] = $cat['name'];
            }

            return $data;
        });

        return ApiResponse::paginated($paginator);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string'],
            'priority' => ['required', 'in:low,medium,high,urgent'],
            'category' => ['nullable', 'string', 'max:48'],
            'tenant_id' => ['nullable', 'exists:tenants,id'],
        ]);

        $ticket = SupportTicket::query()->create([
            'tenant_id' => $validated['tenant_id'] ?? null,
            'created_by' => $request->user()->id,
            'subject' => $validated['subject'],
            'description' => $validated['body'],
            'category' => $validated['category'] ?? 'general',
            'priority' => $validated['priority'],
            'status' => 'open',
        ]);

        return ApiResponse::created($this->present($ticket->load(['tenant', 'creator:id,name,email', 'assignee:id,name,email', 'replies.user:id,name,email'])));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $ticket = SupportTicket::query()->findOrFail($id);
        $validated = $request->validate([
            'status' => ['sometimes', 'in:open,in_progress,resolved,closed'],
            'priority' => ['sometimes', 'in:low,medium,high,urgent'],
            'assignee_id' => ['nullable', 'exists:users,id'],
        ]);

        $data = [];
        if (isset($validated['status'])) {
            $data['status'] = $validated['status'];
            if (in_array($validated['status'], ['resolved', 'closed'], true)) {
                $data['resolved_at'] = now();
            }
        }
        if (isset($validated['priority'])) {
            $data['priority'] = $validated['priority'];
        }
        if (array_key_exists('assignee_id', $validated)) {
            $data['assigned_to'] = $validated['assignee_id'];
        }

        $ticket->update($data);

        return ApiResponse::success($this->present($ticket->refresh()->load(['tenant', 'creator:id,name,email', 'assignee:id,name,email', 'replies.user:id,name,email'])));
    }

    public function reply(Request $request, int $id): JsonResponse
    {
        $ticket = SupportTicket::query()->findOrFail($id);
        $validated = $request->validate([
            'body' => ['required', 'string'],
            'internal' => ['boolean'],
        ]);

        $reply = SupportTicketReply::query()->create([
            'support_ticket_id' => $ticket->id,
            'user_id' => $request->user()->id,
            'body' => $validated['body'],
            'is_internal' => (bool) ($validated['internal'] ?? false),
        ]);

        $reply->load('user:id,name,email');

        return ApiResponse::created([
            'id' => $reply->id,
            'body' => $reply->body,
            'internal' => (bool) $reply->is_internal,
            'author' => $reply->user ? ['id' => $reply->user->id, 'name' => $reply->user->name, 'email' => $reply->user->email] : null,
            'author_name' => $reply->user?->name,
            'created_at' => $reply->created_at?->toIso8601String(),
        ]);
    }

    private function present(SupportTicket $ticket): array
    {
        return [
            'id' => $ticket->id,
            'reference' => 'TCK-'.str_pad((string) $ticket->id, 4, '0', STR_PAD_LEFT),
            'subject' => $ticket->subject,
            'body' => $ticket->description,
            'status' => $ticket->status,
            'priority' => $ticket->priority,
            'tenant' => $ticket->tenant ? [
                'id' => $ticket->tenant->id,
                'uuid' => $ticket->tenant->uuid,
                'name' => $ticket->tenant->name,
                'slug' => $ticket->tenant->slug,
                'currency' => $ticket->tenant->currency,
                'timezone' => $ticket->tenant->timezone,
                'status' => $ticket->tenant->status,
            ] : null,
            'restaurant_name' => $ticket->tenant?->name,
            'requester_name' => $ticket->creator?->name,
            'requester_email' => $ticket->creator?->email,
            'assignee' => $ticket->assignee ? ['id' => $ticket->assignee->id, 'name' => $ticket->assignee->name, 'email' => $ticket->assignee->email] : null,
            'assignee_name' => $ticket->assignee?->name,
            'replies' => $ticket->replies->map(fn (SupportTicketReply $r) => [
                'id' => $r->id,
                'body' => $r->body,
                'internal' => (bool) $r->is_internal,
                'author' => $r->user ? ['id' => $r->user->id, 'name' => $r->user->name, 'email' => $r->user->email] : null,
                'author_name' => $r->user?->name,
                'created_at' => $r->created_at?->toIso8601String(),
            ])->values(),
            'created_at' => $ticket->created_at?->toIso8601String(),
            'updated_at' => $ticket->updated_at?->toIso8601String(),
        ];
    }
}
