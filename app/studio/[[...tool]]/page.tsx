import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import StudioLoader from './StudioLoader';

export const dynamic = 'force-dynamic';

export default async function StudioPage() {
  const session = await auth();
  if (!session?.user?.isAdmin) {
    redirect('/admin/login?callbackUrl=/studio');
  }

  return <StudioLoader />;
}
