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
import type { ColumnDef } from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'

import { MaskedValueDisplay } from '@/components/masked-value-display'
import { StatusBadge } from '@/components/status-badge'
import { TableId } from '@/components/table-id'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatTimestampToDate } from '@/lib/format'

import {
  DISCOUNT_CODE_FILTER_EXPIRED,
  DISCOUNT_CODE_STATUSES,
} from '../constants'
import { isDiscountCodeExpired, isTimestampExpired } from '../lib'
import type { DiscountCode } from '../types'
import { DataTableRowActions } from './data-table-row-actions'

export function useDiscountCodesColumns(): ColumnDef<DiscountCode>[] {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return [
    {
      accessorKey: 'id',
      header: t('ID'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        return (
          <TableId value={row.getValue('id') as number} className='w-[60px]' />
        )
      },
      size: 80,
    },
    {
      id: 'code',
      accessorKey: 'code',
      header: t('Discount Code'),
      cell: function CodeCell({ row }) {
        const discountCode = row.original
        const code = discountCode.code
        const maskedCode = `${code.slice(0, 8)}${'*'.repeat(16)}${code.slice(-8)}`

        return (
          <MaskedValueDisplay
            label={t('Full Code')}
            fullValue={code}
            maskedValue={maskedCode}
            copyTooltip={t('Copy code')}
            copyAriaLabel={t('Copy discount code')}
          />
        )
      },
      enableSorting: false,
      size: 280,
    },
    {
      accessorKey: 'name',
      header: t('Name'),
      meta: { mobileTitle: true },
      cell: ({ row }) => (
        <span className='font-medium'>{row.getValue('name')}</span>
      ),
      size: 180,
    },
    {
      accessorKey: 'percent',
      header: t('Percent'),
      cell: ({ row }) => {
        const percent = row.getValue('percent') as number
        return (
          <StatusBadge
            label={t('{{percent}}% OFF', {
              percent: formatNumber(percent, locale),
            })}
            variant='neutral'
            copyable={false}
            className='-ml-1.5'
          />
        )
      },
      size: 110,
    },
    {
      id: 'amount',
      header: t('Amount Range'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        const discountCode = row.original
        const minAmount = discountCode.min_amount
        const maxAmount = discountCode.max_amount
        if (minAmount === 0 && maxAmount === 0) {
          return (
            <span className='text-muted-foreground text-sm'>
              {t('No limit')}
            </span>
          )
        }
        if (maxAmount === 0) {
          return (
            <span className='font-mono text-sm'>
              {`\u2265 ${formatNumber(minAmount, locale)}`}
            </span>
          )
        }
        if (minAmount === 0) {
          return (
            <span className='font-mono text-sm'>
              {`\u2264 ${formatNumber(maxAmount, locale)}`}
            </span>
          )
        }
        return (
          <span className='font-mono text-sm'>
            {`${formatNumber(minAmount, locale)} - ${formatNumber(maxAmount, locale)}`}
          </span>
        )
      },
      size: 160,
    },
    {
      id: 'usage',
      header: t('Usage'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        const discountCode = row.original
        const usage =
          discountCode.max_uses === 0
            ? `${formatNumber(discountCode.used_count, locale)} / ${t('Unlimited')}`
            : `${formatNumber(discountCode.used_count, locale)} / ${formatNumber(discountCode.max_uses, locale)}`
        return <span className='font-mono text-sm tabular-nums'>{usage}</span>
      },
      size: 140,
    },
    {
      accessorKey: 'status',
      header: t('Status'),
      meta: { mobileBadge: true },
      cell: ({ row }) => {
        const discountCode = row.original
        const statusValue = row.getValue('status') as number

        if (isDiscountCodeExpired(discountCode.expired_time, statusValue)) {
          return (
            <StatusBadge
              label={t('Expired')}
              variant='warning'
              copyable={false}
              className='-ml-1.5'
            />
          )
        }

        const statusConfig = DISCOUNT_CODE_STATUSES[statusValue]

        if (!statusConfig) {
          return null
        }

        return (
          <StatusBadge
            label={t(statusConfig.labelKey)}
            variant={statusConfig.variant}
            copyable={false}
            className='-ml-1.5'
          />
        )
      },
      filterFn: (row, id, value) => {
        const discountCode = row.original
        const statusValue = row.getValue(id) as number

        if (value.includes(DISCOUNT_CODE_FILTER_EXPIRED)) {
          if (isDiscountCodeExpired(discountCode.expired_time, statusValue)) {
            return true
          }
        }

        return value.includes(String(statusValue))
      },
      size: 120,
    },
    {
      accessorKey: 'expired_time',
      header: t('Expires'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        const expiredTime = row.getValue('expired_time') as number
        if (expiredTime === 0) {
          return (
            <StatusBadge
              label={t('Never')}
              variant='neutral'
              copyable={false}
              className='-ml-1.5'
            />
          )
        }
        const isExpired = isTimestampExpired(expiredTime)
        return (
          <div
            className={`min-w-[160px] font-mono text-sm ${isExpired ? 'text-destructive' : ''}`}
          >
            {formatTimestampToDate(expiredTime)}
          </div>
        )
      },
      size: 180,
    },
    {
      accessorKey: 'created_time',
      header: t('Created'),
      meta: { mobileHidden: true },
      cell: ({ row }) => {
        return (
          <div className='min-w-[160px] font-mono text-sm'>
            {formatTimestampToDate(row.getValue('created_time'))}
          </div>
        )
      },
      size: 180,
    },
    {
      id: 'actions',
      header: () => t('Actions'),
      cell: ({ row }) => <DataTableRowActions row={row} />,
      meta: { pinned: 'right' as const },
    },
  ]
}
