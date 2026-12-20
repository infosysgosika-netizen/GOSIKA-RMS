<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('esewa_gateway_configurations', function (Blueprint $table): void {
            $table->text('sandbox_epay_secret_key')->nullable();
            $table->text('production_epay_secret_key')->nullable();
            $table->text('sandbox_intent_access_key')->nullable();
            $table->text('production_intent_access_key')->nullable();
        });

        DB::table('esewa_gateway_configurations')
            ->select(['id', 'environment', 'epay_secret_key', 'intent_access_key'])
            ->orderBy('id')
            ->chunkById(100, function ($configurations): void {
                foreach ($configurations as $configuration) {
                    $environment = $configuration->environment === 'production' ? 'production' : 'sandbox';
                    DB::table('esewa_gateway_configurations')
                        ->where('id', $configuration->id)
                        ->update([
                            "{$environment}_epay_secret_key" => $configuration->epay_secret_key,
                            "{$environment}_intent_access_key" => $configuration->intent_access_key,
                            'epay_secret_key' => null,
                            'intent_access_key' => null,
                        ]);
                }
            });
    }

    public function down(): void
    {
        $hasNonActiveCredentials = DB::table('esewa_gateway_configurations')
            ->where(function ($query): void {
                $query->where(function ($query): void {
                    $query->where('environment', 'production')
                        ->where(function ($query): void {
                            $query->whereNotNull('sandbox_epay_secret_key')
                                ->orWhereNotNull('sandbox_intent_access_key');
                        });
                })->orWhere(function ($query): void {
                    $query->where(function ($query): void {
                        $query->whereNull('environment')->orWhere('environment', '!=', 'production');
                    })->where(function ($query): void {
                        $query->whereNotNull('production_epay_secret_key')
                            ->orWhereNotNull('production_intent_access_key');
                    });
                });
            })
            ->exists();
        if ($hasNonActiveCredentials) {
            throw new RuntimeException('Cannot roll back eSewa credential scoping while non-active environment credentials exist.');
        }

        DB::table('esewa_gateway_configurations')
            ->select(['id', 'environment', 'sandbox_epay_secret_key', 'production_epay_secret_key', 'sandbox_intent_access_key', 'production_intent_access_key'])
            ->orderBy('id')
            ->chunkById(100, function ($configurations): void {
                foreach ($configurations as $configuration) {
                    $environment = $configuration->environment === 'production' ? 'production' : 'sandbox';
                    DB::table('esewa_gateway_configurations')
                        ->where('id', $configuration->id)
                        ->update([
                            'epay_secret_key' => $configuration->{$environment.'_epay_secret_key'},
                            'intent_access_key' => $configuration->{$environment.'_intent_access_key'},
                        ]);
                }
            });

        Schema::table('esewa_gateway_configurations', function (Blueprint $table): void {
            $table->dropColumn([
                'sandbox_epay_secret_key',
                'production_epay_secret_key',
                'sandbox_intent_access_key',
                'production_intent_access_key',
            ]);
        });
    }
};
