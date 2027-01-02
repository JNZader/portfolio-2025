import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import { callout, calloutText, container, footer, h1, main, text } from './email-styles';

interface ContactConfirmProps {
  name: string;
  locale?: 'es' | 'en';
}

const COPY = {
  es: {
    preview: 'Confirmación de mensaje recibido',
    heading: '¡Mensaje Recibido!',
    greeting: (name: string) => `Hola ${name},`,
    received: 'Gracias por contactarme. He recibido tu mensaje y te responderé lo antes posible.',
    eta: 'Normalmente respondo en un plazo de 24-48 horas hábiles.',
    tipLabel: 'Consejo:',
    tipBody: 'Revisa tu carpeta de spam por si mi respuesta termina ahí.',
    closing: 'Saludos,',
    footer: 'Si no enviaste este mensaje, puedes ignorar este email.',
  },
  en: {
    preview: 'Message received confirmation',
    heading: 'Message Received!',
    greeting: (name: string) => `Hi ${name},`,
    received:
      'Thank you for reaching out. I have received your message and will reply as soon as possible.',
    eta: 'I usually respond within 24–48 business hours.',
    tipLabel: 'Tip:',
    tipBody: 'Check your spam folder in case my reply ends up there.',
    closing: 'Best regards,',
    footer: 'If you did not send this message, you can safely ignore this email.',
  },
} as const;

export default function ContactConfirm({ name, locale = 'es' }: Readonly<ContactConfirmProps>) {
  const c = locale === 'en' ? COPY.en : COPY.es;
  return (
    <Html lang={locale}>
      <Head />
      <Preview>{c.preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>{c.heading}</Heading>

          <Text style={text}>{c.greeting(name)}</Text>

          <Text style={text}>{c.received}</Text>

          <Text style={text}>{c.eta}</Text>

          <Section style={callout}>
            <Text style={calloutText}>
              💡 <strong>{c.tipLabel}</strong> {c.tipBody}
            </Text>
          </Section>

          <Text style={text}>
            {c.closing}
            <br />
            Javier Zader
          </Text>

          <Text style={footer}>{c.footer}</Text>
        </Container>
      </Body>
    </Html>
  );
}
