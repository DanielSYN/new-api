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
import { api } from '@/lib/api'

import type {
  DiscountCode,
  ApiResponse,
  GetDiscountCodesParams,
  GetDiscountCodesResponse,
  SearchDiscountCodesParams,
  DiscountCodeFormData,
} from './types'

// ============================================================================
// Discount Code Management
// ============================================================================

// Get paginated discount codes list
export async function getDiscountCodes(
  params: GetDiscountCodesParams = {}
): Promise<GetDiscountCodesResponse> {
  const { p = 1, page_size = 10 } = params
  const res = await api.get(`/api/discount-code/?p=${p}&page_size=${page_size}`)
  return res.data
}

// Search discount codes by keyword
export async function searchDiscountCodes(
  params: SearchDiscountCodesParams
): Promise<GetDiscountCodesResponse> {
  const { keyword = '', status = '', p = 1, page_size = 10 } = params
  const queryParams = new URLSearchParams()
  queryParams.set('keyword', keyword)
  if (status) queryParams.set('status', status)
  queryParams.set('p', String(p))
  queryParams.set('page_size', String(page_size))
  const res = await api.get(
    `/api/discount-code/search?${queryParams.toString()}`
  )
  return res.data
}

// Get single discount code by ID
export async function getDiscountCode(
  id: number
): Promise<ApiResponse<DiscountCode>> {
  const res = await api.get(`/api/discount-code/${id}`)
  return res.data
}

// Create discount code
export async function createDiscountCode(
  data: DiscountCodeFormData
): Promise<ApiResponse<DiscountCode>> {
  const res = await api.post('/api/discount-code/', data)
  return res.data
}

// Update discount code
export async function updateDiscountCode(
  data: DiscountCodeFormData & { id: number }
): Promise<ApiResponse<DiscountCode>> {
  const res = await api.put('/api/discount-code/', data)
  return res.data
}

// Update discount code status (enable/disable)
export async function updateDiscountCodeStatus(
  id: number,
  status: number
): Promise<ApiResponse<DiscountCode>> {
  const res = await api.put('/api/discount-code/?status_only=true', {
    id,
    status,
  })
  return res.data
}

// Delete a single discount code
export async function deleteDiscountCode(id: number): Promise<ApiResponse> {
  const res = await api.delete(`/api/discount-code/${id}`)
  return res.data
}
