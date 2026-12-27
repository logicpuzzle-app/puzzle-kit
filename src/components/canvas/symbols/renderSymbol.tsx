import { readBoundaryRun } from '../../../constraints/helpers/boundaryRuns';
import { angleGlyph, tileGlyph } from './GeometrySymbols';
import { jointMark, readVertexSymbol, segmentLabel, turnCount } from '../../../utils/vertexClueSymbols';
import { getTextSymbolValue } from '../../../utils/textSymbols';
/**
 * Main symbol rendering function
 */

import React from 'react';
import type { SymbolProps } from './types';
import { isBattleshipSymbol } from '../../../utils/battleshipSymbols';
import { BattleshipSymbol } from './BattleshipSymbols';
import { CornerSymbol } from './CornerSymbols';
import { isCornerSymbol } from '../../../utils/cornerSymbols';

// Basic shapes
import {
  CircleSymbol,
  FilledCircleSymbol,
  DoubleCircleSymbol,
  SquareSymbol,
  RoundedSquareSymbol,
  DoubleSquareSymbol,
  TriangleSymbol,
  DiamondSymbol,
  StarSymbol,
  HexagonSymbol,
  PentagonSymbol,
  CubeSymbol,
} from './BasicSymbols';

// Marks
import {
  CrossSymbol,
  PlusSymbol,
  MinusSymbol,
  DotSymbol,
  CheckSymbol,
} from './MarkSymbols';

// Lines
import {
  LineSymbol,
  DiagonalLineSymbol,
  ArrowSymbol,
} from './LineSymbols';

// Arrow symbols (penpa-edit style)
import {
  ArrowBSymbol,
  ArrowNSymbol,
  ArrowSSymbol,
  ArrowShortSymbol,
  ArrowGPSymbol,
  ArrowCrossSymbol,
  ArrowEightSymbol,
  ArrowFourTipSymbol,
  ArrowFourEdgeSymbol,
  ArrowDoubleSymbol,
} from './ArrowSymbols';

// Special symbols
import { MineSymbol, BulbSymbol } from './SpecialSymbols';

// Text symbols
import { UnicodeSymbol, TextSymbol, UNICODE_SYMBOLS } from './TextSymbols';

// Animal icons
import {
  CatIcon,
  DogIcon,
  RabbitIcon,
  BirdIcon,
  FishIcon,
  EggIcon,
  EggFilledIcon,
  EggCrackedIcon,
  BirdhouseIcon,
  BoneIcon,
  EyeIcon,
  EyeClosedIcon,
  TreePineIcon,
  PlanetIcon,
  PersonIcon,
  FlashlightIcon,
  FryingPanIcon,
  GoatCuteIcon,
  WolfCuteIcon,
  GhostIcon,
  GhostBlackIcon,
  DraculaIcon,
  ChickenIcon,
  SkullIcon,
  ZombieIcon,
  CactusIcon,
  AlienIcon,
  CowIcon,
  PigIcon,
} from '../../icons/AnimalIcons';

// Animal symbol helper
const renderAnimalSymbol = (
  Icon: React.FC<{ size: number; color: string }>,
  { x, y, size, color, rotation }: SymbolProps
) => (
  <g transform={`translate(${x - size / 2}, ${y - size / 2})${rotation ? ` rotate(${rotation} ${size / 2} ${size / 2})` : ''}`}>
    <Icon size={size} color={color} />
  </g>
);

