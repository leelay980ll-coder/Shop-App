import type { OrderRecord, ProductItem, StoreStats } from '../types';

export const INITIAL_PRODUCTS: ProductItem[] = [];
export const INITIAL_ORDERS: OrderRecord[] = [];
export const INITIAL_STATS: StoreStats = {
  totalRevenueUsd: 0,
  totalRevenueMmk: 0,
  totalOrders: 0,
  activeProducts: 0,
  completedRate: 0,
};
