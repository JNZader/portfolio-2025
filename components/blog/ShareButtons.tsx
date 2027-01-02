'use client';

import { Check, Link2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

interface ShareButtonsProps {
  url: string;
}

export function ShareButtons({ url }: Readonly<ShareButtonsProps>) {
  const t = useTranslations('Blog');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const encodedUrl = encodeURIComponent(url);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const shareLinks = {
    x: `https://x.com/intent/tweet?url=${encodedUrl}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
  };

  const handleShare = (platform: keyof typeof shareLinks) => {
    globalThis.open(shareLinks[platform], '_blank', 'width=600,height=400,resizable=yes');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable (e.g. insecure context or denied permission).
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent" />
        <span className="text-sm font-medium text-muted-foreground">{t('shareArticle')}</span>
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent" />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => handleShare('x')}
          aria-label={t('shareOn', { platform: 'X' })}
          className="hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all duration-200 hover:scale-110"
        >
          <XIcon className="h-4 w-4 mr-2" />X
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => handleShare('linkedin')}
          aria-label={t('shareOn', { platform: 'LinkedIn' })}
          className="hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all duration-200 hover:scale-110"
        >
          <LinkedInIcon className="h-4 w-4 mr-2" />
          LinkedIn
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => handleShare('facebook')}
          aria-label={t('shareOn', { platform: 'Facebook' })}
          className="hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all duration-200 hover:scale-110"
        >
          <FacebookIcon className="h-4 w-4 mr-2" />
          Facebook
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={handleCopy}
          aria-label={copied ? t('linkCopied') : t('copyLink')}
          className="hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all duration-200 hover:scale-110"
        >
          {copied ? (
            <Check className="h-4 w-4 mr-2 text-success" aria-hidden="true" />
          ) : (
            <Link2 className="h-4 w-4 mr-2" aria-hidden="true" />
          )}
          {copied ? t('linkCopied') : t('copyLink')}
        </Button>
      </div>
    </div>
  );
}

// Social Icons
function XIcon({ className }: Readonly<{ className?: string }>) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <title>X</title>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LinkedInIcon({ className }: Readonly<{ className?: string }>) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <title>LinkedIn</title>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function FacebookIcon({ className }: Readonly<{ className?: string }>) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <title>Facebook</title>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  );
}
