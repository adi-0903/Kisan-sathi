export interface CropRecord {
  id: string | number;
  name?: string;
  variety?: string;
  area?: string | number;
  stage?: string;
  sown?: string;
  yield?: string | number;
  sowingDate?: string;
  plantingDate?: string;
  expectedHarvest?: string;
  health?: string;
  progress?: number;
  color?: string;
  notes?: string;
  isSponsored?: boolean;
  sponsorshipPrice?: string | number | null;
  farmerId?: string;
  farmerName?: string;
  uid?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface CattleRecord {
  id: string | number;
  tagId?: string;
  breed?: string;
  status?: string;
  yield?: string;
  isSponsored?: boolean;
  sponsorshipPrice?: string | number | null;
  farmerId?: string;
  farmerName?: string;
  uid?: string;
  [key: string]: unknown;
}

export interface MilkLog {
  id: string;
  cattleId?: string;
  date: string;
  amount: number | string;
}

export interface FinanceEntry {
  id: string | number;
  type: 'income' | 'expense' | string;
  amount: number | string;
  category?: string;
  date: string;
  notes?: string;
  description?: string;
}

export interface ActivityRecord {
  id: string | number;
  cropId?: string | number;
  type?: string;
  title?: string;
  description?: string;
  date: string;
  rawDate?: string;
  category?: string;
  cost?: number | string;
  notes?: string;
  [key: string]: unknown;
}

export interface ProductRecord {
  id: string;
  uid?: string;
  supplierId?: string;
  name: string;
  category?: string;
  price: number | string;
  unit?: string;
  quantity?: number | string;
  status?: string;
  isAgriInput?: boolean;
  image?: string;
  description?: string;
  farmerName?: string;
  certified?: boolean;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface OrderItem {
  productId?: string;
  productName?: string;
  name?: string;
  quantity?: number | string;
  unit?: string;
  price?: number | string;
  totalAmount?: number | string;
}

export interface OrderRecord {
  id: string;
  buyerId?: string;
  buyerName?: string;
  buyerPhone?: string;
  deliveryAddress?: string;
  supplierId?: string;
  items?: OrderItem[];
  totalAmount?: number | string;
  isGroupBuy?: boolean;
  societyCode?: string | null;
  status?: string;
  paymentStatus?: string;
  isAgriInput?: boolean;
  createdAt?: string | { toDate?: () => Date };
  updatedAt?: string;
  [key: string]: unknown;
}

export interface SubscriptionRecord {
  id: string;
  consumerId?: string;
  farmerId?: string;
  assetId?: string;
  assetName?: string;
  assetType?: 'Crop' | 'Cow' | string;
  amount?: number | string;
  status?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface TaskRecord {
  id: string;
  title: string;
  date: string;
  completed: boolean;
}

export interface WeatherForecastDay {
  day: string;
  date?: string;
  temp: number;
  tempMin?: number;
  tempMax?: number;
  condition?: string;
  main?: string;
  description?: string;
  windSpeed?: number;
  rainProb?: number;
  icon?: string;
}

export interface WeatherHourlySlot {
  time: string;
  temp: number;
  rainProb?: number;
  windSpeed?: number;
  condition?: string;
  icon?: string;
}

export interface WeatherPayload {
  temp: number;
  feelsLike?: number;
  humidity?: number;
  pressure?: number;
  visibility?: number | null;
  windSpeed?: number;
  rainProb?: number;
  sprayWindow?: boolean;
  condition?: string;
  description?: string;
  icon?: string | null;
  city?: string;
  country?: string;
  updatedAt?: string;
  hourly?: WeatherHourlySlot[];
  forecast?: WeatherForecastDay[];
}

export interface SprayRecPayload {
  recommendation?: string;
  reasoning?: string;
  isGood?: boolean;
}
