<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use InvalidArgumentException;

class PlatformAdminSeeder extends Seeder
{
    public function run(): void
    {
        $name = config('gosika.initial_admin.name');
        $email = config('gosika.initial_admin.email');
        $password = config('gosika.initial_admin.password');

        if (! is_string($name) || trim($name) === ''
            || ! is_string($email) || filter_var($email, FILTER_VALIDATE_EMAIL) === false
            || ! is_string($password) || strlen($password) < 12) {
            throw new InvalidArgumentException(
                'Set GOSIKA_ADMIN_NAME, GOSIKA_ADMIN_EMAIL, and a GOSIKA_ADMIN_PASSWORD of at least 12 characters before seeding.'
            );
        }

        User::query()->updateOrCreate(
            ['email' => $email],
            [
                'name' => trim($name),
                'password' => $password,
                'is_platform_admin' => true,
                'is_active' => true,
            ],
        );
    }
}
