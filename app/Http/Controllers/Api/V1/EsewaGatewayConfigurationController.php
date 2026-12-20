<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EsewaGatewayConfiguration;
use App\Services\Esewa\EpayV2Gateway;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class EsewaGatewayConfigurationController extends Controller
{
    public function showPlatform(): JsonResponse
    {
        return ApiResponse::success($this->present($this->configuration('platform', null)));
    }

    public function updatePlatform(Request $request): JsonResponse
    {
        return $this->updateConfiguration($request, 'platform', null);
    }

    public function testPlatform(Request $request): JsonResponse
    {
        return $this->testConfiguration($request, 'platform', null);
    }

    public function showRestaurant(): JsonResponse
    {
        return ApiResponse::success($this->present($this->configuration('restaurant', (int) app('currentTenantId'))));
    }

    public function updateRestaurant(Request $request): JsonResponse
    {
        return $this->updateConfiguration($request, 'restaurant', (int) app('currentTenantId'));
    }

    public function testRestaurant(Request $request): JsonResponse
    {
        return $this->testConfiguration($request, 'restaurant', (int) app('currentTenantId'));
    }

    private function updateConfiguration(Request $request, string $ownerType, ?int $ownerId): JsonResponse
    {
        if ($ownerType === 'restaurant' && ! $request->user()->hasPermission('settings.manage')) {
            return ApiResponse::error('You do not have permission to manage payment settings.', 403);
        }

        $validated = $request->validate([
            'environment' => ['required', 'in:sandbox,production'],
            'product_code' => ['required', 'string', 'max:120'],
            'epay_secret_key' => ['sometimes', 'nullable', 'string', 'max:500'],
            'enabled' => ['required', 'boolean'],
            'epay_enabled' => ['required', 'boolean'],
        ]);

        $configuration = $this->configuration($ownerType, $ownerId);
        $epaySecret = $validated['epay_secret_key'] ?? null;
        $environment = $validated['environment'];
        $currentEpaySecret = $configuration->epaySecretForEnvironment($environment);
        $credentialsChanged = ($epaySecret !== null && trim($epaySecret) !== '' && trim($epaySecret) !== $currentEpaySecret)
            || $validated['product_code'] !== $configuration->product_code
            || $validated['environment'] !== $configuration->environment;

        if ($validated['enabled']
            && (! $validated['epay_enabled'] || ! (trim((string) $epaySecret) ?: $currentEpaySecret))) {
            return ApiResponse::error('An enabled eSewa gateway requires an ePay secret for the selected environment.', 422);
        }

        $configuration->fill([
            'environment' => $validated['environment'],
            'product_code' => trim($validated['product_code']),
            'enabled' => $validated['enabled'],
            'epay_enabled' => $validated['epay_enabled'],
            'verification_status' => $credentialsChanged ? 'unverified' : ($configuration->verified_at ? 'verified' : 'unverified'),
        ]);
        if ($credentialsChanged) {
            $configuration->verified_at = null;
        }
        if (is_string($epaySecret) && trim($epaySecret) !== '') {
            $configuration->setEpaySecretForEnvironment($environment, trim($epaySecret));
        }
        $configuration->save();

        AuditLogger::log(
            'esewa.config_updated',
            'Updated eSewa gateway configuration',
            $configuration,
            [
                'owner_type' => $ownerType,
                'owner_id' => $ownerId,
                'environment' => $configuration->environment,
                'product_code' => $configuration->product_code,
                'enabled' => (bool) $configuration->enabled,
                'epay_enabled' => (bool) $configuration->epay_enabled,
                'credentials_changed' => $credentialsChanged,
                'epay_secret_updated' => is_string($epaySecret) && trim($epaySecret) !== '',
            ],
            $request,
        );

        return ApiResponse::success($this->present($configuration), 'eSewa settings saved.');
    }

    private function testConfiguration(Request $request, string $ownerType, ?int $ownerId): JsonResponse
    {
        if ($ownerType === 'restaurant' && ! $request->user()->hasPermission('settings.manage')) {
            return ApiResponse::error('You do not have permission to test payment settings.', 403);
        }

        $configuration = $this->configuration($ownerType, $ownerId);
        $configuration->last_connection_test_at = now();
        $configuration->save();

        try {
            $diagnostics = $this->epay->probe($configuration->environment, $configuration->product_code);
        } catch (ConnectionException $exception) {
            $endpoint = $this->epay->statusUrl($configuration->environment);
            $stage = $this->epay->connectionFailureStage($exception);
            Log::warning('Could not connect to configured eSewa endpoint.', [
                'stage' => $stage,
                'owner_type' => $ownerType,
                'owner_id' => $ownerId,
                'endpoint' => $endpoint,
                'exception' => $exception->getMessage(),
            ]);

            return ApiResponse::error(
                "eSewa {$stage} connection failure for {$endpoint}. Check DNS, outbound TCP 443, TLS certificate validation, and network firewall rules.",
                502,
                null,
                ['stage' => strtolower($stage), 'endpoint' => $endpoint],
            );
        } catch (RuntimeException $exception) {
            $endpoint = $this->epay->statusUrl($configuration->environment);
            Log::warning('eSewa endpoint returned an HTTP failure.', [
                'stage' => 'HTTP',
                'owner_type' => $ownerType,
                'owner_id' => $ownerId,
                'endpoint' => $endpoint,
                'exception' => $exception->getMessage(),
            ]);

            return ApiResponse::error(
                'eSewa HTTP failure for '.$endpoint.': '.$exception->getMessage(),
                502,
                null,
                ['stage' => 'http', 'endpoint' => $endpoint],
            );
        }

        $httpStatus = $diagnostics['http_status'];
        $message = $httpStatus >= 400
            ? "eSewa endpoint responded with HTTP {$httpStatus}; connectivity works, but the probe request was rejected."
            : "eSewa endpoint responded with HTTP {$httpStatus}.";

        return ApiResponse::success([
            'configuration' => $this->present($configuration->refresh()),
            'verification_status' => $configuration->verification_status,
            'diagnostics' => $diagnostics,
            'message' => $message.' No payment was created; merchant credentials are verified only after backend payment verification.',
        ], 'Connection test completed.');
    }

    private function configuration(string $ownerType, ?int $ownerId): EsewaGatewayConfiguration
    {
        $ownerKey = $ownerType === 'platform' ? 'platform' : 'restaurant:'.$ownerId;

        return EsewaGatewayConfiguration::query()->firstOrCreate(
            ['owner_key' => $ownerKey],
            [
                'owner_type' => $ownerType,
                'owner_id' => $ownerId,
                'environment' => 'sandbox',
                'product_code' => 'EPAYTEST',
            ],
        );
    }

    private function present(EsewaGatewayConfiguration $configuration): array
    {
        return [
            'environment' => $configuration->environment,
            'product_code' => $configuration->product_code,
            'enabled' => $configuration->enabled,
            'epay_enabled' => $configuration->epay_enabled,
            'epay_secret_configured' => (bool) $configuration->epaySecretForEnvironment(),
            'epay_secret_masked' => $configuration->epaySecretForEnvironment() ? '********' : null,
            'sandbox_epay_secret_configured' => (bool) $configuration->epaySecretForEnvironment('sandbox'),
            'production_epay_secret_configured' => (bool) $configuration->epaySecretForEnvironment('production'),
            'verification_status' => $configuration->verification_status,
            'verified_at' => $configuration->verified_at?->toIso8601String(),
            'last_connection_test_at' => $configuration->last_connection_test_at?->toIso8601String(),
        ];
    }

    public function __construct(
        private readonly EpayV2Gateway $epay,
    ) {
    }
}
