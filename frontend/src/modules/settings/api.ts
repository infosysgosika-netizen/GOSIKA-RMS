import { getData, putData } from '@/lib/api/client'
import type { SettingsPayload, SettingsResponse } from './types'

export const settingsApi = {
  get: () => getData<SettingsResponse>('/settings'),
  update: (payload: SettingsPayload) => putData<SettingsResponse>('/settings', payload),
}
