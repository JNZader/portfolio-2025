'use client';

import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';

interface ConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'default' | 'destructive';
  isLoading?: boolean;
}

export function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText,
  cancelText,
  variant = 'default',
  isLoading = false,
}: Readonly<ConfirmationModalProps>) {
  const t = useTranslations('Modal');
  const descriptionId = useId();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} describedBy={descriptionId} size="sm">
      <div className="space-y-4">
        {variant === 'destructive' && (
          <div className="flex items-center gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/30">
            <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0" aria-hidden="true" />
            <p id={descriptionId} className="text-sm text-destructive">
              {description}
            </p>
          </div>
        )}

        {variant !== 'destructive' && (
          <p id={descriptionId} className="text-sm text-muted-foreground">
            {description}
          </p>
        )}

        <div className="flex gap-3 justify-end pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
            {cancelText ?? t('defaultCancel')}
          </Button>
          <Button type="button" variant={variant} onClick={onConfirm} disabled={isLoading}>
            {isLoading ? t('processing') : (confirmText ?? t('defaultConfirm'))}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
