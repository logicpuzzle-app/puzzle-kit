import { illustratedLists, type IllustratedList } from '../constraints/helpers/illustratedLists';

function Tile({ field, name }: { field: IllustratedList; name: string }) {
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

export function PiecePalette({ field, onAdd, label }: { field: IllustratedList; onAdd: (name: string) => void; label: string }) {
  return <details className="min-w-0 max-w-full">
    <summary className="cursor-pointer text-xs">{label}</summary>
    <div className="mt-1 flex max-w-full flex-wrap justify-center gap-1">
      {illustratedLists[field].labels.map(name =>
        <button type="button" className="btn-office px-1 py-1" key={name} onClick={() => onAdd(name)}>
          <Tile field={field} name={name} />
        </button>)}
    </div>
  </details>;
}
