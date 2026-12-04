<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Mail\TransactionalEmail;
use App\Services\PlatformMailSettings;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Mail;

class SendTransactionalEmail implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public function __construct(
        public string $recipient,
        public string $subjectLine,
        public string $heading,
        public string $body,
        public ?string $actionUrl,
        public string $actionLabel,
        public ?string $logoUrl,
        public array $details,
        public array $items,
    ) {}

    public function handle(PlatformMailSettings $mailSettings): void
    {
        $settings = $mailSettings->configure();

        $message = new TransactionalEmail(
            $this->subjectLine,
            $this->heading,
            $this->body,
            $this->actionUrl,
            $this->actionLabel,
            $this->logoUrl,
            $this->details,
            $this->items,
            $settings['reply_to'],
        );

        Mail::mailer('smtp')->to($this->recipient)->send($message);
    }
}
