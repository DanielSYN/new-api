/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  fireEvent,
  render,
  screen,
  waitFor,
  type RenderResult,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import type { DiscountCode } from '../../types'

const i18n = (await import('i18next')).default
const { I18nextProvider, initReactI18next } = await import('react-i18next')
const { Toaster, toast } = await import('sonner')
const { api } = await import('@/lib/api')
const { DiscountCodesProvider } = await import('../discount-codes-provider')
const { DiscountCodesMutateDrawer } =
  await import('../discount-codes-mutate-drawer')

await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      translation: {
        'Failed to load': 'Failed to load',
        'Loading...': 'Loading...',
        'Save changes': 'Save changes',
        'Something went wrong!': 'Something went wrong!',
      },
    },
  },
})

type ApiMethod = (url: string, data?: unknown) => Promise<{ data: unknown }>
type MockableApi = {
  get: ApiMethod
  put: ApiMethod
}
type RenderedDrawer = {
  result: RenderResult
}

const apiClient = api as unknown as MockableApi
const originalGet = apiClient.get
const originalPut = apiClient.put
const originalConsoleLog = Reflect.get(console, 'log')
let renderedDrawer: RenderedDrawer | null = null

function discountCode(id: number): DiscountCode {
  return {
    id,
    code: `SAVE${id}`,
    name: `name-${id}`,
    percent: 10,
    min_amount: 0,
    max_amount: 0,
    max_uses: 0,
    used_count: 0,
    status: 1,
    expired_time: 0,
    created_by: 1,
    created_time: 1,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve
    reject = promiseReject
  })
  return { promise, reject, resolve }
}

function drawerTree(currentRow: DiscountCode, open = true) {
  return (
    <I18nextProvider i18n={i18n}>
      <DiscountCodesProvider>
        <DiscountCodesMutateDrawer
          open={open}
          currentRow={currentRow}
          onOpenChange={() => undefined}
        />
      </DiscountCodesProvider>
      <Toaster duration={60_000} />
    </I18nextProvider>
  )
}

async function renderDrawer(currentRow: DiscountCode): Promise<void> {
  renderedDrawer = { result: render(drawerTree(currentRow)) }
}

async function rerenderDrawer(
  currentRow: DiscountCode,
  open = true
): Promise<void> {
  if (!renderedDrawer) {
    throw new Error('Expected a rendered discount code drawer')
  }
  renderedDrawer.result.rerender(drawerTree(currentRow, open))
}

function getSaveButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: 'Save changes' })
}

function getControlByLabel(labelText: string): HTMLElement {
  const label = [...document.querySelectorAll<HTMLLabelElement>('label')].find(
    (candidate) => candidate.textContent?.trim() === labelText
  )
  if (!label) {
    throw new Error(`Expected label "${labelText}"`)
  }
  const control =
    label.control ??
    label
      .closest('[data-slot="form-item"]')
      ?.querySelector<HTMLElement>('[data-slot="form-control"], input')
  if (!control) {
    throw new Error(`Expected control for label "${labelText}"`)
  }
  return control
}

function changeInput(input: HTMLElement, value: string): void {
  fireEvent.input(input, { target: { value } })
}

function submitForm(): void {
  const form = document.querySelector<HTMLFormElement>('#discount-code-form')
  if (!form) {
    throw new Error('Expected discount code form')
  }
  fireEvent.submit(form)
}

async function waitForLoadedForm(): Promise<void> {
  await waitFor(() => expect(getSaveButton()).toBeEnabled())
}

afterEach(() => {
  apiClient.get = originalGet
  apiClient.put = originalPut
  Reflect.set(console, 'log', originalConsoleLog)
  toast.dismiss()
  localStorage.clear()
  renderedDrawer = null
})

