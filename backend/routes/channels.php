<?php

use App\Models\Branch;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (string) $user->id === (string) $id;
});

Broadcast::channel('tenant.{tenantId}.branch.{branchId}', function ($user, $tenantId, $branchId) {
    if ((int) $user->tenant_id !== (int) $tenantId) {
        return false;
    }

    if ($user->isOwner() || $user->hasPermission('branches.manage')) {
        return Branch::query()
            ->withoutGlobalScope('tenant')
            ->where('tenant_id', $tenantId)
            ->whereKey($branchId)
            ->exists();
    }

    return $user->branches()->where('branches.id', $branchId)->exists();
});
