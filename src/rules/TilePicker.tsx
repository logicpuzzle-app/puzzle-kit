import { useTranslation } from 'react-i18next';

export function TilePicker({ labels, index, choose }: {
  labels: readonly string[]; index: number; choose: (index: number) => void;
}) {
  const { t } = useTranslation();
  return <select className="rule-tile-picker" aria-label={t('ruleDb.coloredTiles')}
    value={labels[index]} onChange={event => choose(event.currentTarget.selectedIndex)}>
    {labels.map(label => <option key={label} value={label}>{label}</option>)}
  </select>;
}