describe('discount code drawer', () => {
  test('shows the reported discount code fields', async () => {
    const original = {
      ...discountCode(1),
      percent: 25,
      min_amount: 100,
      max_amount: 500,
      max_uses: 20,
    }
    apiClient.get = async () => ({ data: { success: true, data: original } })

    await renderDrawer(original)
    await waitForLoadedForm()

    expect((getControlByLabel('Discount Code') as HTMLInputElement).value).toBe(
      'SAVE1'
    )
    expect((getControlByLabel('Name') as HTMLInputElement).value).toBe('name-1')
    expect((getControlByLabel('Percent') as HTMLInputElement).value).toBe('25')
    expect(
      (getControlByLabel('Minimum Amount') as HTMLInputElement).value
    ).toBe('100')
    expect(
      (getControlByLabel('Maximum Amount') as HTMLInputElement).value
    ).toBe('500')
    expect((getControlByLabel('Max Uses') as HTMLInputElement).value).toBe('20')
  })

  test('blocks updates and reports an error when loading rejects', async () => {
    const updates: unknown[] = []
    Reflect.set(console, 'log', () => undefined)
    apiClient.get = async () => {
      throw new Error('network failure')
    }
    apiClient.put = async (_url, data) => {
      updates.push(data)
      return { data: { success: true } }
    }

    await renderDrawer(discountCode(1))
    await waitFor(() =>
      expect(document.body).toHaveTextContent('network failure')
    )

    expect(getSaveButton()).toBeDisabled()
    submitForm()
    expect(updates).toEqual([])
  })

  test.each([
    {
      message: 'Discount code is no longer available',
      expected: 'Discount code is no longer available',
    },
    { message: undefined, expected: 'Failed to load' },
  ])(
    'blocks updates and reports the server reason or localized fallback: $expected',
    async ({ message, expected }) => {
      apiClient.get = async () => ({
        data: { success: false, message },
      })
      await renderDrawer(discountCode(1))
      await waitFor(() => expect(document.body).toHaveTextContent(expected))
      expect(getSaveButton()).toBeDisabled()
    }
  )

  test('keeps the other fields when the name changes', async () => {
    const original = { ...discountCode(1), percent: 25 }
    const updates: Array<Record<string, unknown>> = []
    apiClient.get = async () => ({ data: { success: true, data: original } })
    apiClient.put = async (_url, data) => {
      expect(data && typeof data === 'object').toBeTruthy()
      updates.push(data as Record<string, unknown>)
      return { data: { success: true, data: original } }
    }

    await renderDrawer(original)
    await waitForLoadedForm()

    changeInput(getControlByLabel('Name'), 'renamed')
    submitForm()
    await waitFor(() => expect(updates).toHaveLength(1))

    expect(updates[0]?.name).toBe('renamed')
    expect(updates[0]?.percent).toBe(25)
    expect(updates[0]?.code).toBe('SAVE1')
  })

  test('recalculates the form from the percent field and normalizes the code', async () => {
    const original = discountCode(1)
    const updates: Array<Record<string, unknown>> = []
    apiClient.get = async () => ({ data: { success: true, data: original } })
    apiClient.put = async (_url, data) => {
      expect(data && typeof data === 'object').toBeTruthy()
      updates.push(data as Record<string, unknown>)
      return { data: { success: true, data: original } }
    }

    await renderDrawer(original)
    await waitForLoadedForm()
    changeInput(getControlByLabel('Percent'), '30')
    changeInput(getControlByLabel('Discount Code'), '  sale-50  ')
    submitForm()
    await waitFor(() => expect(updates).toHaveLength(1))

    expect(updates[0]?.percent).toBe(30)
    expect(updates[0]?.code).toBe('SALE-50')
  })

  test('keeps a non-expiring code unchanged after closing an expiring code', async () => {
    const first = { ...discountCode(1), expired_time: 2000000000 }
    const second = discountCode(2)
    const detail = deferred<{ data: unknown }>()
    const updates: unknown[] = []
    apiClient.get = (url) =>
      url === '/api/discount-code/1'
        ? Promise.resolve({ data: { success: true, data: first } })
        : detail.promise
    apiClient.put = async (_url, data) => {
      updates.push(data)
      return { data: { success: true } }
    }
    await renderDrawer(first)
    await waitForLoadedForm()
    await waitFor(() => expect(screen.getByLabelText('Time')).toBeEnabled())
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])
    await rerenderDrawer(first, false)
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    await rerenderDrawer(second)
    expect(screen.getByRole('button', { name: 'Loading...' })).toBeDisabled()
    detail.resolve({ data: { success: true, data: second } })
    await waitForLoadedForm()
    expect(screen.getByRole('button', { name: 'Never expires' })).toBeVisible()
    expect(screen.getByLabelText('Time')).toBeDisabled()
    fireEvent.click(getSaveButton())
    await waitFor(() =>
      expect(updates).toEqual([
        expect.objectContaining({ id: 2, expired_time: 0 }),
      ])
    )
  })

  test.each(['Never', 'Clear'])(
    'submits a non-expiring code when its date is cleared with %s',
    async (action) => {
      const original = { ...discountCode(1), expired_time: 2000000000 }
      const updates: unknown[] = []
      apiClient.get = async () => ({ data: { success: true, data: original } })
      apiClient.put = async (_url, data) => {
        updates.push(data)
        return { data: { success: true } }
      }
      await renderDrawer(original)
      await waitForLoadedForm()
      await waitFor(() => expect(screen.getByLabelText('Time')).toBeEnabled())
      fireEvent.click(screen.getByRole('button', { name: action }))
      expect(
        screen.getByRole('button', { name: 'Never expires' })
      ).toBeVisible()
      expect(screen.getByLabelText('Time')).toBeDisabled()
      fireEvent.click(getSaveButton())
      await waitFor(() =>
        expect(updates).toEqual([
          expect.objectContaining({ id: 1, expired_time: 0 }),
        ])
      )
    }
  )

  test('ignores an older response after switching records', async () => {
    const first = discountCode(1)
    const second = discountCode(2)
    const firstRequest = deferred<{ data: unknown }>()
    const secondRequest = deferred<{ data: unknown }>()
    const requestedUrls: string[] = []
    const updates: Array<Record<string, unknown>> = []
    apiClient.get = (url) => {
      requestedUrls.push(url)
      if (url === '/api/discount-code/1') return firstRequest.promise
      if (url === '/api/discount-code/2') return secondRequest.promise
      throw new Error(`Unexpected GET ${url}`)
    }
    apiClient.put = async (_url, data) => {
      expect(data && typeof data === 'object').toBeTruthy()
      updates.push(data as Record<string, unknown>)
      return { data: { success: true, data: second } }
    }

    await renderDrawer(first)
    await rerenderDrawer(second)
    await waitFor(() => expect(requestedUrls).toContain('/api/discount-code/2'))
    secondRequest.resolve({ data: { success: true, data: second } })
    await waitForLoadedForm()

    firstRequest.resolve({ data: { success: true, data: first } })
    expect((getControlByLabel('Name') as HTMLInputElement).value).toBe('name-2')

    changeInput(getControlByLabel('Name'), 'second')
    submitForm()
    await waitFor(() => expect(updates).toHaveLength(1))

    expect(updates[0]?.id).toBe(2)
    expect(updates[0]?.code).toBe('SAVE2')
  })
})
