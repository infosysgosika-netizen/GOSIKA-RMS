<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\Branch;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

class TenantContext
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || ! $user->tenant_id) {
            return ApiResponse::error('No restaurant workspace is associated with this account.', 403);
        }

        if (! $user->tenant || $user->tenant->status !== 'active') {
            return ApiResponse::error('This restaurant workspace is not active.', 403);
        }

        $branchId = $request->header('X-Branch-Id');
        $assignedBranches = $user->branches->pluck('id')->all();

        $allowedBranches = $assignedBranches;

        if ($user->isOwner() || $user->hasPermission('branches.manage') || empty($assignedBranches)) {
            $allowedBranches = Branch::query()
                ->withoutGlobalScope('tenant')
                ->where('tenant_id', $user->tenant_id)
                ->where('is_active', true)
                ->pluck('id')
                ->all();
        }

        if ($branchId && ! in_array((int) $branchId, $allowedBranches, true)) {
            return ApiResponse::error('The selected branch is not assigned to your account.', 403);
        }

        App::instance('currentTenantId', (int) $user->tenant_id);
        App::instance('currentBranchId', $branchId ? (int) $branchId : ($allowedBranches[0] ?? null));

        return $next($request);
    }
}
