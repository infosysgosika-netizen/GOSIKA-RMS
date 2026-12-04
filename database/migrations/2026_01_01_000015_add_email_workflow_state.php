<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('password_setup_required')->default(false)->after('is_active');
        });

        Schema::create('email_dispatches', function (Blueprint $table) {
            $table->id();
            $table->string('event_key')->unique();
            $table->string('recipient');
            $table->string('status')->default('pending');
            $table->text('last_error')->nullable();
            $table->timestamps();
        });

        if (Schema::hasTable('platform_settings')) {
            $storedEmailSettings = DB::table('platform_settings')
                ->where('key', 'section_email')
                ->value('value');

            if (is_string($storedEmailSettings)) {
                $storedEmailSettings = json_decode($storedEmailSettings, true);
            }

            if (is_array($storedEmailSettings)) {
                unset(
                    $storedEmailSettings['smtp_host'],
                    $storedEmailSettings['smtp_port'],
                    $storedEmailSettings['smtp_username'],
                    $storedEmailSettings['smtp_password'],
                    $storedEmailSettings['encryption'],
                );

                DB::table('platform_settings')
                    ->where('key', 'section_email')
                    ->update(['value' => json_encode($storedEmailSettings)]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('email_dispatches');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('password_setup_required');
        });
    }
};
