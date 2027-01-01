export const STOCK_COST_METHODS = ['FIFO', 'HIFO'] as const;
export type StockCostMethod = (typeof STOCK_COST_METHODS)[number];

export const saleStockCostMethod = (method: unknown): StockCostMethod => (method === 'FIFO' ? 'FIFO' : 'HIFO');
