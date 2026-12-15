import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { Condition, Layer, RulePredicate, Unit } from '../lib/rule-kit';

const shades = ['connected', 'noSquare', 'atLeastOne', 'touchBoundary', 'separate', 'dominoes'];
const units = ['row', 'column', 'room'] as const;

export function ConditionForm({ layers, onAdd }: { layers: Layer[]; onAdd: (c: Condition) => void }) {
  const { t } = useTranslation();
  const [layer, setLayer] = useState<Layer>(layers[0]);
  const [kind, setKind] = useState('count');
  const [group, setGroup] = useState<Unit | 'all'>('all');
  const [min, setMin] = useState('1');
  const [max, setMax] = useState('1');
  const [color, setColor] = useState('black');
  const [neighbors, setNeighbors] = useState('orthogonal');
  const target = layers.includes(layer) ? layer : layers[0];
  const options = ['count', ...(layers.includes('value') ? ['distinct'] : []), ...(layers.includes('shade') ? shades : [])];
  const type = options.includes(kind) ? kind : 'count';
  const scoped = type === 'distinct' || (type === 'count' && (target === 'shade' || target === 'value'));
  const selectedGroup = type === 'distinct' && group === 'all' ? 'row' : group;
  function add() {
    if (type === 'count') {
      onAdd({ type, layer: target, min: Number(min), max: Number(max),
        ...(scoped && selectedGroup !== 'all' && { group: selectedGroup }) });
    } else if (type === 'distinct') {
      onAdd({ type, group: selectedGroup === 'all' ? 'row' : selectedGroup });
    } else {
      const rule: RulePredicate = type === 'separate' ? { type, neighbors } : type === 'dominoes' ? { type } : { type, color };
      onAdd({ type: 'shading', rule });
    }
  }
  return <form className="condition-form" onSubmit={event => { event.preventDefault(); add(); }}>
    <label>{t('ruleDb.addRule')}
      <select value={type} onChange={event => setKind(event.target.value)} className="select-office">
        {options.map(k => <option value={k} key={k}>{t('ruleDb.condition.' + k)}</option>)}
      </select>
    </label>
    {type === 'count' && <>
      <label>{t('ruleDb.layer')}
        <select value={target} onChange={e => setLayer(e.target.value as Layer)} className="select-office">
          {layers.map(l => <option value={l} key={l}>{t('ruleDb.layer.' + l, l)}</option>)}
        </select>
      </label>
      <div className="condition-range">
        <label>{t('ruleDb.min')}<input type="number" min="0" max="65535" required value={min} className="input-office"
          onChange={e => setMin(e.target.value)} /></label>
        <label>{t('ruleDb.max')}<input type="number" min={min || 0} max="65535" required value={max} className="input-office"
          onChange={e => setMax(e.target.value)} /></label>
      </div>
    </>}
    {scoped && <label>{t('ruleDb.group')}
      <select className="select-office" value={selectedGroup} onChange={e => setGroup(e.target.value as Unit | 'all')}>
        {(type === 'distinct' ? units : ['all', ...units]).map(g =>
          <option value={g} key={g}>{t('ruleDb.group.' + g)}</option>)}
      </select>
    </label>}
    {type === 'separate' && <label>{t('ruleDb.direction')}
      <select value={neighbors} onChange={e => setNeighbors(e.target.value)} className="select-office">
        {['orthogonal', 'diagonal', 'eight', 'knight'].map(k =>
          <option value={k} key={k}>{t('ruleDb.direction.' + k)}</option>)}
      </select>
    </label>}
    {['connected', 'noSquare', 'atLeastOne', 'touchBoundary'].includes(type) && <label>{t('ruleDb.color')}
      <select value={color} onChange={e => setColor(e.target.value)} className="select-office">
        <option value="black">{t('ruleDb.black')}</option><option value="white">{t('ruleDb.white')}</option>
      </select>
    </label>}
    <button type="submit" className="btn-office"><Plus size={15} aria-hidden />{t('ruleDb.add')}</button>
  </form>;
}
