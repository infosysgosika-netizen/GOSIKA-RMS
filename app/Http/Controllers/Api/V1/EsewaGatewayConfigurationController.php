<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EsewaGatewayConfiguration;
use App\Services\Esewa\EpayV2Gateway;
use App\Services\Esewa\IntentPaymentGateway;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\Client\RequestException;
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

    public function revealPlatform(Request $request): JsonResponse
    {
        return $this->revealCredentials($request, 'platform', null);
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

    public function revealRestaurant(Request $request): JsonResponse
    {
        if (! $request->user()->hasPermission('settings.manage')) {
            return ApiResponse::error('You do not have permission to reveal payment credentials.', 403);
        }

        return $this->revealCredentials($request, 'restaurant', (int) app('currentTenantId'));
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
            'intent_product_code' => ['nullable', 'string', 'max:120'],
            'epay_secret_key' => ['sometimes', 'nullable', 'string', 'max:500'],
            'intent_access_key' => ['sometimes', 'nullable', 'string', 'max:500'],
            'enabled' => ['required', 'boolean'],
            'epay_enabled' => ['required', 'boolean'],
            'intent_enabled' => ['required', 'boolean'],
        ]);

        $configuration = $this->configuration($ownerType, $ownerId);
        $epaySecret = $validated['epay_secret_key'] ?? null;
        $intentKey = $validated['intent_access_key'] ?? null;
        $requestedIntentProductCode = trim((string) ($validated['intent_product_code'] ?? ''));
        $intentProductCode = $requestedIntentProductCode !== ''
            ? $requestedIntentProductCode
            : ($validated['environment'] === 'sandbox' ? 'INTENT' : $validated['product_code']);
        $credentialsChanged = ($epaySecret !== null && trim($epaySecret) !== '' && $epaySecret !== $configuration->epay_secret_key)
            || ($intentKey !== null && trim($intentKey) !== '' && $intentKey !== $configuration->intent_access_key)
            || $validated['product_code'] !== $configuration->product_code
            || $intentProductCode !== $configuration->intent_product_code
            || $validated['environment'] !== $configuration->environment;

        if ($validated['enabled'] && (
            ($validated['epay_enabled'] && ! ($epaySecret ?: $configuration->epay_secret_key))
            || ($validated['intent_enabled'] && ! ($intentKey ?: $configuration->intent_access_key))
            || (! $validated['epay_enabled'] && ! $validated['intent_enabled'])
        )) {
            return ApiResponse::error('An enabled gateway flow requires its own merchant credential.', 422);
        }

        $configuration->fill([
            'environment' => $validated['environment'],
            'product_code' => trim($validated['product_code']),
            'intent_product_code' => $intentProductCode,
            'enabled' => $validated['enabled'],
            'epay_enabled' => $validated['epay_enabled'],
            'intent_enabled' => $validated['intent_enabled'],
            'verification_status' => $credentialsChanged ? 'unverified' : ($configuration->verified_at ? 'verified' : 'unverified'),
        ]);
        if ($credentialsChanged) {
            $configuration->verified_at = null;
        }
        if (is_string($epaySecret) && trim($epaySecret) !== '') {
            $configuration->epay_secret_key = trim($epaySecret);
        }
        if (is_string($intentKey) && trim($intentKey) !== '') {
            $configuration->intent_access_key = trim($intentKey);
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
                'intent_product_code' => $configuration->intent_product_code,
                'enabled' => (bool) $configuration->enabled,
                'epay_enabled' => (bool) $configuration->epay_enabled,
                'intent_enabled' => (bool) $configuration->intent_enabled,
                'credentials_changed' => $credentialsChanged,
                'epay_secret_updated' => is_string($epaySecret) && trim($epaySecret) !== '',
                'intent_access_key_updated' => is_string($intentKey) && trim($intentKey) !== '',
            ],
            $request,
        );

        return ApiResponse::success($this->present($configuration), 'eSewa settings saved.');
    }

    private function revealCredentials(Request $request, string $ownerType, ?int $ownerId): JsonResponse
    {
        $configuration = $this->configuration($ownerType, $ownerId);
        AuditLogger::log(
            'esewa.credentials_revealed',
            'Viewed saved eSewa credentials',
            $configuration,
            ['owner_type' => $ownerType, 'owner_id' => $ownerId],
            $request,
        );

        return ApiResponse::success([
            'epay_secret_key' => $configuration->epay_secret_key,
            'intent_access_key' => $configuration->intent_access_key,
        ], 'Saved eSewa credentials revealed.')
            ->header('Cache-Control', 'private, no-store, max-age=0');
    }

    private function testConfiguration(Request $request, string $ownerType, ?int $ownerId): JsonResponse
    {
        if ($ownerType === 'restaurant' && ! $request->user()->hasPermission('settings.manage')) {
            return ApiResponse::error('You do not have permission to test payment settings.', 403);
        }

        $flow = $request->validate(['flow' => ['required', 'in:epay,intent']])['flow'];
        $configuration = $this->configuration($ownerType, $ownerId);
        $configuration->last_connection_test_at = now();
        $configuration->save();

        try {
            if ($flow === 'epay') {
                if (! $configuration->epay_secret_key) {
                    return ApiResponse::error('Save the ePay secret key before testing.', 422);
                }
                $this->epay->probe($configuration->environment, $configuration->product_code);
            } else {
                if (! $configuration->intent_access_key) {
                    return ApiResponse::error('Save the Intent access key before testing.', 422);
                }
                $this->intent->probe(
                    $this->intent->endpoint($configuration->environment, 'status'),
                    $configuration->intent_product_code ?: $configuration->product_code,
                    $configuration->intent_access_key,
                );
            }
        } catch (ConnectionException|RequestException $exception) {
            $endpoint = $flow === 'epay'
                ? $this->epay->statusUrl($configuration->environment)
                : $this->intent->endpoint($configuration->environment, 'status');
            Log::warning('Could not connect to configured eSewa endpoint.', [
                'flow' => $flow,
                'owner_type' => $ownerType,
                'owner_id' => $ownerId,
                'endpoint' => $endpoint,
                'exception' => $exception->getMessage(),
            ]);

            return ApiResponse::error(
                'Could not connect to the configured eSewa endpoint: '.$endpoint.'. Check server DNS, outbound HTTPS access, firewall rules, and the selected environment.',
                502,
            );
        } catch (RuntimeException $exception) {
            return ApiResponse::error('The configured eSewa endpoint could not be tested.', 502);
        }

        return ApiResponse::success([
            'configuration' => $this->present($configuration->refresh()),
            'verification_status' => $configuration->verification_status,
            'message' => 'The eSewa endpoint is reachable. Merchant credentials are only verified after a signed payment is confirmed by eSewa.',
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
                'intent_product_code' => 'INTENT',
            ],
        );
    }

    private function present(EsewaGatewayConfiguration $configuration): array
    {
        return [
            'environment' => $configuration->environment,
            'product_code' => $configuration->product_code,
            'intent_product_code' => $configuration->intent_product_code ?: $configuration->product_code,
            'enabled' => $configuration->enabled,
            'epay_enabled' => $configuration->epay_enabled,
            'intent_enabled' => $configuration->intent_enabled,
            'epay_secret_configured' => (bool) $configuration->epay_secret_key,
            'epay_secret_masked' => $configuration->epay_secret_key ? '********' : null,
            'intent_access_key_configured' => (bool) $configuration->intent_access_key,
            'intent_access_key_masked' => $configuration->intent_access_key ? '********' : null,
            'verification_status' => $configuration->verification_status,
            'verified_at' => $configuration->verified_at?->toIso8601String(),
            'last_connection_test_at' => $configuration->last_connection_test_at?->toIso8601String(),
        ];
    }

    public function __construct(
        private readonly EpayV2Gateway $epay,
        private readonly IntentPaymentGateway $intent,
    ) {
    }
}
