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
import { zodResolver } from '@hookform/resolvers/zod'
import { type FormEvent, useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DateTimePicker } from '@/components/datetime-picker'
import {
  SideDrawerSection,
  sideDrawerContentClassName,
  sideDrawerFooterClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { handleServerError } from '@/lib/handle-server-error'
import { addTimeToDate } from '@/lib/time'

import { createDiscountCode, getDiscountCode, updateDiscountCode } from '../api'
import { SUCCESS_MESSAGES } from '../constants'
import {
  DISCOUNT_CODE_FORM_DEFAULT_VALUES,
  type DiscountCodeFormValues,
  getDiscountCodeFormSchema,
  transformDiscountCodeToFormDefaults,
  transformFormDataToPayload,
} from '../lib'
import type { DiscountCode } from '../types'
import { useDiscountCodes } from './discount-codes-provider'

type DiscountCodesMutateDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentRow?: DiscountCode
}

type DiscountCodeLoadResult =
  | { key: string; status: 'ready'; data: DiscountCode }
  | { key: string; status: 'error' }

export function DiscountCodesMutateDrawer(
  props: DiscountCodesMutateDrawerProps
) {
  const { t } = useTranslation()
  const isUpdate = !!props.currentRow
  const discountCodeId = props.currentRow?.id
  const { triggerRefresh } = useDiscountCodes()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [loadResult, setLoadResult] = useState<DiscountCodeLoadResult | null>(
    null
  )
  const [wasOpen, setWasOpen] = useState(props.open)

  if (wasOpen !== props.open) {
    setWasOpen(props.open)
    setLoadResult(null)
  }

  const form = useForm<DiscountCodeFormValues>({
    resolver: zodResolver(getDiscountCodeFormSchema(t)),
    defaultValues: DISCOUNT_CODE_FORM_DEFAULT_VALUES,
  })

  let loadKey = 'create'
  if (!props.open) {
    loadKey = 'closed'
  } else if (isUpdate && discountCodeId !== undefined) {
    loadKey = `update:${discountCodeId}`
  }

  const activeLoadResult = loadResult?.key === loadKey ? loadResult : null
  let discountCodeLoadState: 'idle' | 'loading' | 'ready' | 'error' = 'ready'
  if (!props.open) {
    discountCodeLoadState = 'idle'
  } else if (isUpdate && discountCodeId !== undefined) {
    discountCodeLoadState = activeLoadResult
      ? activeLoadResult.status
      : 'loading'
  }
  const loadedDiscountCode =
    activeLoadResult && activeLoadResult.status === 'ready'
      ? activeLoadResult.data
      : null

  // Load existing data when updating
  useEffect(() => {
    form.reset(DISCOUNT_CODE_FORM_DEFAULT_VALUES)

    if (!props.open || !isUpdate || discountCodeId === undefined) {
      return
    }

    let ignoreResult = false

    void getDiscountCode(discountCodeId)
      .then((result) => {
        if (ignoreResult) return

        if (
          !result.success ||
          !result.data ||
          result.data.id !== discountCodeId
        ) {
          setLoadResult({ key: loadKey, status: 'error' })
          handleServerError(result, t('Failed to load'))
          return
        }

        form.reset(transformDiscountCodeToFormDefaults(result.data))
        setLoadResult({
          key: loadKey,
          status: 'ready',
          data: result.data,
        })
      })
      .catch((error: unknown) => {
        if (ignoreResult) return

        setLoadResult({ key: loadKey, status: 'error' })
        handleServerError(error)
      })

    return () => {
      ignoreResult = true
    }
  }, [props.open, isUpdate, discountCodeId, form, t, loadKey])

  const isUpdateReady =
    !isUpdate ||
    (discountCodeLoadState === 'ready' &&
      loadedDiscountCode?.id === discountCodeId)
  const isLoadingDiscountCode = discountCodeLoadState === 'loading'

  const onSubmit = async (data: DiscountCodeFormValues) => {
    if (
      isUpdate &&
      (!props.currentRow || !loadedDiscountCode || !isUpdateReady)
    ) {
      return
    }

    setIsSubmitting(true)
    try {
      const basePayload = transformFormDataToPayload(data)

      if (isUpdate && props.currentRow) {
        const result = await updateDiscountCode({
          ...basePayload,
          id: props.currentRow.id,
        })
        if (result.success) {
          toast.success(t(SUCCESS_MESSAGES.DISCOUNT_CODE_UPDATED))
          props.onOpenChange(false)
          triggerRefresh()
        } else {
          handleServerError(result)
        }
      } else {
        const result = await createDiscountCode(basePayload)
        if (result.success) {
          toast.success(t(SUCCESS_MESSAGES.DISCOUNT_CODE_CREATED))
          props.onOpenChange(false)
          triggerRefresh()
        } else {
          handleServerError(result)
        }
      }
    } catch (error) {
      handleServerError(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    void form.handleSubmit(onSubmit)(event)
  }

  const handleSetExpiry = (months: number, days: number, hours: number) => {
    const newDate = addTimeToDate(months, days, hours)
    form.setValue('expired_time', newDate ?? null)
  }

  let submitButtonLabel = t('Save changes')
  if (isLoadingDiscountCode) {
    submitButtonLabel = t('Loading...')
  } else if (isSubmitting) {
    submitButtonLabel = t('Saving...')
  }

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent className={sideDrawerContentClassName('sm:max-w-[600px]')}>
        <SheetHeader className={sideDrawerHeaderClassName()}>
          <SheetTitle>
            {isUpdate ? t('Update Discount Code') : t('Create Discount Code')}
          </SheetTitle>
          <SheetDescription>
            {isUpdate
              ? t('Update the discount code by providing necessary info.')
              : t('Add a new discount code by providing necessary info.')}{' '}
            {t('Click save when you&apos;re done.')}
          </SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            id='discount-code-form'
            onSubmit={handleSubmit}
            className={sideDrawerFormClassName()}
            aria-busy={isLoadingDiscountCode}
          >
            <fieldset
              disabled={!isUpdateReady || isSubmitting}
              className='contents'
            >
              <SideDrawerSection>
                <FormField
                  control={form.control}
                  name='code'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Discount Code')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder={t('Enter a code')}
                          autoCapitalize='characters'
                          onChange={(e) =>
                            field.onChange(e.target.value.toUpperCase())
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t(
                          '1-64 characters, letters, numbers, hyphens and underscores'
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='name'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Name')}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t('Enter a name')} />
                      </FormControl>
                      <FormDescription>
                        {t('Name for this discount code (max 100 characters)')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='percent'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Percent')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          min='1'
                          max='99'
                          step='1'
                          placeholder='10'
                          onChange={(e) =>
                            field.onChange(
                              Number.parseInt(e.target.value, 10) || 0
                            )
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t('Percentage off the payment amount (1-99)')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='min_amount'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Minimum Amount')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          min='0'
                          step='1'
                          placeholder='0'
                          onChange={(e) =>
                            field.onChange(
                              Number.parseFloat(e.target.value) || 0
                            )
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t('Minimum requested top-up amount, 0 for no limit')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='max_amount'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Maximum Amount')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          min='0'
                          step='1'
                          placeholder='0'
                          onChange={(e) =>
                            field.onChange(
                              Number.parseFloat(e.target.value) || 0
                            )
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t('Maximum requested top-up amount, 0 for no limit')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='max_uses'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Max Uses')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          min='0'
                          step='1'
                          placeholder='0'
                          onChange={(e) =>
                            field.onChange(
                              Number.parseInt(e.target.value, 10) || 0
                            )
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t('Maximum number of uses, 0 for unlimited')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='expired_time'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Expiration Time')}</FormLabel>
                      <div className='flex flex-col gap-2'>
                        <FormControl>
                          <DateTimePicker
                            value={field.value ?? undefined}
                            onChange={(date) => field.onChange(date ?? null)}
                            placeholder={t('Never expires')}
                          />
                        </FormControl>
                        <div className='grid grid-cols-4 gap-1.5 sm:flex sm:gap-2'>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => handleSetExpiry(0, 0, 0)}
                          >
                            {t('Never')}
                          </Button>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => handleSetExpiry(1, 0, 0)}
                          >
                            {t('1M')}
                          </Button>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => handleSetExpiry(0, 7, 0)}
                          >
                            {t('1W')}
                          </Button>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            onClick={() => handleSetExpiry(0, 1, 0)}
                          >
                            {t('1 Day')}
                          </Button>
                        </div>
                      </div>
                      <FormDescription>
                        {t('Leave empty for never expires')}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </SideDrawerSection>
            </fieldset>
          </form>
        </Form>
        <SheetFooter className={sideDrawerFooterClassName()}>
          <SheetClose render={<Button variant='outline' />}>
            {t('Close')}
          </SheetClose>
          <Button
            form='discount-code-form'
            type='submit'
            disabled={isSubmitting || !isUpdateReady}
          >
            {submitButtonLabel}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
