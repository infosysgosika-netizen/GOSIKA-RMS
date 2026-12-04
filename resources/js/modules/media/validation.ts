export function isValidImageReference(value: string): boolean {
  return (
    !value ||
    /^https?:\/\/\S+$/i.test(value) ||
    /^\/storage\/\S+$/i.test(value) ||
    /^tenants\/\S+$/i.test(value)
  )
}
