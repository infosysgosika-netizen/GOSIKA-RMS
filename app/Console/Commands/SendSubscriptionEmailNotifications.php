<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Services\TransactionalEmailService;
use Illuminate\Console\Command;

class SendSubscriptionEmailNotifications extends Command
{
    protected $signature = 'subscriptions:notify-email';

    protected $description = 'Queue subscription expiry reminders for restaurant owners';

    public function handle(TransactionalEmailService $emails): int
    {
        $settings = PlatformSetting::query()->where('key', 'section_subscription_defaults')->first()?->value;
        $reminderDays = array_values(array_unique(array_filter(
            (array) data_get($settings, 'email_reminder_days', [7, 3, 1]),
            fn ($days) => is_numeric($days) && (int) $days >= 1 && (int) $days <= 90,
        )));
        $queued = 0;

        Subscription::query()
            ->with(['tenant', 'plan'])
            ->whereIn('status', ['active', 'trialing'])
            ->whereHas('tenant')
            ->chunkById(100, function ($subscriptions) use ($emails, $reminderDays, &$queued): void {
                foreach ($subscriptions as $subscription) {
                    $tenant = $subscription->tenant;
                    $recipient = $tenant?->owner_email;

                    if (! $tenant || ! is_string($recipient) || filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
                        continue;
                    }

                    $endsAt = $subscription->ends_at;
                    $baseVariables = [
                        'owner_name' => $tenant->owner_name,
                        'restaurant_name' => $tenant->name,
                        'plan_name' => $subscription->plan?->name ?? 'Restaurant',
                        'ends_at' => $endsAt->format('M j, Y'),
                    ];

                    if ($endsAt->isPast()) {
                        $queued += (int) $emails->queueOnce(
                            "subscription:{$subscription->id}:expired:".$endsAt->timestamp,
                            'subscription_expired',
                            $recipient,
                            $baseVariables,
                            url('/login'),
                        );

                        continue;
                    }

                    $daysRemaining = (int) now()->startOfDay()->diffInDays($endsAt->copy()->startOfDay(), false);

                    if (! in_array($daysRemaining, $reminderDays, true)) {
                        continue;
                    }

                    $queued += (int) $emails->queueOnce(
                        "subscription:{$subscription->id}:expiring:".$endsAt->timestamp.":{$daysRemaining}",
                        'subscription_expiring',
                        $recipient,
                        array_merge($baseVariables, ['days_remaining' => $daysRemaining]),
                        url('/login'),
                    );
                }
            });

        $this->info("Queued {$queued} subscription email notification(s).");

        return self::SUCCESS;
    }
}
