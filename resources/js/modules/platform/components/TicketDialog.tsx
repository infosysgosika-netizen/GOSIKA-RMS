import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Checkbox, Select, Textarea } from '@/components/ui/input'
import { formatDateTime, timeAgo, titleCase } from '@/lib/utils'
import type {
  SupportTicket,
  TicketPriority,
  TicketReplyPayload,
  TicketStatus,
  UpdateTicketPayload,
} from '../types'

const STATUSES: TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed']
const PRIORITIES: TicketPriority[] = ['low', 'medium', 'high', 'urgent']

export function TicketDialog({
  open,
  onOpenChange,
  ticket,
  assignees,
  onUpdate,
  onReply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ticket: SupportTicket | null
  assignees: Array<{ id: number; name: string; email?: string }>
  onUpdate: (payload: UpdateTicketPayload) => Promise<void>
  onReply: (payload: TicketReplyPayload) => Promise<void>
}) {
  const [status, setStatus] = useState<TicketStatus>('open')
  const [priority, setPriority] = useState<TicketPriority>('medium')
  const [assigneeId, setAssigneeId] = useState('')
  const [reply, setReply] = useState('')
  const [internal, setInternal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!ticket) return
    setStatus(ticket.status)
    setPriority(ticket.priority)
    setAssigneeId(ticket.assignee?.id ? String(ticket.assignee.id) : '')
    setReply('')
    setInternal(false)
  }, [ticket])

  if (!ticket) return null

  const replies = [...(ticket.replies ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  )

  const assigneeOptions = (() => {
    const map = new Map<number, { id: number; name: string; email?: string }>()
    assignees.forEach((assignee) => map.set(assignee.id, assignee))
    if (ticket.assignee) map.set(ticket.assignee.id, ticket.assignee)
    return Array.from(map.values())
  })()

  const save = async () => {
    setSaving(true)
    try {
      await onUpdate({
        status,
        priority,
        assignee_id: assigneeId ? Number(assigneeId) : null,
      })
    } finally {
      setSaving(false)
    }
  }

  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!reply.trim()) return
    setSending(true)
    try {
      await onReply({ body: reply.trim(), internal })
      setReply('')
      setInternal(false)
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{ticket.subject}</DialogTitle>
            {ticket.reference ? <Badge variant="outline">{ticket.reference}</Badge> : null}
          </div>
          <DialogDescription>
            {ticket.restaurant_name ?? ticket.tenant?.name ?? 'General enquiry'} · opened{' '}
            {timeAgo(ticket.created_at)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Status" htmlFor="ticket-status">
            <Select
              id="ticket-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as TicketStatus)}
            >
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {titleCase(value)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Priority" htmlFor="ticket-priority">
            <Select
              id="ticket-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as TicketPriority)}
            >
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {titleCase(value)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Assignee" htmlFor="ticket-assignee">
            <Select
              id="ticket-assignee"
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
            >
              <option value="">Unassigned</option>
              {assigneeOptions.map((assignee) => (
                <option key={assignee.id} value={assignee.id}>
                  {assignee.name}
                </option>
              ))}
            </Select>
          </FormField>
        </div>

        <div className="mt-2 flex justify-end">
          <Button type="button" size="sm" variant="secondary" loading={saving} onClick={save}>
            Update ticket
          </Button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-line bg-[#FAFBF8] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-ink">
                {ticket.requester_name ?? 'Requester'}
                {ticket.requester_email ? (
                  <span className="ml-2 text-xs font-normal text-muted">{ticket.requester_email}</span>
                ) : null}
              </p>
              <span className="text-[11px] text-muted">{formatDateTime(ticket.created_at)}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
              {ticket.body || 'No description provided.'}
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] font-semibold text-ink">Conversation</p>
              <Badge variant="neutral">{replies.length} replies</Badge>
            </div>
            {replies.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-xs text-muted">
                No replies yet. Start the conversation below.
              </p>
            ) : (
              <ul className="space-y-3">
                {replies.map((item) => (
                  <li
                    key={item.id}
                    className={
                      item.internal
                        ? 'rounded-xl border border-accent/25 bg-accent-50/60 p-3.5'
                        : 'rounded-xl border border-line p-3.5'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink">
                        {item.author?.name ?? item.author_name ?? 'Support'}
                        {item.internal ? (
                          <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent-700">
                            Internal note
                          </span>
                        ) : null}
                      </p>
                      <span className="text-[11px] text-muted">{timeAgo(item.created_at)}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                      {item.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form onSubmit={sendReply} className="rounded-xl border border-line p-4">
            <FormField label="Reply" htmlFor="ticket-reply">
              <Textarea
                id="ticket-reply"
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                placeholder="Write a response to the restaurant…"
                rows={3}
              />
            </FormField>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Checkbox
                label="Internal note (hidden from the restaurant)"
                checked={internal}
                onChange={(event) => setInternal(event.target.checked)}
              />
              <Button type="submit" size="sm" loading={sending} disabled={!reply.trim()}>
                <Send className="h-3.5 w-3.5" /> Send reply
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}
