import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button, FormField } from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import { uploadImage, type MediaFolder } from '@/modules/media/api'

interface ImageUploadFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  folder: MediaFolder
  previewName: string
  error?: string
  disabled?: boolean
  category?: string
  uploadEndpoint?: string
  onUploadingChange?: (uploading: boolean) => void
  className?: string
}

function getPreviewUrl(value: string): string {
  if (/^https?:\/\//i.test(value) || value.startsWith('/')) return value

  return `/storage/${value.replace(/^\/+/, '')}`
}

export function ImageUploadField({
  label,
  value,
  onChange,
  folder,
  previewName,
  error,
  disabled = false,
  category,
  uploadEndpoint,
  onUploadingChange,
  className,
}: ImageUploadFieldProps) {
  const inputId = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false)
  const previewUrl = value ? getPreviewUrl(value) : ''

  useEffect(() => setPreviewFailed(false), [previewUrl])

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (file.size > 4 * 1024 * 1024) {
      toast.error('Images must be 4 MB or smaller.')
      event.target.value = ''
      return
    }

    onUploadingChange?.(true)
    setUploading(true)
    try {
      const uploaded = await uploadImage(file, folder, category, uploadEndpoint)
      onChange(uploaded.path)
    } catch (uploadError) {
      toast.error(normalizeApiError(uploadError).message)
    } finally {
      setUploading(false)
      onUploadingChange?.(false)
      event.target.value = ''
    }
  }

  return (
    <FormField
      label={label}
      htmlFor={`${inputId}-upload`}
      error={error}
      hint="Upload a JPEG, PNG, WebP or GIF image up to 4 MB."
      className={className}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-canvas text-muted">
          {previewUrl && !previewFailed ? (
            <img
              src={previewUrl}
              alt={`${previewName || label} preview`}
              className="h-full w-full object-cover"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <ImagePlus className="h-6 w-6" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              id={`${inputId}-upload`}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              aria-label={`Choose ${label.toLowerCase()}`}
              disabled={disabled || uploading}
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={uploading}
              disabled={disabled}
              onClick={() => fileInput.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" /> Upload image
            </Button>
            {value ? (
              <Button type="button" variant="ghost" size="sm" disabled={disabled || uploading} onClick={() => onChange('')}>
                Clear image
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </FormField>
  )
}
