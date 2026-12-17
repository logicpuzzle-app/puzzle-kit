import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { concentricClue } from '../../../constraints/helpers/runValues';

export function ConcentricEntry({ value, submit }: { value: string; submit: (text: string) => boolean }) {
  const { t } = useTranslation();
  const [inner, outer] = value.split('/');
  const [near, setNear] = useState(inner);
  const [far, setFar] = useState(outer ?? '');
  const [error, setError] = useState(false);
  const apply = () => {
    if (!near.trim() && !far.trim()) return submit('');
    // A separator typed inside a field must not change the other field.
    const pair = concentricClue(near + '/' + far);
    return !!pair && submit(pair.text);
  };
  return <form className="space-y-1" onSubmit={e => {
    e.preventDefault();
    setError(!apply());
  }}>
    <div className="grid grid-cols-2 gap-2">
      <label>{t('ruleDb.innerRuns')}
        <input type="text" className="input-office w-full" placeholder="1,2" maxLength={32}
          value={near} onChange={e => { setNear(e.target.value); setError(false); }} />
      </label>
      <label>{t('ruleDb.outerRuns')}
        <input type="text" className="input-office w-full" placeholder="1,2,3" maxLength={48}
          value={far} onChange={e => { setFar(e.target.value); setError(false); }} />
      </label>
    </div>
    {error && <p role="alert">{t('ruleDb.invalidClue')}</p>}
    <div className="flex gap-2">
      <button type="submit" className="btn-office">{t('kakuro.apply')}</button>
      <button type="button" className="btn-office" disabled={!value}
        onClick={() => { if (submit('')) setError(false); }}>{t('ruleDb.clearRings')}</button>
    </div>
  </form>;
}
