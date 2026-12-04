<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Restaurant;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class MediaUploadController extends Controller
{
    private const ALLOWED_FOLDERS = [
        'products',
        'categories',
        'logos',
        'avatars',
    ];

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif', 'max:4096'],
            'folder' => ['nullable', 'string', Rule::in(self::ALLOWED_FOLDERS)],
            'category' => ['nullable', 'string', 'max:64'],
        ]);

        $tenantId = (int) app('currentTenantId');
        $folder = $validated['folder'] ?? 'products';
        $permission = match ($folder) {
            'products' => 'products.manage',
            'categories' => 'categories.manage',
            'logos' => 'settings.manage',
            'avatars' => 'staff.manage',
        };
        $user = $request->user();
        if (! $user || ! $user->hasPermission($permission)) {
            return ApiResponse::error('You do not have permission to upload this image.', 403);
        }

        $categorySlug = ! empty($validated['category']) ? Str::slug($validated['category']) : null;

        $directory = "tenants/{$tenantId}/{$folder}";
        if ($folder === 'products' && $categorySlug) {
            $directory .= "/{$categorySlug}";
        }

        $file = $validated['file'];
        $extension = $file->extension();
        if (! $extension || ! in_array(strtolower($extension), ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
            return ApiResponse::error('Unsupported image type.', 422, [
                'file' => ['Upload a JPEG, PNG, WebP or GIF image.'],
            ]);
        }

        $filename = Str::uuid()->toString().'.'.strtolower($extension);

        $path = $file->storeAs($directory, $filename, 'public');

        return ApiResponse::created([
            'path' => $path,
            'url' => Storage::disk('public')->url($path),
        ], 'Image uploaded.');
    }
}
