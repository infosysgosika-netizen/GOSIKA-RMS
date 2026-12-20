import { useEffect } from 'react'
import { Controller, useFieldArray, useForm, type Control, type FieldErrors, type FieldPath, type UseFormRegister } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ImageUploadField } from '@/components/media/ImageUploadField'
import { Layers3, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  Switch,
  Textarea,
} from '@/components/ui'
import { normalizeApiError } from '@/lib/api/client'
import type { Category, Product } from '@/types'
import { productApi, productKeys } from '@/modules/products/api'
import type { ProductPayload } from '@/modules/products/types'
import { isValidImageReference } from '@/modules/media/validation'
import { useAuthStore } from '@/stores/auth-store'
import { getIndustryFormPreset } from '@/config/industry-workspaces'

const variantSchema = z.object({
  id: z.number().optional(),
  name: z.string().trim().min(1, 'Variant name is required'),
  sku: z.string(),
  price: z.number().min(0, 'Price must be zero or more'),
  cost_price: z.number().min(0, 'Cost must be zero or more'),
})

const optionSchema = z.object({
  id: z.number().optional(),
  name: z.string().trim().min(1, 'Option name is required'),
  price: z.number().min(0, 'Price must be zero or more'),
})

const modifierSchema = z.object({
  id: z.number().optional(),
  name: z.string().trim().min(1, 'Group name is required'),
  type: z.enum(['single', 'multiple']),
  is_required: z.boolean(),
  options: z.array(optionSchema).min(1, 'Add at least one option'),
})

const schema = z.object({
  name: z.string().trim().min(2, 'Product name is required'),
  sku: z.string(),
  barcode: z.string(),
  category_id: z.number().min(1, 'Choose a category'),
  description: z.string(),
  image_url: z.string().refine(isValidImageReference, 'Upload a valid product image.'),
  price: z.number().min(0, 'Price must be zero or more'),
  cost_price: z.number().min(0, 'Cost must be zero or more'),
  tax_rate: z.number().min(0, 'Tax must be zero or more').max(100, 'Tax cannot exceed 100%'),
  preparation_time: z.number().int('Use whole minutes').min(0, 'Must be zero or more').max(600, 'That seems too long'),
  is_available: z.boolean(),
  track_stock: z.boolean(),
  variants: z.array(variantSchema),
  modifiers: z.array(modifierSchema),
})

type ProductFormValues = z.infer<typeof schema>
type ProductErrors = FieldErrors<ProductFormValues>

const DEFAULT_VALUES: ProductFormValues = {
  name: '',
  sku: '',
  barcode: '',
  category_id: 0,
  description: '',
  image_url: '',
  price: 0,
  cost_price: 0,
  tax_rate: 13,
  preparation_time: 15,
  is_available: true,
  track_stock: false,
  variants: [],
  modifiers: [],
}

function toFormValues(product?: Product | null): ProductFormValues {
  if (!product) return { ...DEFAULT_VALUES }
  return {
    name: product.name,
    sku: product.sku ?? '',
    barcode: product.barcode ?? '',
    category_id: Number(product.category_id),
    description: product.description ?? '',
    image_url: product.image_url ?? '',
    price: Number(product.price),
    cost_price: Number(product.cost_price),
    tax_rate: Number(product.tax_rate),
    preparation_time: Number(product.preparation_time),
    is_available: Boolean(product.is_available),
    track_stock: Boolean(product.track_stock),
    variants: (product.variants ?? []).map((variant) => ({
      id: variant.id,
      name: variant.name,
      sku: variant.sku ?? '',
      price: Number(variant.price),
      cost_price: Number(variant.cost_price),
    })),
    modifiers: (product.modifiers ?? []).map((group) => ({
      id: group.id,
      name: group.name,
      type: group.type,
      is_required: Boolean(group.is_required),
      options: (group.options ?? []).map((option) => ({
        id: option.id,
        name: option.name,
        price: Number(option.price),
      })),
    })),
  }
}

