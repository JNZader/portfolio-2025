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
import { getSiteUrl } from '@/lib/config/site-url';
import { localizedPath } from '@/lib/seo/locale-url';
import {
  button,
  buttonContainer,
  callout,
  calloutText,
  container,
  footer,
  footerLink,
  h1,
  list,
  listItem,
  main,
  text,
} from './email-styles';

interface NewsletterWelcomeProps {
  unsubscribeUrl: string;
  locale?: 'es' | 'en';
}

const COPY = {
  es: {
    preview: '¡Bienvenido a nuestra newsletter!',
    heading: '¡Bienvenido! 🎉',
    intro1:
      'Tu suscripción ha sido confirmada exitosamente. Gracias por unirte a nuestra comunidad.',
    intro2:
      'A partir de ahora recibirás contenido exclusivo, actualizaciones y noticias directamente en tu inbox.',
    tipLabel: 'Consejo:',
    tipBody: 'Agrega nuestro email a tu lista de contactos para asegurar que no terminen en spam.',
    expect: '¿Qué puedes esperar?',
    items: [
      '📝 Artículos técnicos y tutoriales',
      '🚀 Actualizaciones de proyectos',
      '💡 Tips y mejores prácticas',
      '🎁 Contenido exclusivo para suscriptores',
    ],
    cta: 'Visitar el Blog',
    footerPrefix: 'Puedes darte de baja en cualquier momento haciendo ',
    footerLink: 'click aquí',
  },
  en: {
    preview: 'Welcome to our newsletter!',
    heading: 'Welcome! 🎉',
    intro1: 'Your subscription is confirmed. Thank you for joining.',
    intro2:
      'You will receive technical articles, project updates, and engineering notes in your inbox.',
    tipLabel: 'Tip:',
    tipBody: 'Add our sender address to your contacts so future emails do not land in spam.',
    expect: 'What to expect:',
    items: [
      '📝 Technical articles and deep dives',
      '🚀 Project updates',
      '💡 Engineering notes and best practices',
      '🎁 Subscriber-only updates',
    ],
    cta: 'Visit the Blog',
    footerPrefix: 'You can unsubscribe at any time by ',
    footerLink: 'clicking here',
  },
} as const;

export default function NewsletterWelcome({
  unsubscribeUrl,
  locale = 'es',
}: Readonly<NewsletterWelcomeProps>) {
  const c = locale === 'en' ? COPY.en : COPY.es;
  const blogUrl = `${getSiteUrl()}${localizedPath('/blog', locale)}`;

  return (
    <Html lang={locale}>
      <Head />
      <Preview>{c.preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>{c.heading}</Heading>

          <Text style={text}>{c.intro1}</Text>

          <Text style={text}>{c.intro2}</Text>

          <Section style={callout}>
            <Text style={calloutText}>
              💡 <strong>{c.tipLabel}</strong> {c.tipBody}
            </Text>
          </Section>

          <Text style={text}>{c.expect}</Text>

          <ul style={list}>
            {c.items.map((item) => (
              <li key={item} style={listItem}>
                {item}
              </li>
            ))}
          </ul>

          <Section style={buttonContainer}>
            <Button style={button} href={blogUrl}>
              {c.cta}
            </Button>
          </Section>

          <Text style={footer}>
            {c.footerPrefix}
            <a href={unsubscribeUrl} style={footerLink}>
              {c.footerLink}
            </a>
            {'.'}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
