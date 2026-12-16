import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ANIMAL_ICON_MAP, GhostBlackIcon } from '../components/icons/AnimalIcons';
import { UNICODE_SYMBOLS, UnicodeSymbol } from '../components/canvas/symbols/TextSymbols';
import {
  CATEGORY_ICONS, CONSTRAINT_ICONS, INPUT_MODE_ICONS, SPECIAL_TOOL_ICONS,
  ArrowIcon, NumberModeIcon, PresetIcon, SurfaceIcon,
} from '../components/toolbar/RibbonIcons';

it('exposes the same tool and symbol lookups as the named components', () => {
  expect(ANIMAL_ICON_MAP.ghostBlack).toBe(GhostBlackIcon);
  expect(SPECIAL_TOOL_ICONS['special-arrow']).toBe(ArrowIcon);
  expect(CONSTRAINT_ICONS.preset).toBe(PresetIcon);
  expect(CATEGORY_ICONS.surface).toBe(SurfaceIcon);
  expect(INPUT_MODE_ICONS['number-']).toBe(NumberModeIcon);
  expect(UNICODE_SYMBOLS['arrow-up']).toBe('↑');
});

it('renders each menu entry and Unicode symbol through the exported maps', () => {
  for (const Icon of Object.values(ANIMAL_ICON_MAP)) {
    expect(renderToStaticMarkup(<Icon size={18} color="#112233" />)).toContain('<svg');
  }
  for (const group of [SPECIAL_TOOL_ICONS, CATEGORY_ICONS, CONSTRAINT_ICONS, INPUT_MODE_ICONS]) {
    for (const Icon of Object.values(group)) {
      expect(renderToStaticMarkup(<Icon size={18} />)).toContain('<svg');
    }
  }
  for (const char of Object.values(UNICODE_SYMBOLS)) {
    const svg = renderToStaticMarkup(<UnicodeSymbol x={0} y={0} size={20} rotation={0} color="#456" char={char} />);
    expect(svg).toContain('<text');
  }
});
