// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { uploadImage } from '@/modules/media/api'
import { ImageUploadField } from './ImageUploadField'

vi.mock('@/modules/media/api', () => ({
  uploadImage: vi.fn(),
}))

describe('ImageUploadField', () => {
  it('uploads the selected file and returns the tenant storage path', async () => {
    vi.mocked(uploadImage).mockResolvedValue({
      path: 'tenants/4/products/dish.webp',
      url: '/storage/tenants/4/products/dish.webp',
    })
    const onChange = vi.fn()
    const user = userEvent.setup()
    const file = new File(['image'], 'dish.webp', { type: 'image/webp' })

    render(
      <ImageUploadField
        label="Product image"
        folder="products"
        previewName="Dish"
        value=""
        onChange={onChange}
      />,
    )

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await user.upload(screen.getByLabelText('Choose product image'), file)

    await waitFor(() => {
      expect(uploadImage).toHaveBeenCalledWith(file, 'products', undefined, undefined)
      expect(onChange).toHaveBeenCalledWith('tenants/4/products/dish.webp')
    })
  })
})