export const renderSymbol = (type: string, props: SymbolProps): React.ReactElement | null => {
  if (isCornerSymbol(type)) return <CornerSymbol type={type} {...props} />;
  if (isBattleshipSymbol(type)) return <BattleshipSymbol type={type} {...props} />;
  const tile = tileGlyph(type, props);
  if (tile) return tile;
  const joint = jointMark(type);
  if (joint) {
    const { x, y, size, color } = props;
    return <g transform={`translate(${x} ${y})`} data-joint={joint.label}>
      {joint.index === 0 ? <circle r={size * .17} fill={color} /> : <>
        <circle r={size * .32} fill="white" />
        <text x={0} y={0} dy=".35em" textAnchor="middle" fontWeight="bold" fontSize={size * .56} fill={color}>{joint.label}</text>
      </>}
    </g>;
  }
  const clue = readVertexSymbol(type);
  if (clue === 'acute' || clue === 'right-angle' || clue === 'obtuse' || clue === 'question')
    return angleGlyph(clue, props);
  const boundary = readBoundaryRun(type);
  const label = clue === undefined ? boundary : segmentLabel(clue);
  if (label) {
    const { x, y, size, color } = props;
    const digits = label.split(',');
    const count = digits.length;
    const r = size * (boundary ? count === 1 ? .19 : .228 : count === 1 ? .29 : .396);
    const offset = r * .42;
    return <g transform={`translate(${x} ${y})`} data-vertex-clue={clue} data-boundary-run={boundary} aria-label={label}>
      <circle r={r} fill="white" stroke={color} strokeWidth={boundary ? 1 : 1.3} />
      {digits.map((digit, i) => {
        const single = count === 1 || count === 3 && i === 0;
        const dx = single ? 0 : (i % 2 === count % 2 ? -offset : offset);
        // A diagonal pair reads as two counts, even at small scales.
        const dy = count === 1 ? 0 : count === 2 ? dx * .65 : i < count - 2 ? -offset : offset;
        return <text key={i} x={dx} y={dy} fill={color} fontSize={r * (count === 1 ? 1.56 : count === 2 ? 1.06 : .87)}
          fontWeight="bold" textAnchor="middle" dominantBaseline="central"
          fontFamily="Arial, sans-serif">{digit}</text>;
      })}
    </g>;
  }
  if (clue !== undefined) {
    const { x, y, size, color } = props;
    const turns = turnCount(clue);
    const number = typeof clue === 'number' ? clue : turns;
    const r = size * (number === undefined ? 0.17 : 0.265);
    // The white backing keeps the glyph readable over a submitted answer.
    return <g transform={`translate(${x} ${y})`} data-vertex-clue={clue}>
      {clue === 'checker' ? <>
        <rect x={-r} y={-r} width={2*r} height={2*r} fill="white" stroke="white" strokeWidth={4} />
        <rect x={-r} y={-r} width={2*r} height={2*r} fill="white" stroke={color} strokeWidth={1.25} />
        <rect x={-r} y={-r} width={r} height={r} fill={color} />
        <rect x={0} y={0} width={r} height={r} fill={color} />
      </> : <>
        {turns !== undefined ?
          <rect x={-r} y={-r} width={2*r} height={2*r} fill="white" stroke={color} strokeWidth={1.2} /> :
          <>
            <circle r={r + 1.5} fill="white" />
            <circle r={r} fill={clue === 'black' || clue === 'center' ? color : 'white'} stroke={color} strokeWidth={1.4} />
          </>}
        {number !== undefined && <text fill={color} textAnchor="middle" dominantBaseline="central"
          fontFamily="Arial, sans-serif" fontSize={size * .43}>{number}</text>}
      </>}
    </g>;
  }
  // Handle text symbols (format: text-{type}:{value})
  if (type.startsWith('text-') && type.includes(':')) {
    const text = getTextSymbolValue(type);
    return <TextSymbol {...props} text={text} />;
  }

  // Check if this symbol should be rendered as Unicode text
  if (UNICODE_SYMBOLS[type]) {
    return <UnicodeSymbol {...props} char={UNICODE_SYMBOLS[type]} />;
  }

  switch (type) {
    // Circles
    case 'circle-empty':
    case 'circle-unshade':
    case 'circle':
      return <CircleSymbol {...props} />;
    case 'circle-shade':
    case 'circle-filled':
      return <FilledCircleSymbol {...props} />;
    case 'circle-double':
      return <DoubleCircleSymbol {...props} />;

    // Squares
    case 'square':
      return <SquareSymbol {...props} />;
    case 'square-filled':
      return <SquareSymbol {...props} fillColor={props.color} />;
    case 'square-double':
      return <DoubleSquareSymbol {...props} />;
    case 'rounded-square':
      return <RoundedSquareSymbol {...props} />;
    case 'rounded-square-filled':
      return <RoundedSquareSymbol {...props} fillColor={props.color} />;

    // Triangles
    case 'triangle':
      return <TriangleSymbol {...props} />;
    case 'triangle-filled':
      return <TriangleSymbol {...props} fillColor={props.color} />;
    case 'triangle-down':
      return <TriangleSymbol {...props} rotation={180} />;
    case 'triangle-down-filled':
      return <TriangleSymbol {...props} rotation={180} fillColor={props.color} />;
    case 'triangle-right':
      return <TriangleSymbol {...props} rotation={90} />;
    case 'triangle-right-filled':
      return <TriangleSymbol {...props} rotation={90} fillColor={props.color} />;
    case 'triangle-left':
      return <TriangleSymbol {...props} rotation={-90} />;
    case 'triangle-left-filled':
      return <TriangleSymbol {...props} rotation={-90} fillColor={props.color} />;

    // Diamonds
    case 'diamond':
      return <DiamondSymbol {...props} />;
    case 'diamond-filled':
      return <DiamondSymbol {...props} fillColor={props.color} />;

    // Stars
    case 'star':
      return <StarSymbol {...props} />;
    case 'star-filled':
      return <StarSymbol {...props} fillColor={props.color} />;

    // Polygons
    case 'hexagon':
      return <HexagonSymbol {...props} />;
    case 'hexagon-filled':
      return <HexagonSymbol {...props} fillColor={props.color} />;
    case 'pentagon':
      return <PentagonSymbol {...props} />;
    case 'pentagon-filled':
      return <PentagonSymbol {...props} fillColor={props.color} />;

    // Marks
    case 'cross':
      return <CrossSymbol {...props} />;
    case 'plus':
      return <PlusSymbol {...props} />;
    case 'minus':
      return <MinusSymbol {...props} />;
    case 'dot':
      return <DotSymbol {...props} />;
    case 'dot-large':
      return <FilledCircleSymbol {...props} />;
    case 'check':
      return <CheckSymbol {...props} />;

    // Lines
    case 'line':
    case 'line-h':
      return <LineSymbol {...props} />;
    case 'line-v':
      return <LineSymbol {...props} rotation={90} />;
    case 'line-d1':
      return <DiagonalLineSymbol {...props} />;
    case 'line-d2':
      return <DiagonalLineSymbol {...props} rotation={90} />;

    // Arrow (old style - keep for compatibility)
    case 'arrow':
      return <ArrowSymbol {...props} />;

    // Penpa-edit style arrows
    // Single direction arrows
    case 'arrow_B-outline':
      return <ArrowBSymbol {...props} fillColor="#ffffff" />;
    case 'arrow_B':
      return <ArrowBSymbol {...props} />;
    case 'arrow_N':
      return <ArrowNSymbol {...props} />;
    case 'arrow_S':
      return <ArrowSSymbol {...props} />;
    case 'arrow_Short':
      return <ArrowShortSymbol {...props} />;
    case 'arrow_GP':
      return <ArrowGPSymbol {...props} />;
    case 'arrow_double':
      return <ArrowDoubleSymbol {...props} />;
    // Multi-direction arrows
    case 'arrow_cross':
      return <ArrowCrossSymbol {...props} directions={props.directions} directionAngles={props.directionAngles} />;
    case 'arrow_eight':
      return <ArrowEightSymbol {...props} directions={props.directions} directionAngles={props.directionAngles} />;
    case 'arrow_fourtip':
      return <ArrowFourTipSymbol {...props} directions={props.directions} directionAngles={props.directionAngles} />;
    case 'arrow_fouredge':
      return <ArrowFourEdgeSymbol {...props} directions={props.directions} directionAngles={props.directionAngles} />;

    // Special symbols
    case 'mine':
      return <MineSymbol {...props} />;
    case 'bulb':
      return <BulbSymbol {...props} />;
    case 'cube':
      return <CubeSymbol {...props} />;

    // Animal symbols (lucide only)
    case 'cat':
      return renderAnimalSymbol(CatIcon, props);
    case 'dog':
      return renderAnimalSymbol(DogIcon, props);
    case 'rabbit':
      return renderAnimalSymbol(RabbitIcon, props);
    case 'bird':
      return renderAnimalSymbol(BirdIcon, props);
    case 'fish':
      return renderAnimalSymbol(FishIcon, props);
    case 'egg':
      return renderAnimalSymbol(EggIcon, props);
    case 'eggFilled':
      return renderAnimalSymbol(EggFilledIcon, props);
    case 'eggCracked':
      return renderAnimalSymbol(EggCrackedIcon, props);
    case 'birdhouse':
      return renderAnimalSymbol(BirdhouseIcon, props);
    case 'bone':
      return renderAnimalSymbol(BoneIcon, props);
    case 'eye':
      return renderAnimalSymbol(EyeIcon, props);
    case 'eyeClosed':
      return renderAnimalSymbol(EyeClosedIcon, props);
    case 'treePine':
      return renderAnimalSymbol(TreePineIcon, props);
    case 'planet':
      return renderAnimalSymbol(PlanetIcon, props);
    case 'person':
      return renderAnimalSymbol(PersonIcon, props);
    case 'flashlight':
      return renderAnimalSymbol(FlashlightIcon, props);
    case 'frying-pan':
      return renderAnimalSymbol(FryingPanIcon, props);
    case 'goat':
      return renderAnimalSymbol(GoatCuteIcon, props);
    case 'wolf':
      return renderAnimalSymbol(WolfCuteIcon, props);
    case 'ghost':
      return renderAnimalSymbol(GhostIcon, props);
    case 'ghostBlack':
      return renderAnimalSymbol(GhostBlackIcon, props);
    case 'dracula':
      return renderAnimalSymbol(DraculaIcon, props);
    case 'chicken':
      return renderAnimalSymbol(ChickenIcon, props);
    case 'skull':
      return renderAnimalSymbol(SkullIcon, props);
    case 'zombie':
      return renderAnimalSymbol(ZombieIcon, props);
    case 'cactus':
      return renderAnimalSymbol(CactusIcon, props);
    case 'alien':
      return renderAnimalSymbol(AlienIcon, props);
    case 'cow':
      return renderAnimalSymbol(CowIcon, props);
    case 'pig':
      return renderAnimalSymbol(PigIcon, props);

    default:
      // For unknown symbols, try to render as a simple circle
      console.warn(`Unknown symbol type: ${type}`);
      return <CircleSymbol {...props} />;
  }
};
