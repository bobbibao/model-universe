export { OutOfStockError } from './domain/out-of-stock.error.js';
export type { ICostOfGoods } from './domain/stock-lot.js';
export type { IStockCause, IStockItem, IUnitSource } from './domain/stock-movement.js';
export { STOCK_SOURCES, type StockSource } from './domain/stock-import.js';
export { InventoryModule } from './inventory.module.js';
export { ADJUSTMENT_REASONS, type AdjustmentReason, MAX_STOCK } from './domain/stock-adjustment.policy.js';
export { StockFacade } from './stock.facade.js';
