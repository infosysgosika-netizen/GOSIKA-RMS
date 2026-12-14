import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { EsewaGatewaySettings } from '@/components/payments/EsewaGatewaySettings'

export default function PlatformPaymentGatewaysPage() {
  return (
    <div className="page-container space-y-6">
      <Link to="/platform/settings" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to platform settings
      </Link>
      <PageHeader
        eyebrow="Platform Settings"
        title="Payment gateway settings"
        description="Configure the platform-level eSewa merchant credentials used for restaurant subscription payments."
      />
      <EsewaGatewaySettings endpoint="/platform/payment-gateways/esewa" />
    </div>
  )
}
