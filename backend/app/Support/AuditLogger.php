<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Http\Request;

class AuditLogger
{
    public static function log(string $action, ?string $description = null, mixed $entity = null, array $meta = [], ?Request $request = null): void
    {
        $request ??= request();
        $user = $request?->user();

        AuditLog::query()->create([
            'tenant_id' => $user?->tenant_id,
            'user_id' => $user?->id,
            'action' => $action,
            'entity_type' => $entity ? $entity::class : null,
            'entity_id' => $entity?->getKey(),
            'description' => $description,
            'ip_address' => $request?->ip(),
            'user_agent' => substr((string) $request?->userAgent(), 0, 500),
            'meta' => $meta ?: null,
            'created_at' => now(),
        ]);
    }
}
