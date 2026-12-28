import { useTranslation } from 'react-i18next';
import { Fragment, type Ref, type ReactNode } from 'react';
import { groupItems, paintOrder, type ItemGroup, pt, type Drawing, type Item } from './drawing';

function shape(item: Item) {
  const gray = Math.round(((100 - item.k) * 255) / 100)
    .toString(16)
    .padStart(2, '0');
  const color = '#' + gray.repeat(3);
  if (item.type === 'circle')
    return (
      <circle
        cx={item.x}
        cy={item.y}
        r={item.radius}
        strokeWidth={item.outline}
        stroke="#000"
        fill={item.transparent ? 'none' : color}
      />
    );
  if (item.type === 'text')
    return (
      <text
        x={item.x}
        y={item.y}
        textAnchor={item.anchor}
        fontFamily={item.font}
        fontSize={item.size}
        transform={item.scaleX && item.scaleX !== 1
          ? `translate(${item.x} 0) scale(${item.scaleX} 1) translate(${-item.x} 0)`
          : undefined}
        dx={item.spacing ? [0, ...Array(item.text.length - 1).fill(item.spacing)].join(' ') : undefined}
        fill={color}
        stroke={item.outline ? color : undefined}
        strokeWidth={item.outline || undefined}
        strokeLinejoin={item.outline ? 'round' : undefined}
      >
        {item.text}
      </text>
    );
  if (item.type === 'fill')
    return <rect x={item.x} y={item.y} width={item.side} height={item.side} fill={color} />;
  return (
    <path
      d={
        item.points.map((p, i) => (!i ? 'M' : item.moves?.has(i) ? ' M' : ' L') + p.join(' ')).join('') +
        (item.closed ? ' Z' : '')
      }
      stroke={item.filled ? 'none' : color}
      fill={item.filled ? color : 'none'}
      strokeWidth={item.width}
      strokeLinecap={item.roundCap ? 'round' : undefined}
      strokeLinejoin={item.join ?? 'round'}
      strokeDasharray={item.dash?.slice(0, 2).join(' ')}
      strokeDashoffset={item.dash?.[2]}
      strokeOpacity={(item.opacity ?? 100) / 100}
    />
  );
}

interface Props {
  drawing: Drawing;
  svgRef: Ref<SVGSVGElement>;
  onMark: (index: number) => void;
}

export function BoardSvg({ drawing, svgRef, onMark }: Props) {
  const { t } = useTranslation();
  const { width, height } = drawing;
  function renderGroup(id: string, { groups, items }: ItemGroup, editable: boolean): ReactNode {
    return (
      <g
        key={id}
        id={id}
        data-k={items.length && items.every((i) => i.k === items[0].k) ? items[0].k : undefined}
      >
        {[...groups].map(([key, child]) => renderGroup(id + '-' + key, child, editable))}
        {items.map((item, i) =>
          editable && item.mark !== undefined ? (
            <g key={i} data-edit="" onClick={() => onMark(item.mark!)}>
              {shape(item)}
            </g>
          ) : (
            <Fragment key={i}>{shape(item)}</Fragment>
          ),
        )}
      </g>
    );
  }
  return (
    <svg
      ref={svgRef}
      width={Number((width / pt).toFixed(6)) + 'mm'}
      height={Number((height / pt).toFixed(6)) + 'mm'}
      viewBox={'0 0 ' + width + ' ' + height}
      aria-label={t('print.boardPreview')}
    >
      {paintOrder(drawing).map(({ name, items }) => renderGroup(name, groupItems(items), name === 'problem'))}
    </svg>
  );
}
