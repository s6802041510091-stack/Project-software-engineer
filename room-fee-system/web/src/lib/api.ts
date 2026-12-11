// เรียก API จากฝั่งเซิร์ฟเวอร์ของ Next (Server Components) โดยส่งคุกกี้ของผู้ใช้ต่อไปด้วย
import { cookies } from 'next/headers';
import type { User } from './types';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string): Promise<T> {
  const cookie = (await cookies()).toString();
  const res = await fetch(`${API}${path}`, { headers: { cookie }, cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText);
  return data as T;
}

export async function getMe() {
  try {
    return await api<User | null>('/auth/me');
  } catch {
    return null;
  }
}
