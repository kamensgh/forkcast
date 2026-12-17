export interface Supermarket {
  id: string
  name: string
  /** Rough price index relative to a mid-range shop (1.0). */
  priceIndex: number
  color: string
  /** The shop's website, for its logo (site icon). */
  domain?: string
  /** Build a product-search URL for an item, where the shop has online grocery search. */
  search?: (q: string) => string
  /** Sells groceries online for delivery, so a list can be added to a basket on its website. */
  online?: boolean
}

const enc = encodeURIComponent

export const SUPERMARKETS: Supermarket[] = [
  { id: 'aldi', domain: 'aldi.co.uk', name: 'Aldi', priceIndex: 0.82, color: '#00205B', search: (q) => `https://www.aldi.co.uk/results?q=${enc(q)}` },
  { id: 'lidl', domain: 'lidl.co.uk', name: 'Lidl', priceIndex: 0.83, color: '#0050AA' },
  { id: 'asda', domain: 'asda.com', name: 'Asda', priceIndex: 0.93, color: '#68A51C', search: (q) => `https://www.asda.com/groceries/search/${enc(q)}`, online: true },
  { id: 'tesco', domain: 'tesco.com', name: 'Tesco', priceIndex: 1.0, color: '#00539F', search: (q) => `https://www.tesco.com/groceries/en-GB/search?query=${enc(q)}`, online: true },
  { id: 'morrisons', domain: 'my.morrisons.com', name: 'Morrisons', priceIndex: 1.0, color: '#00563F', search: (q) => `https://groceries.morrisons.com/search?q=${enc(q)}`, online: true },
  { id: 'sainsburys', domain: 'sainsburys.co.uk', name: "Sainsbury's", priceIndex: 1.04, color: '#F06C00', search: (q) => `https://www.sainsburys.co.uk/gol-ui/SearchResults/${enc(q)}`, online: true },
  { id: 'ocado', domain: 'ocado.com', name: 'Ocado', priceIndex: 1.1, color: '#4D2C7A', search: (q) => `https://www.ocado.com/search?entry=${enc(q)}`, online: true },
  { id: 'coop', domain: 'coop.co.uk', name: 'Co-op', priceIndex: 1.12, color: '#00B1E7' },
  { id: 'waitrose', domain: 'waitrose.com', name: 'Waitrose', priceIndex: 1.22, color: '#5C8A1E', search: (q) => `https://www.waitrose.com/ecom/shop/search?searchTerm=${enc(q)}`, online: true },
  { id: 'ms', domain: 'marksandspencer.com', name: 'M&S Food', priceIndex: 1.28, color: '#1D1D1B' },
  { id: 'african', name: 'African grocer', priceIndex: 1.0, color: '#B5522B' },
]

/** The cheapest of the given shops (by price level). */
export function cheapestOf(ids: string[]): string {
  return [...ids].sort((a, b) => (SUPERMARKET_BY_ID[a]?.priceIndex ?? 9) - (SUPERMARKET_BY_ID[b]?.priceIndex ?? 9))[0] ?? 'tesco'
}

export const SUPERMARKET_BY_ID: Record<string, Supermarket> = Object.fromEntries(SUPERMARKETS.map((s) => [s.id, s]))
