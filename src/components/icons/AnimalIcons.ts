import type { FC } from 'react';
import * as Icons from './AnimalIconComponents';

export * from './AnimalIconComponents';

export const ANIMAL_ICON_MAP: Record<string, FC<Icons.AnimalIconProps>> = {
  cat: Icons.CatIcon,
  dog: Icons.DogIcon,
  rabbit: Icons.RabbitIcon,
  bird: Icons.BirdIcon,
  fish: Icons.FishIcon,
  egg: Icons.EggIcon,
  eggFilled: Icons.EggFilledIcon,
  eggCracked: Icons.EggCrackedIcon,
  birdhouse: Icons.BirdhouseIcon,
  bone: Icons.BoneIcon,
  eye: Icons.EyeIcon,
  eyeClosed: Icons.EyeClosedIcon,
  treePine: Icons.TreePineIcon,
  planet: Icons.PlanetIcon,
  person: Icons.PersonIcon,
  flashlight: Icons.FlashlightIcon,
  'frying-pan': Icons.FryingPanIcon,
  goat: Icons.GoatCuteIcon,
  wolf: Icons.WolfCuteIcon,
  ghost: Icons.GhostIcon,
  ghostBlack: Icons.GhostBlackIcon,
  dracula: Icons.DraculaIcon,
  pig: Icons.PigIcon,
  chicken: Icons.ChickenIcon,
  skull: Icons.SkullIcon,
  zombie: Icons.ZombieIcon,
  cactus: Icons.CactusIcon,
  alien: Icons.AlienIcon,
  cow: Icons.CowIcon,
  duck: Icons.DuckIcon,
};
