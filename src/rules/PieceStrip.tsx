import { useTranslation } from 'react-i18next';
import { dotPattern } from '../constraints/helpers/dotPatterns';
import { illustratedLists, type IllustratedList } from '../constraints/helpers/illustratedLists';

function DotTile({ name }: { name: string }) {
  const { t } = useTranslation();
  const shape = dotPattern(name);
  if (!shape) return <span>?</span>;
  const description = t('ruleDb.dotDescription', { name, dots: shape.points.join(', ') });
  return <span className="inline-flex flex-col items-center justify-center gap-0.5 leading-none">
    <svg width={24} height={36} viewBox="0 0 2 3" role="img" aria-label={description}>
      {Array.from({ length: shape.h * shape.w }, (_, i) =>
        <rect key={i} x={Math.floor(i / shape.h)} y={i % shape.h} width={1} height={1}
          fill={shape.points.includes(i + 1) ? '#172235' : 'white'} stroke="#94a3b8" strokeWidth={0.08} />)}
    </svg>
    <span className="text-xs font-semibold">{name}</span>
  </span>;
}

function Tile({ field, name }: { field: IllustratedList; name: string }) {
  if (field === 'dotPatterns') return <DotTile name={name} />;
  const shape = illustratedLists[field].shape(name);
  if (!shape) return <span>?</span>;
  const { h, w, black } = shape;
  return <span className="inline-flex flex-col items-center justify-center leading-none">
    <svg width={33} height={27} viewBox="0 0 5.5 4.5" aria-hidden="true" fill="currentColor">
      <g transform={'translate(' + ((5.5 - w) / 2) + ',' + ((4.5 - h) / 2) + ')'}>
        {black.map(([row, col]) => <rect key={row * w + col} x={col} y={row} width={1} height={1}
          stroke="white" strokeWidth={0.09} />)}
      </g>
    </svg>
    <span className="text-[10px] font-semibold">{name}</span>
  </span>;
}

export function PieceStrip({ field, list }: { field: IllustratedList; list: readonly string[] }) {
  return <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-1" data-piece-stock="">
    {list.map((name, i) => <span key={i} data-piece={name}><Tile field={field} name={name} /></span>)}
  </span>;
}

export function PiecePalette({ field, onAdd, label, used }: {
  field: IllustratedList; onAdd: (name: string) => void; label: string; used?: readonly string[];
}) {
  return <details className="min-w-0 max-w-full">
    <summary className="cursor-pointer text-xs">{label}</summary>
    <div className="mt-1 flex max-w-full flex-wrap justify-center gap-1">
      {illustratedLists[field].labels.map(name =>
        <button type="button" className="btn-office px-1 py-1" key={name} disabled={used?.includes(name)} onClick={() => onAdd(name)}>
          <Tile field={field} name={name} />
        </button>)}
    </div>
  </details>;
}