function toPayload(values: ProductFormValues): ProductPayload {
  return {
    name: values.name.trim(),
    sku: values.sku.trim() || null,
    barcode: values.barcode.trim() || null,
    category_id: Number(values.category_id),
    description: values.description.trim() || null,
    image_url: values.image_url.trim() || null,
    price: values.price,
    cost_price: values.cost_price,
    tax_rate: values.tax_rate,
    preparation_time: values.preparation_time,
    is_available: values.is_available,
    track_stock: values.track_stock,
    variants: values.variants.map((variant) => ({
      ...(variant.id ? { id: variant.id } : {}),
      name: variant.name.trim(),
      sku: variant.sku.trim() || null,
      price: variant.price,
      cost_price: variant.cost_price,
    })),
    modifiers: values.modifiers.map((group) => ({
      ...(group.id ? { id: group.id } : {}),
      name: group.name.trim(),
      type: group.type,
      is_required: group.is_required,
      options: group.options.map((option) => ({
        ...(option.id ? { id: option.id } : {}),
        name: option.name.trim(),
        price: option.price,
      })),
    })),
  }
}

interface ProductFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  product?: Product | null
  categories: Category[]
}

export function ProductFormDialog({ open, onOpenChange, product, categories }: ProductFormDialogProps) {
  const queryClient = useQueryClient()
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_VALUES,
  })

  const variantsArray = useFieldArray({ control, name: 'variants' })
  const modifiersArray = useFieldArray({ control, name: 'modifiers' })
  const productName = watch('name')

  useEffect(() => {
    if (open) reset(toFormValues(product))
  }, [open, product, reset])

  const mutation = useMutation({
    mutationFn: (payload: ProductPayload) =>
      product ? productApi.update(product.id, payload) : productApi.create(payload),
    onSuccess: () => {
      toast.success(product ? 'Product updated' : 'Product created')
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      onOpenChange(false)
    },
    onError: (error) => {
      const normalized = normalizeApiError(error)
      Object.entries(normalized.errors).forEach(([field, messages]) => {
        if (!messages?.[0]) return
        setError(field as FieldPath<ProductFormValues>, { type: 'server', message: messages[0] })
      })
      toast.error(normalized.message)
    },
  })

  const businessType = useAuthStore(
    (s) => (s.user?.tenant as { business_type?: string } | null | undefined)?.business_type,
  )
  const preset = getIndustryFormPreset(businessType)

  const onSubmit = (values: ProductFormValues) => mutation.mutate(toPayload(values))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="p-0">
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="border-b border-line px-6 pb-4 pt-6">
            <DialogHeader className="mb-0">
              <DialogTitle>{product ? `Edit ${preset.productTitle.toLowerCase()}` : `Add ${preset.productTitle.toLowerCase()}`}</DialogTitle>
              <DialogDescription>
                {preset.productSubtitle}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="max-h-[calc(92vh-9.5rem)] space-y-5 overflow-y-auto px-6 py-5 scrollbar-thin">
            <section className="rounded-xl border border-line bg-[#FAFBF8]/70 p-4">
              <SectionHeading
                title="Basics"
                description={preset.showPrepTime ? 'The information guests and staff see on the menu.' : 'Core item details shown on POS, invoices, and catalog.'}
              />
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField label={`${preset.productTitle} name`} required error={errors.name?.message} className="sm:col-span-2">
                  <Input placeholder={preset.productPlaceholder} invalid={Boolean(errors.name)} {...register('name')} />
                </FormField>
                <FormField label="Category" required error={errors.category_id?.message}>
                  <Select invalid={Boolean(errors.category_id)} {...register('category_id', { valueAsNumber: true })}>
                    <option value={0}>Select a category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="SKU" error={errors.sku?.message} hint={preset.skuHint}>
                  <Input placeholder={preset.skuPlaceholder} {...register('sku')} />
                </FormField>
                <FormField label="Barcode" error={errors.barcode?.message}>
                  <Input placeholder="Optional" {...register('barcode')} />
                </FormField>
                {preset.showPrepTime ? (
                  <FormField label="Preparation time (min)" error={errors.preparation_time?.message}>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      invalid={Boolean(errors.preparation_time)}
                      {...register('preparation_time', { valueAsNumber: true })}
                    />
                  </FormField>
                ) : null}
                <FormField label="Description" className="sm:col-span-2 lg:col-span-3">
                  <Textarea
                    rows={2}
                    placeholder={preset.descriptionPlaceholder}
                    {...register('description')}
                  />
                </FormField>
                <Controller
                  control={control}
                  name="image_url"
                  render={({ field }) => (
                    <ImageUploadField
                      label="Product image"
                      folder="products"
                      previewName={productName}
                      value={field.value}
                      onChange={field.onChange}
                      error={errors.image_url?.message}
                      className="sm:col-span-2 lg:col-span-3"
                    />
                  )}
                />
              </div>

              <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Selling price" required error={errors.price?.message}>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    invalid={Boolean(errors.price)}
                    {...register('price', { valueAsNumber: true })}
                  />
                </FormField>
                <FormField label="Cost price" error={errors.cost_price?.message}>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    invalid={Boolean(errors.cost_price)}
                    {...register('cost_price', { valueAsNumber: true })}
                  />
                </FormField>
                <FormField label="Tax rate (%)" error={errors.tax_rate?.message}>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    inputMode="decimal"
                    invalid={Boolean(errors.tax_rate)}
                    {...register('tax_rate', { valueAsNumber: true })}
                  />
                </FormField>
                <div className="flex flex-col justify-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
                  <Controller
                    control={control}
                    name="is_available"
                    render={({ field }) => (
                      <Switch
                        checked={field.value}
                        onChange={field.onChange}
                        label="Available"
                        description={preset.availableHint}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name="track_stock"
                    render={({ field }) => (
                      <Switch
                        checked={field.value}
                        onChange={field.onChange}
                        label="Track stock"
                        description={preset.trackStockHint}
                      />
                    )}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-line bg-[#FAFBF8]/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <SectionHeading
                  icon={<Layers3 className="h-4 w-4" />}
                  title="Variants"
                  description={preset.variantDescription}
                />
                <Button type="button" variant="secondary" size="sm" onClick={() => variantsArray.append({ name: '', sku: '', price: 0, cost_price: 0 })}>
                  <Plus className="h-3.5 w-3.5" /> Add variant
                </Button>
              </div>

              {variantsArray.fields.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-line bg-surface px-4 py-5 text-center text-xs text-muted">
                  No variants — the base price applies to every sale.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {variantsArray.fields.map((field, index) => (
                    <div key={field.id} className="rounded-lg border border-line bg-surface p-3">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_auto]">
                        <FormField label="Variant name" error={errors.variants?.[index]?.name?.message}>
                          <Input
                            placeholder={preset.variantPlaceholder}
                            invalid={Boolean(errors.variants?.[index]?.name)}
                            {...register(`variants.${index}.name`)}
                          />
                        </FormField>
                        <FormField label="SKU" error={errors.variants?.[index]?.sku?.message}>
                          <Input placeholder="Optional" {...register(`variants.${index}.sku`)} />
                        </FormField>
                        <FormField label="Price" error={errors.variants?.[index]?.price?.message}>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            invalid={Boolean(errors.variants?.[index]?.price)}
                            {...register(`variants.${index}.price`, { valueAsNumber: true })}
                          />
                        </FormField>
                        <FormField label="Cost" error={errors.variants?.[index]?.cost_price?.message}>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            invalid={Boolean(errors.variants?.[index]?.cost_price)}
                            {...register(`variants.${index}.cost_price`, { valueAsNumber: true })}
                          />
                        </FormField>
                        <div className="flex items-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-danger hover:bg-red-50"
                            onClick={() => variantsArray.remove(index)}
                            aria-label="Remove variant"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {preset.showModifiers ? (
            <section className="rounded-xl border border-line bg-[#FAFBF8]/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <SectionHeading
                  icon={<SlidersHorizontal className="h-4 w-4" />}
                  title="Modifiers"
                  description="Add-ons and choices such as spice level or extras."
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    modifiersArray.append({
                      name: '',
                      type: 'single',
                      is_required: false,
                      options: [{ name: '', price: 0 }],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add group
                </Button>
              </div>

              {errors.modifiers?.root?.message || errors.modifiers?.message ? (
                <p className="mt-3 text-xs font-medium text-danger">
                  {errors.modifiers?.root?.message ?? errors.modifiers?.message}
                </p>
              ) : null}

              {modifiersArray.fields.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-line bg-surface px-4 py-5 text-center text-xs text-muted">
                  No modifier groups yet.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  {modifiersArray.fields.map((field, index) => (
                    <ModifierGroupCard
                      key={field.id}
                      index={index}
                      control={control}
                      register={register}
                      errors={errors}
                      onRemove={() => modifiersArray.remove(index)}
                    />
                  ))}
                </div>
              )}
            </section>
            ) : null}
          </div>

          <DialogFooter className="border-t border-line px-6 py-4">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              {product ? 'Save changes' : `Create ${preset.productTitle.toLowerCase()}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SectionHeading({
  title,
  description,
  icon,
}: {
  title: string
  description?: string
  icon?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-2.5">
      {icon ? <span className="mt-0.5 text-forest">{icon}</span> : null}
      <div>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </div>
    </div>
  )
}

function ModifierGroupCard({
  index,
  control,
  register,
  errors,
  onRemove,
}: {
  index: number
  control: Control<ProductFormValues>
  register: UseFormRegister<ProductFormValues>
  errors: ProductErrors
  onRemove: () => void
}) {
  const optionsArray = useFieldArray({ control, name: `modifiers.${index}.options` })
  const groupErrors = errors.modifiers?.[index]

  return (
    <div className="rounded-lg border border-line bg-surface p-3.5">
      <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr_auto_auto]">
        <FormField label="Group name" error={groupErrors?.name?.message}>
          <Input
            placeholder="e.g. Spice level"
            invalid={Boolean(groupErrors?.name)}
            {...register(`modifiers.${index}.name`)}
          />
        </FormField>
        <FormField label="Selection">
          <Select {...register(`modifiers.${index}.type`)}>
            <option value="single">Single choice</option>
            <option value="multiple">Multiple choice</option>
          </Select>
        </FormField>
        <div className="flex items-end pb-2.5">
          <Checkbox label="Required" {...register(`modifiers.${index}.is_required`)} />
        </div>
        <div className="flex items-end">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-danger hover:bg-red-50"
            onClick={onRemove}
            aria-label="Remove modifier group"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="mt-3 rounded-md border border-line/80 bg-[#FAFBF8] p-2.5">
        <div className="flex items-center justify-between px-1 pb-2">
          <p className="text-2xs font-semibold uppercase tracking-[0.06em] text-muted">Options</p>
          <button
            type="button"
            onClick={() => optionsArray.append({ name: '', price: 0 })}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-forest hover:underline"
          >
            <Plus className="h-3 w-3" /> Add option
          </button>
        </div>
        <div className="space-y-2">
          {optionsArray.fields.map((option, optionIndex) => (
            <div key={option.id} className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
              <Input
                placeholder="Option name"
                invalid={Boolean(groupErrors?.options?.[optionIndex]?.name)}
                {...register(`modifiers.${index}.options.${optionIndex}.name`)}
              />
              <Input
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                placeholder="Extra price"
                invalid={Boolean(groupErrors?.options?.[optionIndex]?.price)}
                {...register(`modifiers.${index}.options.${optionIndex}.price`, { valueAsNumber: true })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted hover:bg-red-50 hover:text-danger"
                onClick={() => optionsArray.remove(optionIndex)}
                disabled={optionsArray.fields.length <= 1}
                aria-label="Remove option"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
        {groupErrors?.options?.root?.message || groupErrors?.options?.message ? (
          <p className="mt-2 px-1 text-xs font-medium text-danger">
            {groupErrors?.options?.root?.message ?? groupErrors?.options?.message}
          </p>
        ) : null}
      </div>
    </div>
  )
}
