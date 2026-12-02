import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui'

interface Props {
  title: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
}

export function SettingsSection({ title, description, children, footer }: Props) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
      {footer ? <div className="flex justify-end gap-2 border-t border-line px-5 py-4">{footer}</div> : null}
    </Card>
  )
}
