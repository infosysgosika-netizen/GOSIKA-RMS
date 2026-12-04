<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Symfony\Component\Mime\Address;

class TransactionalEmail extends Mailable
{
    use Queueable, SerializesModels;

    public string $bodyHtml;

    public function __construct(
        public string $subjectLine,
        public string $heading,
        string $body,
        public ?string $actionUrl = null,
        public string $actionLabel = 'Open GOSIKA RMS',
        public ?string $logoUrl = null,
        public array $details = [],
        public array $items = [],
        public ?string $replyToAddress = null,
    ) {
        $this->bodyHtml = nl2br(e($body));
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: $this->subjectLine,
            replyTo: $this->replyToAddress ? [new Address($this->replyToAddress)] : [],
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.transactional',
            with: [
                'subjectLine' => $this->subjectLine,
                'heading' => $this->heading,
                'bodyHtml' => $this->bodyHtml,
                'actionUrl' => $this->actionUrl,
                'actionLabel' => $this->actionLabel,
                'logoUrl' => $this->logoUrl,
                'details' => $this->details,
                'items' => $this->items,
            ],
        );
    }
}
