<?php

declare(strict_types=1);

namespace App\Events;

use App\Models\Order;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class OrderUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public readonly Order $order, public readonly string $event = 'updated')
    {
    }

    public function broadcastOn(): array
    {
        $channels = [
            new PrivateChannel("tenant.{$this->order->tenant_id}.branch.{$this->order->branch_id}"),
        ];

        if ($this->order->tracking_token) {
            $channels[] = new \Illuminate\Broadcasting\Channel("public.order.{$this->order->tracking_token}");
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return "order.{$this->event}";
    }

    public function broadcastWith(): array
    {
        return [
            'id' => $this->order->id,
            'number' => $this->order->number,
            'status' => $this->order->status,
            'payment_status' => $this->order->payment_status,
            'branch_id' => $this->order->branch_id,
            'table_id' => $this->order->table_id,
            'total' => (float) $this->order->total,
            'updated_at' => $this->order->updated_at?->toIso8601String(),
        ];
    }
}
