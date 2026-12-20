import { api, deleteData, getData, patchData, postData } from '@/lib/api/client'

export interface PosCartItem {
  id: number
  product_id: number
  product_variant_id: number | null
  product_name: string
  variant_name: string | null
  sku: string | null
  barcode: string | null
  image_url: string | null
  quantity: number
  unit_price: number
  line_discount: number
  tax_rate: number
  line_total: number
}

export interface PosCartState {
  pos_session_id: number
  cart_version: number
  items: PosCartItem[]
  item_count: number
  total_quantity: number
  subtotal: number
}

export interface PairedDevice {
  id: number
  device_name: string | null
  device_type: string
  paired_at: string | null
  last_active_at: string | null
  user_id: number | null
}

export interface PosSessionState {
  id: number
  tenant_id: number
  branch_id: number
  counter_name: string
  status: string
  cart_version: number
  paired_devices: PairedDevice[]
  cart: PosCartState
}

export interface PairingResponse {
  pairing_id: number
  pos_session_id: number
  counter_name: string
  pairing_code: string
  pairing_token: string
  expires_at: string
}

export const mobileScannerApi = {
  openSession: (counterName = 'Counter 01') =>
    postData<PosSessionState>('/pos/mobile-scanner/sessions', { counter_name: counterName }),

  createPairing: (posSessionId: number) =>
    postData<PairingResponse>('/pos/mobile-scanner/pairing', { pos_session_id: posSessionId }),

  confirmPairing: (payload: {
    pairing_code?: string
    pairing_token?: string
    device_name?: string
    device_type?: string
  }) =>
    postData<{ pairing_id: number; session: PosSessionState }>('/pos/mobile-scanner/confirm', payload),

  sessionStatus: (posSessionId: number) =>
    getData<PosSessionState>('/pos/mobile-scanner/session', { pos_session_id: posSessionId }),

  disconnect: (payload: { pairing_id?: number; pos_session_id?: number }) =>
    api
      .delete<{ data: { disconnected: number } }>('/pos/mobile-scanner/disconnect', { data: payload })
      .then((r) => r.data.data),

  scan: (payload: {
    pos_session_id: number
    pairing_id?: number
    scan_event_uuid: string
    code: string
    scan_type?: 'barcode' | 'qr' | 'manual'
  }) =>
    postData<{
      duplicate: boolean
      matched_product?: {
        id: number
        name: string
        variant_id: number | null
        variant_name: string | null
        unit_price: number
        sku: string | null
      }
      cart: PosCartState
    }>('/pos/mobile-scanner/scan', payload),

  getCart: (posSessionId: number) =>
    getData<PosCartState>('/pos/mobile-scanner/cart', { pos_session_id: posSessionId }),

  updateCartItem: (id: number, quantity: number, lineDiscount = 0) =>
    patchData<PosCartState>(`/pos/mobile-scanner/cart/items/${id}`, {
      quantity,
      line_discount: lineDiscount,
    }),

  removeCartItem: (id: number) =>
    deleteData<PosCartState>(`/pos/mobile-scanner/cart/items/${id}`),

  clearCart: (posSessionId: number) =>
    postData<PosCartState>('/pos/mobile-scanner/cart/clear', { pos_session_id: posSessionId }),

  completeCheckout: (payload: {
    pos_session_id: number
    idempotency_key: string
    tax_mode?: 'inclusive' | 'exclusive'
    allow_credit?: boolean
    payments?: Array<{ method: string; amount: number; reference?: string }>
  }) => postData<any>('/pos/mobile-scanner/checkout/complete', payload),

  requestPrint: (salesDocumentId: number, posSessionId: number, printType: 'thermal_58mm' | 'thermal_80mm' | 'a4' = 'thermal_80mm') =>
    postData(`/pos/mobile-scanner/receipts/${salesDocumentId}/print`, {
      pos_session_id: posSessionId,
      print_type: printType,
    }),
}
