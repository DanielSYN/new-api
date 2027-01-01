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

import type { StatusBadgeProps } from '@/components/status-badge'

// ============================================================================
// Discount Code Status Configuration
// ============================================================================

export const DISCOUNT_CODE_STATUS = {
  ENABLED: 1,
  DISABLED: 2,
} as const

export const DISCOUNT_CODE_STATUS_VALUES = Object.values(
  DISCOUNT_CODE_STATUS
).map((value) => String(value)) as `${number}`[]

// labelKey values are i18n keys; use t(config.labelKey) in components
export const DISCOUNT_CODE_STATUSES: Record<
  number,
  Pick<StatusBadgeProps, 'variant'> & {
    labelKey: string
    value: number
  }
> = {
  [DISCOUNT_CODE_STATUS.ENABLED]: {
    labelKey: 'Enabled',
    variant: 'success',
    value: DISCOUNT_CODE_STATUS.ENABLED,
  },
  [DISCOUNT_CODE_STATUS.DISABLED]: {
    labelKey: 'Disabled',
    variant: 'neutral',
    value: DISCOUNT_CODE_STATUS.DISABLED,
  },
} as const

// Virtual status filter value for expired discount codes
// Note: "Expired" is not a real DB status, it's computed from expired_time
export const DISCOUNT_CODE_FILTER_EXPIRED = 'expired'

export const DISCOUNT_CODE_FILTER_VALUES = [
  String(DISCOUNT_CODE_STATUS.ENABLED),
  String(DISCOUNT_CODE_STATUS.DISABLED),
  DISCOUNT_CODE_FILTER_EXPIRED,
] as const

export function getDiscountCodeStatusOptions(t: TFunction) {
  return [
    ...Object.values(DISCOUNT_CODE_STATUSES).map((config) => ({
      label: t(config.labelKey),
      value: String(config.value),
    })),
    {
      label: t('Expired'),
      value: DISCOUNT_CODE_FILTER_EXPIRED,
    },
  ]
}

// ============================================================================
// Validation Constants
// ============================================================================

export const DISCOUNT_CODE_PATTERN = /^[A-Z0-9_-]+$/

export const DISCOUNT_CODE_VALIDATION = {
  CODE_MIN_LENGTH: 1,
  CODE_MAX_LENGTH: 64,
  NAME_MAX_LENGTH: 100,
  PERCENT_MIN: 1,
  PERCENT_MAX: 99,
} as const

// ============================================================================
// Error Messages
// ============================================================================

// i18n keys; use t(ERROR_MESSAGES.xxx) when displaying. For form schema with interpolation use getDiscountCodeFormErrorMessages(t).
export const ERROR_MESSAGES = {
  UNEXPECTED: 'An unexpected error occurred',
  LOAD_FAILED: 'Failed to load discount codes',
  SEARCH_FAILED: 'Failed to search discount codes',
  CREATE_FAILED: 'Failed to create discount code',
  UPDATE_FAILED: 'Failed to update discount code',
  DELETE_FAILED: 'Failed to delete discount code',
  STATUS_UPDATE_FAILED: 'Failed to update discount code status',
  CODE_INVALID:
    'Discount code must be 1-64 characters and use only letters, numbers, hyphens, and underscores',
  NAME_TOO_LONG: 'Discount code name cannot exceed 100 characters',
  PERCENT_INVALID: 'Discount percent must be between 1 and 99',
  MIN_AMOUNT_NEGATIVE: 'Discount code minimum amount cannot be negative',
  MAX_AMOUNT_NEGATIVE: 'Discount code maximum amount cannot be negative',
  MAX_LESS_THAN_MIN:
    'Discount code maximum amount must be greater than or equal to the minimum amount',
  MAX_USES_NEGATIVE: 'Discount code maximum uses cannot be negative',
  EXPIRED_TIME_INVALID: 'Expiration time cannot be earlier than current time',
} as const

/** For form schema only: returns translated messages. */
export function getDiscountCodeFormErrorMessages(t: TFunction) {
  return {
    CODE_INVALID: t(ERROR_MESSAGES.CODE_INVALID),
    NAME_TOO_LONG: t(ERROR_MESSAGES.NAME_TOO_LONG),
    PERCENT_INVALID: t(ERROR_MESSAGES.PERCENT_INVALID),
    MIN_AMOUNT_NEGATIVE: t(ERROR_MESSAGES.MIN_AMOUNT_NEGATIVE),
    MAX_AMOUNT_NEGATIVE: t(ERROR_MESSAGES.MAX_AMOUNT_NEGATIVE),
    MAX_LESS_THAN_MIN: t(ERROR_MESSAGES.MAX_LESS_THAN_MIN),
    MAX_USES_NEGATIVE: t(ERROR_MESSAGES.MAX_USES_NEGATIVE),
    EXPIRED_TIME_INVALID: t(ERROR_MESSAGES.EXPIRED_TIME_INVALID),
  } as const
}

// ============================================================================
// Success Messages (i18n keys; use t(SUCCESS_MESSAGES.xxx) when displaying)
// ============================================================================

export const SUCCESS_MESSAGES = {
  DISCOUNT_CODE_CREATED: 'Discount code created successfully',
  DISCOUNT_CODE_UPDATED: 'Discount code updated successfully',
  DISCOUNT_CODE_DELETED: 'Discount code deleted successfully',
  DISCOUNT_CODE_ENABLED: 'Discount code enabled successfully',
  DISCOUNT_CODE_DISABLED: 'Discount code disabled successfully',
  COPY_SUCCESS: 'Copied to clipboard',
} as const
