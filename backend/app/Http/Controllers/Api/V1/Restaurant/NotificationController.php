<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = $request->user()->notifications();

        if ($request->boolean('unread')) {
            $query->whereNull('read_at');
        }

        $paginator = $query->latest()->paginate(min(100, max(1, $request->integer('per_page', 15))));
        $paginator->getCollection()->transform(fn (DatabaseNotification $n) => [
            'id' => $n->id,
            'type' => data_get($n->data, 'type', 'info'),
            'title' => data_get($n->data, 'title', 'Notification'),
            'message' => data_get($n->data, 'message', ''),
            'read_at' => $n->read_at?->toIso8601String(),
            'created_at' => $n->created_at?->toIso8601String(),
        ]);

        return ApiResponse::paginated($paginator);
    }

    public function markRead(Request $request, string $id): JsonResponse
    {
        $notification = $request->user()->notifications()->whereKey($id)->firstOrFail();
        $notification->markAsRead();

        return ApiResponse::success([
            'id' => $notification->id,
            'type' => data_get($notification->data, 'type', 'info'),
            'title' => data_get($notification->data, 'title', 'Notification'),
            'message' => data_get($notification->data, 'message', ''),
            'read_at' => $notification->read_at?->toIso8601String(),
            'created_at' => $notification->created_at?->toIso8601String(),
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications->markAsRead();

        return ApiResponse::success(['message' => 'All notifications marked as read.']);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return ApiResponse::success(['count' => $request->user()->unreadNotifications()->count()]);
    }
}
