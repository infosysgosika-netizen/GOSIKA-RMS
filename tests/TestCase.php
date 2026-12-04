<?php

namespace Tests;

use App\Models\PlatformSetting;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Mail;

abstract class TestCase extends BaseTestCase
{
    protected function fakeTransactionalEmailTransport(): void
    {
        Mail::fake();

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'section_email'],
            [
                'group' => 'email',
                'value' => [
                    'from_name' => 'GOSIKA Test',
                    'from_email' => 'notifications@example.test',
                    'reply_to' => '',
                    'smtp_host' => 'smtp.example.test',
                    'smtp_port' => 587,
                    'smtp_username' => '',
                    'smtp_password_encrypted' => null,
                    'encryption' => 'tls',
                ],
            ],
        );
    }
}
