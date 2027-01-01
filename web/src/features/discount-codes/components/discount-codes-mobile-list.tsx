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
import type { Table as TanstackTable } from '@tanstack/react-table'
import { Database } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DISABLED_ROW_MOBILE } from '@/components/data-table'
import { MaskedValueDisplay } from '@/components/masked-value-display'
import { StatusBadge } from '@/components/status-badge'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { DISCOUNT_CODE_STATUS, DISCOUNT_CODE_STATUSES } from '../constants'
import { isDiscountCodeExpired, isTimestampExpired } from '../lib'
import type { DiscountCode } from '../types'
import { DataTableRowActions } from './data-table-row-actions'

const MOBILE_SKELETON_KEYS = [
  'discount-code-mobile-skeleton-1',
  'discount-code-mobile-skeleton-2',
  'discount-code-mobile-skeleton-3',
  'discount-code-mobile-skeleton-4',
  'discount-code-mobile-skeleton-5',
]

function DiscountCodesMobileSkeleton() {
  return (
    <div className='divide-border overflow-hidden rounded-lg border'>
      {MOBILE_SKELETON_KEYS.map((key) => (
        <div
          key={key}
          className='space-y-2 border-b px-3 py-2.5 last:border-b-0'
        >
          <div className='flex items-center justify-between'>
            <Skeleton className='h-4 w-32' />
            <Skeleton className='h-5 w-16 rounded-md' />
          </div>
          <div className='flex items-center justify-between gap-3'>
            <Skeleton className='h-7 w-44' />
            <Skeleton className='h-8 w-16' />
          </div>
          <Skeleton className='h-3 w-28' />
        </div>
      ))}
    </div>
  )
}

interface DiscountCodesMobileListProps {
  table: TanstackTable<DiscountCode>
  isLoading: boolean
}

export function DiscountCodesMobileList(props: DiscountCodesMobileListProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const rows = props.table.getRowModel().rows

  if (props.isLoading) return <DiscountCodesMobileSkeleton />

  if (!rows.length) {
    return (
      <div className='rounded-lg border p-8'>
        <Empty className='border-none p-0'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Database className='size-6' />
            </EmptyMedia>
            <EmptyTitle>{t('No Discount Codes Found')}</EmptyTitle>
            <EmptyDescription>
              {t(
                'No discount codes available. Create your first discount code to get started.'
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  return (
    <div className='divide-border overflow-hidden rounded-lg border'>
      {rows.map((row) => {
        const discountCode = row.original
        const expired = isDiscountCodeExpired(
          discountCode.expired_time,
          discountCode.status
        )
        const statusConfig = DISCOUNT_CODE_STATUSES[discountCode.status]
        const maskedCode = `${discountCode.code.slice(0, 8)}******${discountCode.code.slice(-8)}`

        return (
          <div
            key={row.id}
            className={cn(
              'bg-card space-y-2.5 border-b px-3 py-2.5 last:border-b-0',
              expired || discountCode.status !== DISCOUNT_CODE_STATUS.ENABLED
                ? DISABLED_ROW_MOBILE
                : undefined
            )}
          >
            <div className='flex items-start justify-between gap-3'>
              <div className='min-w-0'>
                <div className='truncate text-sm font-semibold'>
                  {discountCode.name || '-'}
                </div>
                <div className='text-muted-foreground text-[11px]'>
                  {t('Discount Code')}
                </div>
              </div>
              {expired ? (
                <StatusBadge
                  label={t('Expired')}
                  variant='warning'
                  copyable={false}
                />
              ) : (
                statusConfig && (
                  <StatusBadge
                    label={t(statusConfig.labelKey)}
                    variant={statusConfig.variant}
                    copyable={false}
                  />
                )
              )}
            </div>

            <div className='flex min-w-0 items-center justify-between gap-2'>
              <div className='min-w-0 flex-1 [&_button:first-child]:max-w-full [&_button:first-child]:truncate [&_button:first-child]:px-0'>
                <MaskedValueDisplay
                  label={t('Full Code')}
                  fullValue={discountCode.code}
                  maskedValue={maskedCode}
                  copyTooltip={t('Copy code')}
                  copyAriaLabel={t('Copy discount code')}
                />
              </div>
              <DataTableRowActions row={row} />
            </div>

            <div className='flex items-center justify-between gap-2 text-xs'>
              <span className='text-muted-foreground'>
                {t('{{percent}}% OFF', {
                  percent: formatNumber(discountCode.percent, locale),
                })}
              </span>
              <span className='font-medium tabular-nums'>
                {discountCode.max_uses === 0
                  ? `${formatNumber(discountCode.used_count, locale)} / ${t('Unlimited')}`
                  : `${formatNumber(discountCode.used_count, locale)} / ${formatNumber(discountCode.max_uses, locale)}`}
              </span>
            </div>

            {discountCode.expired_time > 0 && (
              <div className='flex items-center justify-between gap-2 text-xs'>
                <span className='text-muted-foreground'>{t('Expires')}</span>
                <span
                  className={cn(
                    'font-medium tabular-nums',
                    isTimestampExpired(discountCode.expired_time) &&
                      'text-destructive'
                  )}
                >
                  {new Date(
                    discountCode.expired_time * 1000
                  ).toLocaleDateString(locale)}
                </span>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
