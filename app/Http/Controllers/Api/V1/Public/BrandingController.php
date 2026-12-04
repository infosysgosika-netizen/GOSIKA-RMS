<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;

class BrandingController extends Controller
{
    public function show(): JsonResponse
    {
        $setting = PlatformSetting::query()->where('key', 'brand_logo')->first();
        $value = $setting?->value;
        $path = is_array($value) ? ($value['path'] ?? null) : null;

        return ApiResponse::success([
            'logo_url' => is_string($path) ? Storage::disk('public')->url($path) : null,
        ]);
    }
}
