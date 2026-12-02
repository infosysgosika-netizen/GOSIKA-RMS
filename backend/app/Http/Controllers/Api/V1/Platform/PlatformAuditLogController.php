<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Platform;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlatformAuditLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::query()->with('user:id,name,email');

        if ($action = $request->string('action')->trim()->value()) {
            $query->where('action', 'like', "%{$action}%");
        }

        if ($userId = $request->integer('user_id')) {
            $query->where('user_id', $userId);
        }

        if ($from = $request->string('from')->trim()->value()) {
            $query->whereDate('created_at', '>=', $from);
        }

        if ($to = $request->string('to')->trim()->value()) {
            $query->whereDate('created_at', '<=', $to);
        }

        $paginator = $query->latest('created_at')->paginate(min(100, max(1, $request->integer('per_page', 20))));
        $paginator->getCollection()->transform(fn (AuditLog $log) => [
            'id' => $log->id,
            'action' => $log->action,
            'description' => $log->description,
            'user' => $log->user ? ['id' => $log->user->id, 'name' => $log->user->name, 'email' => $log->user->email] : null,
            'user_name' => $log->user?->name,
            'user_id' => $log->user_id,
            'entity_type' => $log->entity_type,
            'entity_id' => $log->entity_id,
            'ip_address' => $log->ip_address,
            'user_agent' => $log->user_agent,
            'metadata' => $log->meta,
            'created_at' => $log->created_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }
}
