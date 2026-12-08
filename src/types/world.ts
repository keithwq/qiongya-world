export type CropId = 'areca' | 'tea' | 'durian' | 'agarwood';

export type TierId = '998' | '9988' | '168888';

export type ResidentActivity =
  | 'patrolling_crops'
  | 'visiting_bazaar'
  | 'socializing'
  | 'resting_home'
  | 'visiting_harbor'
  | 'manual_control';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type CraftProductId =
  | 'tea_giftbox'
  | 'durian_coldchain'
  | 'areca_heritage'
  | 'agarwood_bracelet';

export interface CropSpec {
  id: CropId;
  name: string;
  enName: string;
  origin: string;
  unit: string;
  basePrice: number;
  growthDays: number;
  color: string;
  tagline: string;
  modelFile: string;
}

export interface TierSpec {
  id: TierId;
  price: number;
  label: string;
  badge: string;
  houseName: string;
  houseModel: string;
  accentColor: string;
  zoneName: string;
  initialCoins: number;
  initialInventory: Record<CropId, number>;
  seasonalYield: Record<CropId, number>;
  perks: string[];
  plotDescription: string;
}

export interface CraftRecipe {
  id: CraftProductId;
  name: string;
  sourceCrop: CropId;
  sourceAmount: number;
  craftFee: number;
  estimatedValue: number;
  description: string;
  badge: string;
}

export interface PlotSlot {
  id: string;
  name: string;
  tier: TierId;
  zone: string;
  position: [number, number, number]; // Three.js (x, y, z)
  rotationY: number;
  residentId: string | null;
  cropSpots: Array<{ crop: CropId; offset: [number, number] }>;
}

export interface Resident {
  id: string;
  name: string;
  shareholderAlias: string;
  city: string;
  tier: TierId;
  plotId: string;
  persona: string;
  personality: string;
  tunicColor: string;
  hatColor: string;
  estateTitle: string;
  joinedDay: number;
  coins: number;
  inventory: Record<CropId, number>;
  crafted: Record<CraftProductId, number>;
  activity: ResidentActivity;
  statusText: string;
  speechBubble: string | null;
  position: [number, number, number];
  targetPosition: [number, number, number];
  isPlayerOwned: boolean;
  reputation: number;
  tradesCompleted: number;
}

export interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerTier: TierId;
  crop: CropId;
  amount: number;
  pricePerUnit: number;
  createdAtDay: number;
}

export interface WorldEventLog {
  id: string;
  day: number;
  timeLabel: string;
  category: 'life' | 'trade' | 'recruit' | 'harvest' | 'craft' | 'redeem';
  actorName: string;
  message: string;
}

export interface RedemptionOrder {
  id: string;
  orderNo: string;
  residentId: string;
  residentName: string;
  itemName: string;
  quantityLabel: string;
  recipient: string;
  phone: string;
  address: string;
  createdAt: string;
  status: '海岛冷链打包中' | '琼州海峡发运中' | '已签收';
  trackingNo: string;
}

export interface MarketState {
  prices: Record<CropId, number>;
  history: Record<CropId, number[]>;
  listings: MarketListing[];
}

export type SelectedEntity =
  | { type: 'resident'; id: string }
  | { type: 'plot'; id: string }
  | { type: 'landmark'; id: 'bazaar' | 'harbor' | 'spring' }
  | { type: 'crop'; id: CropId }
  | null;
