'use server';
// เข้าสู่ระบบแบบจำลองสำหรับช่วงพัฒนา: เก็บ id ผู้ใช้ในคุกกี้ uid
// ระบบจริงเปลี่ยนเป็นการเข้าสู่ระบบด้วย SSO ของมหาวิทยาลัย
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export async function devLogin(formData: FormData) {
  const id = String(formData.get('userId') ?? '');
  (await cookies()).set('uid', id, { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect('/');
}

export async function logout() {
  (await cookies()).delete('uid');
  redirect('/');
}
