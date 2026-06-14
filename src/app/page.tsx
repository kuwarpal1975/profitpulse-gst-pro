import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/auth/auth-service';

export default async function RootPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('pp_token')?.value;

  if (token) {
    const payload = await verifyToken(token);
    if (payload) redirect('/dashboard');
  }

  redirect('/auth');
}
