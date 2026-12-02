export interface RestaurantSettings {
  name: string
  logo_url: string
  phone: string
  email: string
  address: string
  currency: string
  timezone: string
}

export interface ReceiptSettings {
  header: string
  footer: string
  show_logo: boolean
  show_tax: boolean
  paper_size: '58mm' | '80mm' | 'A4'
}

export interface TaxSettings {
  tax_inclusive: boolean
  default_tax_percent: number
  service_charge_percent: number
}

export interface QrSettings {
  enabled: boolean
  payment_options: string[]
  require_customer_phone: boolean
}

export interface NotificationSettings {
  email_notifications: boolean
  in_app_notifications: boolean
  order_notifications: boolean
  inventory_notifications: boolean
}

export interface SettingsPayload {
  restaurant?: Partial<RestaurantSettings>
  receipt?: Partial<ReceiptSettings>
  tax?: Partial<TaxSettings>
  qr?: Partial<QrSettings>
  notifications?: Partial<NotificationSettings>
  [key: string]: unknown
}

export interface SettingsResponse extends SettingsPayload {
  restaurant: RestaurantSettings
  receipt: ReceiptSettings
  tax: TaxSettings
  qr: QrSettings
  notifications: NotificationSettings
}
