import { apiClient } from '@/shared/lib/api'
import type { User } from '@/shared/types/models'

interface AuthResponse {
  user: User
  access: string
}

// Step 1 of signup: emails a 6-digit OTP. Never returns the code itself.
export async function sendOtp(payload: {
  email: string
  full_name: string
  password: string
}): Promise<{ detail: string }> {
  const res = await apiClient.post<{ detail: string }>('/auth/send-otp/', payload)
  return res.data
}

// Step 2 of signup: verifies the OTP and creates the account.
export async function verifyOtp(payload: {
  email: string
  otp_code: string
}): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>('/auth/verify-otp/', payload)
  return res.data
}


export async function login(payload: {
  email: string
  password: string
}): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>('/auth/login/', payload)
  return res.data
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout/')
}

export async function refreshToken(): Promise<{ access: string }> {
  const res = await apiClient.post<{ access: string }>('/auth/refresh/')
  return res.data
}

export async function getMe(): Promise<User> {
  const res = await apiClient.get<User>('/auth/me/')
  return res.data
}
