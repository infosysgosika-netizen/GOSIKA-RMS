const EPAY_FORM_URLS = new Set([
  'https://epay.esewa.com.np/api/epay/main/v2/form',
  'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
])

export function submitEpayForm(formUrl: string, fields: Record<string, string>) {
  if (!EPAY_FORM_URLS.has(formUrl)) {
    throw new Error('The eSewa checkout URL is not recognized.')
  }

  const form = document.createElement('form')
  form.method = 'POST'
  form.action = formUrl
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}
