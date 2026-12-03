<?php

declare(strict_types=1);

namespace App\Services;

use App\Notifications\InAppNotification;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;

class NotificationService
{
    public function send(User|Collection|array $users, string $title, string $message, string $type = 'info', array $data = []): void
    {
        $recipients = $users instanceof User ? collect([$users]) : collect($users);

        if ($recipients->isEmpty()) {
            return;
        }

        Notification::send($recipients, new InAppNotification($title, $message, $type, $data));
    }

    public function tenantAdmins(int $tenantId, string $title, string $message, string $type = 'info', array $data = []): void
    {
        $users = User::query()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->whereHas('roles', fn ($query) => $query->whereIn('slug', ['owner', 'admin', 'manager']))
            ->get();

        $this->send($users, $title, $message, $type, $data);
    }
}
