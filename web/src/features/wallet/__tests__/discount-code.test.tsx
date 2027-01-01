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
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { useState } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

import { PaymentConfirmDialog } from '../components/dialogs/payment-confirm-dialog'
import { RechargeFormCard } from '../components/recharge-form-card'
import { normalizeDiscountCode } from '../lib/payment'
import type { TopupInfo } from '../types'

const i18n = createInstance()
await i18n
  .use(initReactI18next)
  .init({ lng: 'en', resources: { en: { translation: {} } } })

const configurableTopupInfo: TopupInfo = {
  enable_online_topup: true,
  enable_stripe_topup: false,
  pay_methods: [],
  min_topup: 1,
  stripe_min_topup: 1,
  amount_options: [],
  discount: {},
}

function DiscountCodeHarness(props: { error?: string | null }) {
  const [discountCode, setDiscountCode] = useState('')
  return (
    <RechargeFormCard
      topupInfo={configurableTopupInfo}
      presetAmounts={[]}
      selectedPreset={null}
      topupAmount={1}
      paymentAmount={1}
      calculating={false}
      discountCode={discountCode}
      discountCodeError={props.error}
      onDiscountCodeChange={(code) =>
        setDiscountCode(normalizeDiscountCode(code))
      }
      onPaymentMethodSelect={vi.fn()}
      paymentLoading={null}
      redemptionCode=''
      redeeming={false}
      onSelectPreset={vi.fn()}
      onTopupAmountChange={vi.fn()}
      onRedemptionCodeChange={vi.fn()}
      onRedeem={vi.fn()}
    />
  )
}

describe('wallet discount code', () => {
  it('normalizes a typed discount code before quoting', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <DiscountCodeHarness />
      </I18nextProvider>
    )
    const input = screen.getByLabelText('Discount Code')
    expect(input).toHaveAttribute('placeholder', 'Enter discount code')
    expect(input).not.toHaveAttribute('aria-invalid', 'true')

    fireEvent.change(input, { target: { value: '  save-10  ' } })

    expect(input).toHaveValue('SAVE-10')
  })

  it('reports a quote error inline and clears it after the code is accepted', () => {
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <DiscountCodeHarness error='Invalid discount code' />
      </I18nextProvider>
    )
    const input = screen.getByLabelText('Discount Code')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'discount-code-error')
    const error = document.querySelector<HTMLElement>('#discount-code-error')
    expect(error).toHaveAttribute('role', 'alert')
    expect(error).toHaveTextContent('Invalid discount code')

    rerender(
      <I18nextProvider i18n={i18n}>
        <DiscountCodeHarness error={null} />
      </I18nextProvider>
    )
    expect(input).toHaveAttribute('aria-invalid', 'false')
    expect(input).not.toHaveAttribute('aria-describedby')
    expect(screen.queryByText('Invalid discount code')).not.toBeInTheDocument()
  })

  it('omits the discount code input when only fixed Creem products are available', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <RechargeFormCard
          topupInfo={{
            ...configurableTopupInfo,
            enable_online_topup: false,
          }}
          presetAmounts={[]}
          selectedPreset={null}
          topupAmount={1}
          paymentAmount={1}
          calculating={false}
          discountCode='SAVE-10'
          onDiscountCodeChange={vi.fn()}
          onPaymentMethodSelect={vi.fn()}
          paymentLoading={null}
          redemptionCode=''
          redeeming={false}
          onSelectPreset={vi.fn()}
          onTopupAmountChange={vi.fn()}
          onRedemptionCodeChange={vi.fn()}
          onRedeem={vi.fn()}
          enableCreemTopup
          creemProducts={[
            {
              name: 'Starter',
              productId: 'prod_1',
              price: 10,
              quota: 500000,
              currency: 'USD',
            },
          ]}
          onCreemProductSelect={vi.fn()}
        />
      </I18nextProvider>
    )

    expect(screen.queryByLabelText('Discount Code')).not.toBeInTheDocument()
  })

  it('shows the applied discount code in the payment confirmation dialog', () => {
    const props = {
      open: true,
      onOpenChange: vi.fn(),
      onConfirm: vi.fn(),
      topupAmount: 10,
      paymentAmount: 9,
      paymentMethod: { name: 'Alipay', type: 'alipay' },
      calculating: false,
      processing: false,
    }
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <PaymentConfirmDialog {...props} discountCode='SAVE-10' />
      </I18nextProvider>
    )
    expect(screen.getByText('Discount Code')).toBeVisible()
    expect(screen.getByText('SAVE-10')).toBeVisible()

    rerender(
      <I18nextProvider i18n={i18n}>
        <PaymentConfirmDialog {...props} />
      </I18nextProvider>
    )
    expect(screen.queryByText('Discount Code')).not.toBeInTheDocument()
  })
})
