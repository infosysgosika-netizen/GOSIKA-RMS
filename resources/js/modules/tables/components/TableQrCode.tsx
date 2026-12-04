import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface TableQrCodeProps {
  url: string
  label: string
  size: number
}

interface QrResult {
  url: string
  size: number
  imageUrl: string | null
  hasError: boolean
}

export function TableQrCode({ url, label, size }: TableQrCodeProps) {
  const [result, setResult] = useState<QrResult | null>(null)

  useEffect(() => {
    let active = true

    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: size * 2,
    })
      .then((dataUrl) => {
        if (active) setResult({ url, size, imageUrl: dataUrl, hasError: false })
      })
      .catch(() => {
        if (active) setResult({ url, size, imageUrl: null, hasError: true })
      })

    return () => {
      active = false
    }
  }, [url, size])

  const currentResult = result?.url === url && result.size === size ? result : null
  const frameClassName = 'flex shrink-0 items-center justify-center rounded-md border border-line bg-white p-1'

  if (currentResult?.hasError) {
    return (
      <div
        role="img"
        aria-label={`QR code for ${label} unavailable`}
        className={`${frameClassName} text-[9px] text-danger`}
        style={{ width: size, height: size }}
      >
        QR unavailable
      </div>
    )
  }

  if (!currentResult?.imageUrl) {
    return (
      <div
        aria-label={`Generating QR code for ${label}`}
        className={`${frameClassName} animate-pulse bg-soft`}
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <div className={frameClassName} style={{ width: size, height: size }}>
      <img
        src={currentResult.imageUrl}
        alt={`Unique QR code for ${label}`}
        width={size - 8}
        height={size - 8}
        className="block h-full w-full object-contain"
      />
    </div>
  )
}
