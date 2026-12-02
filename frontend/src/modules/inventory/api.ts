import { getData, getPaginated, patchData, postData } from '@/lib/api/client'
import type { Ingredient, Supplier } from '@/types'
import type {
  IngredientPayload,
  PurchaseOrderPayload,
  PurchaseOrderRecord,
  RecipePayload,
  RecipeRecord,
  StockAdjustmentPayload,
  StockMovementRecord,
  StockTransferPayload,
  SupplierPayload,
  UnitOption,
  WastagePayload,
  WastageRecordItem,
} from './types'

export const inventoryApi = {
  listIngredients: (params?: object) =>
    getPaginated<Ingredient>('/inventory/ingredients', params),
  createIngredient: (payload: IngredientPayload) =>
    postData<Ingredient>('/inventory/ingredients', payload),
  updateIngredient: (id: number, payload: Partial<IngredientPayload>) =>
    patchData<Ingredient>(`/inventory/ingredients/${id}`, payload),
  units: () => getData<UnitOption[]>('/inventory/units'),

  adjustStock: (payload: StockAdjustmentPayload) =>
    postData<StockMovementRecord>('/inventory/adjustments', payload),
  transferStock: (payload: StockTransferPayload) =>
    postData<{ message: string }>('/inventory/transfers', payload),

  listRecipes: (params?: object) =>
    getPaginated<RecipeRecord>('/inventory/recipes', params),
  createRecipe: (payload: RecipePayload) =>
    postData<RecipeRecord>('/inventory/recipes', payload),
  updateRecipe: (id: number, payload: Partial<RecipePayload>) =>
    patchData<RecipeRecord>(`/inventory/recipes/${id}`, payload),

  listSuppliers: (params?: object) =>
    getPaginated<Supplier>('/inventory/suppliers', params),
  createSupplier: (payload: SupplierPayload) =>
    postData<Supplier>('/inventory/suppliers', payload),
  updateSupplier: (id: number, payload: Partial<SupplierPayload>) =>
    patchData<Supplier>(`/inventory/suppliers/${id}`, payload),

  listPurchaseOrders: (params?: object) =>
    getPaginated<PurchaseOrderRecord>('/inventory/purchase-orders', params),
  createPurchaseOrder: (payload: PurchaseOrderPayload) =>
    postData<PurchaseOrderRecord>('/inventory/purchase-orders', payload),
  receivePurchaseOrder: (id: number) =>
    postData<PurchaseOrderRecord>(`/inventory/purchase-orders/${id}/receive`),

  listMovements: (params?: object) =>
    getPaginated<StockMovementRecord>('/inventory/movements', params),

  listWastage: (params?: object) =>
    getPaginated<WastageRecordItem>('/inventory/wastage', params),
  recordWastage: (payload: WastagePayload) =>
    postData<WastageRecordItem>('/inventory/wastage', payload),
}
