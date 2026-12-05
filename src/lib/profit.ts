/** A sale as the shop panel reads it. sale_price is the price of one phone; unit_cost is what one phone cost the shop. */
export type SaleAmounts = { sale_price: number | string; quantity: number; unit_cost?: number | string | null }

/** Money taken for the whole sale. */
export const saleRevenue = (sale: SaleAmounts) => Number(sale.sale_price) * sale.quantity

/** Profit for the whole sale, or null when the phone's bought-for price was never entered. */
export const saleProfit = (sale: SaleAmounts) => sale.unit_cost == null ? null : (Number(sale.sale_price) - Number(sale.unit_cost)) * sale.quantity

/** Profit across sales that have a cost, and how many sales are missing one. */
export function profitTotals(sales: SaleAmounts[]) {
  let profit = 0
  let missing = 0
  for (const sale of sales) {
    const value = saleProfit(sale)
    if (value == null) missing += 1
    else profit += value
  }
  return { profit, missing }
}
