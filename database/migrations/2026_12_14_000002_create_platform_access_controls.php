<?php

use App\Support\PlatformPermissionCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('platform_roles_configured')->default(false)->after('is_platform_admin');
        });

        Schema::create('platform_roles', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('slug', 80)->unique();
            $table->string('description')->nullable();
            $table->timestamps();
        });

        Schema::create('platform_role_permissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('platform_role_id')->constrained('platform_roles')->cascadeOnDelete();
            $table->foreignId('permission_id')->constrained()->cascadeOnDelete();
            $table->unique(['platform_role_id', 'permission_id']);
        });

        Schema::create('platform_user_roles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('platform_role_id')->constrained('platform_roles')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'platform_role_id']);
        });

        foreach (PlatformPermissionCatalog::all() as [$key, $label, $group]) {
            DB::table('permissions')->updateOrInsert(
                ['key' => $key],
                ['label' => $label, 'group' => $group, 'updated_at' => now(), 'created_at' => now()],
            );
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_user_roles');
        Schema::dropIfExists('platform_role_permissions');
        Schema::dropIfExists('platform_roles');
        DB::table('permissions')->whereIn('key', PlatformPermissionCatalog::keys())->delete();

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('platform_roles_configured');
        });
    }
};
