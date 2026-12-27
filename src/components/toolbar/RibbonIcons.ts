import type { FC } from 'react';
import * as Icons from './RibbonIconComponents';

export * from './RibbonIconComponents';

type RibbonIcon = FC<{ size?: number; className?: string }>;

// Map tool IDs to SVG icons
export const SPECIAL_TOOL_ICONS: Record<string, RibbonIcon> = {
  'special-thermo': Icons.ThermoIcon,
  'special-arrow': Icons.ArrowIcon,
  'special-cage': Icons.CageIcon,
  'special-boxline': Icons.BoxLineIcon,
};

// Constraint sub-category icons
export const CONSTRAINT_ICONS = {
  common: Icons.CommonIcon,
  'problem-input': Icons.ProblemInputIcon,
  'answer-input': Icons.AnswerInputIcon,
  validation: Icons.ValidationIcon,
  highlight: Icons.HighlightIcon,
  preset: Icons.PresetIcon,
  constraint: Icons.ConstraintIcon,
};

// Category icons map
export const CATEGORY_ICONS: Record<string, RibbonIcon> = {
  surface: Icons.SurfaceIcon,
  line: Icons.LineIcon,
  number: Icons.NumberIcon,
  symbol: Icons.SymbolIcon,
  special: Icons.SpecialIcon,
  none: Icons.NoneIcon,
};

// Input mode icons map
export const INPUT_MODE_ICONS: Record<string, RibbonIcon> = {
  'auto': Icons.AutoModeIcon,
  'number': Icons.NumberModeIcon,
  'number-': Icons.NumberModeIcon,
  'clear': Icons.ClearModeIcon,
  'line': Icons.LineModeIcon,
  'double-line': Icons.DoubleLineModeIcon,
  'peke': Icons.PekeModeIcon,
  'shade': Icons.ShadeModeIcon,
  'unshade': Icons.UnshadeModeIcon,
  'border': Icons.BorderModeIcon,
  'subline': Icons.SublineModeIcon,
  'bgcolor': Icons.BgcolorModeIcon,
  'bgcolor1': Icons.Bgcolor1ModeIcon,
  'bgcolor2': Icons.Bgcolor2ModeIcon,
  'subcircle': Icons.SubcircleModeIcon,
  'subcross': Icons.SubcrossModeIcon,
  'circle-unshade': Icons.CircleUnshadeModeIcon,
  'entry-circle': Icons.CircleUnshadeModeIcon,
  'entry-cross': Icons.SubcrossModeIcon,
  'white-edge-dot': Icons.CircleUnshadeModeIcon,
  'black-edge-dot': Icons.CircleShadeModeIcon,
  'circle-shade': Icons.CircleShadeModeIcon,
  'circle-gray': Icons.CircleGrayModeIcon,
  'arrow': Icons.ArrowModeIcon,
  'direc': Icons.DirecModeIcon,
  'bar': Icons.BarModeIcon,
  'empty': Icons.EmptyModeIcon,
  'ice': Icons.IceModeIcon,
  'fire': Icons.FireModeIcon,
  'crossdot': Icons.CrossdotModeIcon,
  'objblank': Icons.ObjblankModeIcon,
  'info-line': Icons.InfoModeIcon,
  'info-blk': Icons.InfoModeIcon,
  'info-ublk': Icons.InfoModeIcon,
  'info-room': Icons.InfoModeIcon,
};
