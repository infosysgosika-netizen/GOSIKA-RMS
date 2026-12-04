import { useEffect } from 'react'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { queryClient } from '@/lib/api/query-client'
import { getData } from '@/lib/api/client'
import { TooltipProvider } from '@/components/ui/tooltip'

interface PublicBranding {
  logo_url: string | null
}

function BrandingDocumentSync() {
  const { data } = useQuery({
    queryKey: ['public', 'branding'],
    queryFn: () => getData<PublicBranding>('/public/branding'),
  })

  useEffect(() => {
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (favicon) favicon.href = data?.logo_url || '/images/gosika-logo.png'
  }, [data?.logo_url])

  return null
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={250}>
        <BrandingDocumentSync />
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            style: {
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              borderRadius: '12px',
            },
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
