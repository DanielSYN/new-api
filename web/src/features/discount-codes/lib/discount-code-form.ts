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
import type { TFunction } from 'i18next'
import { z } from 'zod'

import {
  DISCOUNT_CODE_PATTERN,
  DISCOUNT_CODE_VALIDATION,
  getDiscountCodeFormErrorMessages,
} from '../constants'
import type { DiscountCodeFormData, DiscountCode } from '../types'

// ============================================================================
// Form Schema (use getDiscountCodeFormSchema(t) in components for i18n messages)
// ============================================================================

export function getDiscountCodeFormSchema(t: TFunction) {
  const msg = getDiscountCodeFormErrorMessages(t)
  return z
    .object({
      code: z.string().superRefine((value, ctx) => {
        const normalized = value.trim().toUpperCase()
        const length = normalized.length
        if (
          length < DISCOUNT_CODE_VALIDATION.CODE_MIN_LENGTH ||
          length > DISCOUNT_CODE_VALIDATION.CODE_MAX_LENGTH ||
          !DISCOUNT_CODE_PATTERN.test(normalized)
        ) {
          ctx.addIssue({ code: 'custom', message: msg.CODE_INVALID })
        }
      }),
      name: z
        .string()
        .max(DISCOUNT_CODE_VALIDATION.NAME_MAX_LENGTH, msg.NAME_TOO_LONG),
      percent: z
        .number()
        .int(msg.PERCENT_INVALID)
        .min(DISCOUNT_CODE_VALIDATION.PERCENT_MIN, msg.PERCENT_INVALID)
        .max(DISCOUNT_CODE_VALIDATION.PERCENT_MAX, msg.PERCENT_INVALID),
      min_amount: z.number().min(0, msg.MIN_AMOUNT_NEGATIVE),
      max_amount: z.number().min(0, msg.MAX_AMOUNT_NEGATIVE),
      max_uses: z
        .number()
        .int(msg.MAX_USES_NEGATIVE)
        .min(0, msg.MAX_USES_NEGATIVE),
      expired_time: z
        .date()
        .nullable()
        .refine(
          (date) =>
            date === null ||
            Math.floor(date.getTime() / 1000) >= Math.floor(Date.now() / 1000),
          msg.EXPIRED_TIME_INVALID
        ),
    })
    .superRefine((data, ctx) => {
      if (data.max_amount > 0 && data.min_amount > data.max_amount) {
        ctx.addIssue({
          code: 'custom',
          path: ['max_amount'],
          message: msg.MAX_LESS_THAN_MIN,
        })
      }
    })
}

export type DiscountCodeFormValues = {
  code: string
  name: string
  percent: number
  min_amount: number
  max_amount: number
  max_uses: number
  expired_time: Date | null
}

// ============================================================================
// Form Defaults
// ============================================================================

export const DISCOUNT_CODE_FORM_DEFAULT_VALUES: DiscountCodeFormValues = {
  code: '',
  name: '',
  percent: 10,
  min_amount: 0,
  max_amount: 0,
  max_uses: 0,
  expired_time: null,
}

// ============================================================================
// Form Data Transformation
// ============================================================================

/**
 * Transform form data to API payload
 */
export function transformFormDataToPayload(
  data: DiscountCodeFormValues
): DiscountCodeFormData {
  return {
    code: data.code.trim().toUpperCase(),
    name: data.name.trim(),
    percent: data.percent,
    min_amount: data.min_amount,
    max_amount: data.max_amount,
    max_uses: data.max_uses,
    expired_time: data.expired_time
      ? Math.floor(data.expired_time.getTime() / 1000)
      : 0,
  }
}

/**
 * Transform discount code to form defaults
 */
export function transformDiscountCodeToFormDefaults(
  discountCode: DiscountCode
): DiscountCodeFormValues {
  return {
    code: discountCode.code,
    name: discountCode.name,
    percent: discountCode.percent,
    min_amount: discountCode.min_amount,
    max_amount: discountCode.max_amount,
    max_uses: discountCode.max_uses,
    expired_time:
      discountCode.expired_time > 0
        ? new Date(discountCode.expired_time * 1000)
        : null,
  }
}
