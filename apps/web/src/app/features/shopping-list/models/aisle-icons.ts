import type { SupermarketAisle } from '@kajet/shared-contracts';
import type { ZenIconInput } from '@ui/icon';
import {
  AmphoraIcon,
  CarrotIcon,
  CroissantIcon,
  FishIcon,
  MilkIcon,
  PackageIcon,
  SnowflakeIcon,
  SprayCanIcon,
  WheatIcon,
  WineIcon,
} from '@ui/icon/icons';

/** Category icon for each supermarket aisle, shown in the aisle-group card header. */
export const AISLE_ICONS: Record<SupermarketAisle, ZenIconInput> = {
  produce: CarrotIcon,
  dairy: MilkIcon,
  meat_fish: FishIcon,
  bakery: CroissantIcon,
  dry_goods: WheatIcon,
  frozen: SnowflakeIcon,
  spices: AmphoraIcon,
  beverages: WineIcon,
  household: SprayCanIcon,
  other: PackageIcon,
};
