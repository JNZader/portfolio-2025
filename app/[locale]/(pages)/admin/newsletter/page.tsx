import { ArrowLeft } from 'lucide-react';
import { redirect } from 'next/navigation';
import { NewsletterBroadcaster } from '@/components/admin/NewsletterBroadcaster';
import { Button } from '@/components/ui/button';
import Container from '@/components/ui/Container';
import { Link } from '@/i18n/navigation';
import { auth } from '@/lib/auth';

export const maxDuration = 60;

export default async function AdminNewsletterPage() {
  const session = await auth();

  if (!session?.user) {
    redirect('/admin/login');
  }

  if (!session.user.isAdmin) {
    redirect('/admin/unauthorized');
  }

  return (
    <Container className="py-8">
      <div className="mb-6">
        <Button asChild variant="ghost" className="pl-0 gap-2 mb-4">
          <Link href="/admin">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Volver al Dashboard
          </Link>
        </Button>
        <h1 className="text-3xl font-bold text-foreground">Gestión de Newsletter</h1>
        <p className="mt-1 text-muted-foreground">
          Envía actualizaciones a todos tus suscriptores activos.
        </p>
      </div>

      <NewsletterBroadcaster />
    </Container>
  );
}
