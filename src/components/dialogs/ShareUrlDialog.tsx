import { Check, Copy, Link } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tryWriteText } from '../../utils/export';

interface ShareUrlDialogProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  copied?: boolean;
}

export function ShareUrlDialog({ isOpen, ...props }: ShareUrlDialogProps) {
  return isOpen ? <ShareLink key={props.url} {...props} /> : null;
}

function ShareLink({ onClose, url, copied = false }: Omit<ShareUrlDialogProps, 'isOpen'>) {
  const { t } = useTranslation();
  const [success, setSuccess] = useState(copied);
  const [pending, setPending] = useState(false);
  const popup = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const title = useId();
  const hint = useId();

  useLayoutEffect(() => {
    const dialog = popup.current!;
    dialog.showModal();
    field.current?.select();
    return () => dialog.close();
  }, []);

  async function retry() {
    setPending(true);
    const done = await tryWriteText(url);
    // Closing and reopening the dialog starts a new attempt.
    if (!popup.current) return;
    setSuccess(done);
    setPending(false);
    field.current?.focus();
    field.current?.select();
  }

  return (
    <dialog ref={popup} aria-labelledby={title} aria-describedby={hint}
      className="m-auto w-[min(32rem,92vw)] rounded-sm border border-office-border bg-white p-4 shadow-lg backdrop:bg-black/20"
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter' && !event.shiftKey && event.target === field.current) {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <h2 id={title} role="status" className={'mb-4 flex items-center gap-2 text-base font-semibold ' +
        (success ? 'text-green-700' : 'text-amber-900')}>
        {success ? <Check size={20} aria-hidden /> : <Link size={20} aria-hidden />}
        {t(success ? 'share.urlCopied' : 'share.copyFailed')}
      </h2>
      <label className="block text-xs text-office-text-secondary">
        {t('share.shareUrl')}
        <textarea ref={field} readOnly value={url} aria-describedby={hint}
          className="mt-1 block w-full h-24 p-2 text-sm font-mono border border-office-border rounded resize-none bg-gray-50 focus:outline-none focus:ring-1 focus:ring-office-accent"
          onClick={event => event.currentTarget.select()} />
      </label>
      <p id={hint} className="mt-1 mb-4 text-xs text-office-text-secondary">
        {t(success ? 'share.urlHint' : 'share.manualCopy')}
      </p>
      <div className="flex flex-wrap gap-2 justify-end border-t border-office-border pt-3">
        <button type="button" className="btn-office flex items-center gap-1" disabled={pending} onClick={retry}>
          <Copy size={16} aria-hidden />{t('share.copyAgain')}
        </button>
        <button type="button" className="btn-office-primary" onClick={onClose}>{t('action.close')}</button>
      </div>
    </dialog>
  );
}
