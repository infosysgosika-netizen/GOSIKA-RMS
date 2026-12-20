<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EsewaGatewayConfiguration extends Model
{
    protected $fillable = [
        'owner_type',
        'owner_id',
        'owner_key',
        'environment',
        'product_code',
        'intent_product_code',
        'epay_secret_key',
        'intent_access_key',
        'sandbox_epay_secret_key',
        'production_epay_secret_key',
        'sandbox_intent_access_key',
        'production_intent_access_key',
        'enabled',
        'epay_enabled',
        'intent_enabled',
        'verification_status',
        'verified_at',
        'last_connection_test_at',
    ];

    protected function casts(): array
    {
        return [
            'epay_secret_key' => 'encrypted',
            'intent_access_key' => 'encrypted',
            'sandbox_epay_secret_key' => 'encrypted',
            'production_epay_secret_key' => 'encrypted',
            'sandbox_intent_access_key' => 'encrypted',
            'production_intent_access_key' => 'encrypted',
            'enabled' => 'boolean',
            'epay_enabled' => 'boolean',
            'intent_enabled' => 'boolean',
            'verified_at' => 'datetime',
            'last_connection_test_at' => 'datetime',
        ];
    }

    public function transactions()
    {
        return $this->hasMany(EsewaPaymentTransaction::class, 'configuration_id');
    }

    public function epaySecretForEnvironment(?string $environment = null): ?string
    {
        $environment ??= $this->environment;
        $secret = $this->getAttribute($environment.'_epay_secret_key');

        return is_string($secret) && $secret !== ''
            ? $secret
            : ($environment === $this->environment ? $this->epay_secret_key : null);
    }

    public function intentAccessKeyForEnvironment(?string $environment = null): ?string
    {
        $environment ??= $this->environment;
        $key = $this->getAttribute($environment.'_intent_access_key');

        return is_string($key) && $key !== ''
            ? $key
            : ($environment === $this->environment ? $this->intent_access_key : null);
    }

    public function setEpaySecretForEnvironment(string $environment, string $secret): void
    {
        $this->setAttribute($environment.'_epay_secret_key', $secret);
    }

    public function setIntentAccessKeyForEnvironment(string $environment, string $key): void
    {
        $this->setAttribute($environment.'_intent_access_key', $key);
    }
}
