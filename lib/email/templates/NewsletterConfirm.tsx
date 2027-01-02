import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import type { CSSProperties } from 'react';
import { button, buttonContainer, container, footer, h1, main, text } from './email-styles';

interface NewsletterConfirmProps {
  confirmUrl: string;
  locale?: 'es' | 'en';
}

const COPY = {
  es: {
    preview: 'Confirma tu suscripción a nuestra newsletter',
    heading: 'Confirma tu Suscripción',
    body: 'Gracias por suscribirte a nuestra newsletter. Para completar tu suscripción, por favor confirma tu dirección de email haciendo click en el botón de abajo.',
    cta: 'Confirmar Suscripción',
    altLink: 'O copia y pega este enlace en tu navegador:',
    footer:
      'Este enlace expirará en 24 horas. Si no solicitaste esta suscripción, puedes ignorar este email.',
  },
  en: {
    preview: 'Confirm your newsletter subscription',
    heading: 'Confirm Your Subscription',
    body: 'Thanks for subscribing to the newsletter. To complete your subscription, please confirm your email address by clicking the button below.',
    cta: 'Confirm Subscription',
    altLink: 'Or copy and paste this link into your browser:',
    footer:
      'This link expires in 24 hours. If you did not request this subscription, you can safely ignore this email.',
  },
} as const;

// Template-specific style
const confirmLink: CSSProperties = {
  color: '#3B82F6',
  fontSize: '14px',
  textDecoration: 'underline',
  padding: '0 40px',
  marginBottom: '16px',
  wordBreak: 'break-all',
};

export default function NewsletterConfirm({
  confirmUrl,
  locale = 'es',
}: Readonly<NewsletterConfirmProps>) {
  const c = locale === 'en' ? COPY.en : COPY.es;
  return (
    <Html lang={locale}>
      <Head />
      <Preview>{c.preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>{c.heading}</Heading>

          <Text style={text}>{c.body}</Text>

          <Section style={buttonContainer}>
            <Button style={button} href={confirmUrl}>
              {c.cta}
            </Button>
          </Section>

          <Text style={text}>{c.altLink}</Text>

          <Text style={confirmLink}>{confirmUrl}</Text>

          <Text style={footer}>{c.footer}</Text>
        </Container>
      </Body>
    </Html>
  );
}
