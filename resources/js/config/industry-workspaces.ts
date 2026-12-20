export type BusinessTypeCode =
  | 'restaurant'
  | 'general_store'
  | 'grocery'
  | 'fashion'
  | 'footwear'
  | 'electronics'
  | 'wholesale'
  | 'hardware'
  | 'cosmetics'
  | 'furniture'
  | 'appliances'
  | 'services'
  | 'pharmacy'
  | 'other_retail'

export type DashboardKpiVariant = 'restaurant' | 'retail' | 'wholesale' | 'service' | 'pharmacy'

export interface IndustryQuickAction {
  title: string
  description: string
  to: string
  icon: 'pos' | 'kitchen' | 'product' | 'report' | 'sales' | 'inventory' | 'customer' | 'supplier' | 'fiscal'
  tone: string
}

export interface IndustryWorkspaceConfig {
  code: BusinessTypeCode
  label: string
  shortLabel: string
  description: string
  dashboardTitle: string
  dashboardSubtitle: string
  posLabel: string
  posRoute: string
  salesLabel: string
  productsLabel: string
  categoriesLabel: string
  inventoryGroupLabel: string
  stockLevelsLabel: string
  customersLabel: string
  kpiVariant: DashboardKpiVariant
  isServiceOnly?: boolean
  hideInventoryByDefault?: boolean
  isRegulated?: boolean
  workspaceNotice?: string
  quickActions: IndustryQuickAction[]
  highlights: Array<{ title: string; detail: string; status: 'live' | 'planned' }>
}

const DEFAULT_RETAIL_ACTIONS = (
  posTitle: string,
  posDesc: string,
  productDesc: string,
): IndustryQuickAction[] => [
  { title: posTitle, description: posDesc, to: '/pos/retail', icon: 'pos', tone: 'bg-forest text-white' },
  { title: 'Sales register', description: 'View bills, print thermal receipts & collect dues.', to: '/app/sales', icon: 'sales', tone: 'bg-accent-50 text-accent-600' },
  { title: 'Add product', description: productDesc, to: '/app/products', icon: 'product', tone: 'bg-soft text-forest' },
  { title: 'View reports', description: 'Analyze sales, tax & branch performance.', to: '/app/reports', icon: 'report', tone: 'bg-[#EFF6FF] text-[#2563EB]' },
]

export const INDUSTRY_WORKSPACES: Record<BusinessTypeCode, IndustryWorkspaceConfig> = {
  restaurant: {
    code: 'restaurant',
    label: 'Restaurant & Cafe',
    shortLabel: 'Restaurant',
    description: 'Dine-in, takeaway, delivery, kitchen display, KOT, QR ordering & recipes.',
    dashboardTitle: 'Restaurant Dashboard',
    dashboardSubtitle: 'Track orders, floor tables, kitchen flow, and revenue across your branches.',
    posLabel: 'Restaurant POS',
    posRoute: '/pos',
    salesLabel: 'Sales Register',
    productsLabel: 'Menu Items',
    categoriesLabel: 'Menu Categories',
    inventoryGroupLabel: 'Kitchen Inventory',
    stockLevelsLabel: 'Ingredient Stock',
    customersLabel: 'Guests & Customers',
    kpiVariant: 'restaurant',
    quickActions: [
      { title: 'New POS order', description: 'Start a dine-in, takeaway, or delivery order.', to: '/pos', icon: 'pos', tone: 'bg-forest text-white' },
      { title: 'Kitchen display', description: 'Monitor KOT tickets and preparation status.', to: '/kitchen', icon: 'kitchen', tone: 'bg-accent-50 text-accent-600' },
      { title: 'Add menu item', description: 'Create a dish, drink, or modifier.', to: '/app/products', icon: 'product', tone: 'bg-soft text-forest' },
      { title: 'View reports', description: 'Analyze sales, orders, and kitchen metrics.', to: '/app/reports', icon: 'report', tone: 'bg-[#EFF6FF] text-[#2563EB]' },
    ],
    highlights: [
      { title: 'Floor, Tables & KDS', detail: 'Live table statuses, KOT routing & QR ordering', status: 'live' },
      { title: 'Recipes & Wastage', detail: 'Ingredient consumption & wastage tracking', status: 'live' },
      { title: 'Reservations & Delivery', detail: 'Scheduled for Phase 5 restaurant enhancement', status: 'planned' },
    ],
  },
  general_store: {
    code: 'general_store',
    label: 'General Store',
    shortLabel: 'General Store',
    description: 'Daily retail essentials with fast barcode billing and stock control.',
    dashboardTitle: 'General Store Dashboard',
    dashboardSubtitle: 'Monitor daily bills, cash & digital collections, and low-stock essentials.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Products',
    categoriesLabel: 'Categories',
    inventoryGroupLabel: 'Inventory',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Scan barcodes and bill customers quickly.',
      'Add a retail item with SKU, barcode & price.',
    ),
    highlights: [
      { title: 'Barcode POS & Receipts', detail: 'Fast checkout with 80mm/58mm thermal invoices', status: 'live' },
      { title: 'Stock & Suppliers', detail: 'Track purchase orders & stock movements', status: 'live' },
      { title: 'Held Bills & Offers', detail: 'Buy X Get Y & reorder alerts in Phase 3', status: 'planned' },
    ],
  },
  grocery: {
    code: 'grocery',
    label: 'Grocery & Supermarket',
    shortLabel: 'Grocery',
    description: 'High-volume barcode checkout, multi-unit goods, weighing & supplier purchasing.',
    dashboardTitle: 'Supermarket Dashboard',
    dashboardSubtitle: 'Track daily turnover, checkout bills, fast-moving goods, and replenishment.',
    posLabel: 'Checkout POS',
    posRoute: '/pos/retail',
    salesLabel: 'Bills & Register',
    productsLabel: 'Grocery Items',
    categoriesLabel: 'Departments',
    inventoryGroupLabel: 'Stock & Receiving',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers & Loyalty',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Fast Checkout POS',
      'High-speed barcode checkout for supermarket lanes.',
      'Add packaged or weighted grocery items.',
    ),
    highlights: [
      { title: 'Barcode Checkout', detail: 'Rapid scanning and thermal receipt printing', status: 'live' },
      { title: 'Multi-Unit & Weighing', detail: 'Carton/packet & kg/g checkout planned in Phase 3', status: 'planned' },
      { title: 'Batch & Expiry Alerts', detail: 'Near-expiry tracking planned in Phase 3', status: 'planned' },
    ],
  },
  fashion: {
    code: 'fashion',
    label: 'Fashion & Clothing',
    shortLabel: 'Fashion',
    description: 'Apparel stores with size/colour variant matrices, barcode labels & exchanges.',
    dashboardTitle: 'Fashion Dashboard',
    dashboardSubtitle: 'Track apparel sales, popular styles, returns, and store inventory.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Apparel & Styles',
    categoriesLabel: 'Collections & Categories',
    inventoryGroupLabel: 'Stock & Variants',
    stockLevelsLabel: 'Variant Stock',
    customersLabel: 'Customers',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Bill apparel items and issue thermal receipts.',
      'Add new styles, sizes, colours & barcodes.',
    ),
    highlights: [
      { title: 'Retail Billing & Images', detail: 'Visual POS grid with product photos', status: 'live' },
      { title: 'Size × Colour Matrix', detail: 'Dedicated variant matrix UI planned in Phase 3', status: 'planned' },
      { title: 'Exchanges & Labels', detail: 'Barcode label printing & exchanges in Phase 3', status: 'planned' },
    ],
  },
  footwear: {
    code: 'footwear',
    label: 'Footwear',
    shortLabel: 'Footwear',
    description: 'Shoe stores managing EU/UK/US size & colour variants and fast exchanges.',
    dashboardTitle: 'Footwear Dashboard',
    dashboardSubtitle: 'Monitor shoe sales, popular sizes, stock levels, and returns.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Shoe Models',
    categoriesLabel: 'Categories & Brands',
    inventoryGroupLabel: 'Size Inventory',
    stockLevelsLabel: 'Size Stock',
    customersLabel: 'Customers',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Complete shoe sales with fast barcode lookup.',
      'Add shoe models with size & colour details.',
    ),
    highlights: [
      { title: 'Visual Retail POS', detail: 'Fast product lookup with images & receipts', status: 'live' },
      { title: 'EU/UK/US Size Matrix', detail: 'Dedicated size system & stock matrix in Phase 3', status: 'planned' },
      { title: 'Size Exchanges', detail: 'Fast exchange & price difference flow in Phase 3', status: 'planned' },
    ],
  },
  electronics: {
    code: 'electronics',
    label: 'Electronics & Mobile',
    shortLabel: 'Electronics',
    description: 'Serial/IMEI tracking, warranty records, repair jobs & retail billing.',
    dashboardTitle: 'Electronics Dashboard',
    dashboardSubtitle: 'Track device sales, high-value invoices, warranty coverage & stock.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Devices & Accessories',
    categoriesLabel: 'Categories & Brands',
    inventoryGroupLabel: 'Device Inventory',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Bill devices and accessories with thermal invoice.',
      'Add phones, gadgets & accessories to catalog.',
    ),
    highlights: [
      { title: 'Device Billing & Tax', detail: 'Inclusive/exclusive VAT billing & receipts', status: 'live' },
      { title: 'IMEI & Serial Tracking', detail: 'Device lifecycle & duplicate guard in Phase 4', status: 'planned' },
      { title: 'Warranty & Repairs', detail: 'Warranty alerts & repair job cards in Phase 4', status: 'planned' },
    ],
  },
  wholesale: {
    code: 'wholesale',
    label: 'Wholesale & Distribution',
    shortLabel: 'Wholesale',
    description: 'Bulk sales, tiered pricing, credit terms, deliveries & receivables ledger.',
    dashboardTitle: 'Wholesale Dashboard',
    dashboardSubtitle: 'Track bulk sales, dealer collections, credit exposure, and warehouse stock.',
    posLabel: 'Wholesale POS',
    posRoute: '/pos/retail',
    salesLabel: 'Invoices & Sales',
    productsLabel: 'Bulk Products',
    categoriesLabel: 'Categories',
    inventoryGroupLabel: 'Warehouse Inventory',
    stockLevelsLabel: 'Warehouse Stock',
    customersLabel: 'Dealers & Distributors',
    kpiVariant: 'wholesale',
    quickActions: [
      { title: 'New wholesale bill', description: 'Create cash or credit invoices for dealers.', to: '/pos/retail', icon: 'pos', tone: 'bg-forest text-white' },
      { title: 'Sales register', description: 'Manage invoices & collect due payments.', to: '/app/sales', icon: 'sales', tone: 'bg-accent-50 text-accent-600' },
      { title: 'Dealers & customers', description: 'Review accounts, terms & contacts.', to: '/app/customers', icon: 'customer', tone: 'bg-soft text-forest' },
      { title: 'View reports', description: 'Analyze turnover, payments & branches.', to: '/app/reports', icon: 'report', tone: 'bg-[#EFF6FF] text-[#2563EB]' },
    ],
    highlights: [
      { title: 'Credit Bills & Collection', detail: 'Issue unpaid bills and record partial payments', status: 'live' },
      { title: 'Tiered Pricing & Limits', detail: 'Qty price tiers & credit override audit in Phase 4', status: 'planned' },
      { title: 'Orders & Deliveries', detail: 'Sales order → dispatch → invoice in Phase 4', status: 'planned' },
    ],
  },
  hardware: {
    code: 'hardware',
    label: 'Hardware & Building Materials',
    shortLabel: 'Hardware',
    description: 'Multi-unit packaging, measurement-based sales & warehouse stock.',
    dashboardTitle: 'Hardware Dashboard',
    dashboardSubtitle: 'Monitor material sales, bulk invoices, warehouse stock, and credit dues.',
    posLabel: 'Counter POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Materials',
    categoriesLabel: 'Material Categories',
    inventoryGroupLabel: 'Warehouse & Stock',
    stockLevelsLabel: 'Material Stock',
    customersLabel: 'Contractors & Customers',
    kpiVariant: 'wholesale',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Counter POS',
      'Bill materials, hardware & bulk orders.',
      'Add building materials, units & prices.',
    ),
    highlights: [
      { title: 'Counter & Credit Billing', detail: 'Fast invoicing with thermal receipt & dues', status: 'live' },
      { title: 'Measurement Calculator', detail: 'Length, area, volume & unit conversions in Phase 4', status: 'planned' },
      { title: 'Material Deliveries', detail: 'Vehicle/driver dispatch tracking in Phase 4', status: 'planned' },
    ],
  },
  cosmetics: {
    code: 'cosmetics',
    label: 'Cosmetics & Beauty',
    shortLabel: 'Cosmetics',
    description: 'Beauty retail with shade variants, barcode POS, batch expiry & loyalty.',
    dashboardTitle: 'Cosmetics Dashboard',
    dashboardSubtitle: 'Track beauty sales, top brands, stock levels, and returning customers.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Beauty Products',
    categoriesLabel: 'Categories & Brands',
    inventoryGroupLabel: 'Inventory',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers & Loyalty',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Scan beauty products and print receipts.',
      'Add skincare, makeup & haircare products.',
    ),
    highlights: [
      { title: 'Visual Retail POS', detail: 'Product photo grid & fast checkout', status: 'live' },
      { title: 'Shades & Batch Expiry', detail: 'Shade stock & expiry alerts in Phase 3', status: 'planned' },
      { title: 'Loyalty Points', detail: 'Points accrual & redemption in Phase 3', status: 'planned' },
    ],
  },
  furniture: {
    code: 'furniture',
    label: 'Furniture',
    shortLabel: 'Furniture',
    description: 'Showroom sales, custom orders, quotations, deliveries & advance balances.',
    dashboardTitle: 'Furniture Dashboard',
    dashboardSubtitle: 'Track showroom sales, customer dues, orders, and inventory.',
    posLabel: 'Showroom POS',
    posRoute: '/pos/retail',
    salesLabel: 'Orders & Invoices',
    productsLabel: 'Furniture Catalogue',
    categoriesLabel: 'Categories',
    inventoryGroupLabel: 'Showroom Stock',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers',
    kpiVariant: 'wholesale',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Showroom POS',
      'Create showroom bills and record advance payments.',
      'Add furniture items with dimensions & finish.',
    ),
    highlights: [
      { title: 'Advance & Due Tracking', detail: 'Record partial payments & balance dues', status: 'live' },
      { title: 'Quotations & Custom Orders', detail: 'Custom spec orders → production in Phase 4', status: 'planned' },
      { title: 'Delivery Schedule', detail: 'Showroom dispatch tracking in Phase 4', status: 'planned' },
    ],
  },
  appliances: {
    code: 'appliances',
    label: 'Home Appliances',
    shortLabel: 'Appliances',
    description: 'Appliance retail with serial tracking, warranty, installation & service jobs.',
    dashboardTitle: 'Appliances Dashboard',
    dashboardSubtitle: 'Monitor high-value sales, stock levels, warranty & customer balances.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Appliances',
    categoriesLabel: 'Categories & Brands',
    inventoryGroupLabel: 'Stock & Warehouses',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Bill appliances and collect payments.',
      'Add TVs, fridges, washers & kitchen appliances.',
    ),
    highlights: [
      { title: 'High-Value Invoicing', detail: 'Thermal sales invoice with QR & VAT modes', status: 'live' },
      { title: 'Serial & Warranty', detail: 'Serial registry & warranty claims in Phase 4', status: 'planned' },
      { title: 'Installation & Service', detail: 'Technician scheduling & jobs in Phase 4', status: 'planned' },
    ],
  },
  services: {
    code: 'services',
    label: 'Service-Based Business',
    shortLabel: 'Services',
    description: 'Non-stock service invoicing, bookings, appointments & customer receivables.',
    dashboardTitle: 'Service Dashboard',
    dashboardSubtitle: 'Track daily service revenue, invoices, client balances, and staff activity.',
    posLabel: 'Service Billing',
    posRoute: '/pos/retail',
    salesLabel: 'Invoices',
    productsLabel: 'Services',
    categoriesLabel: 'Service Categories',
    inventoryGroupLabel: 'Supplies',
    stockLevelsLabel: 'Supply Stock',
    customersLabel: 'Clients',
    kpiVariant: 'service',
    isServiceOnly: true,
    hideInventoryByDefault: true,
    quickActions: [
      { title: 'New service invoice', description: 'Bill a fixed or custom service immediately.', to: '/pos/retail', icon: 'pos', tone: 'bg-forest text-white' },
      { title: 'Invoices & dues', description: 'Track paid and pending client invoices.', to: '/app/sales', icon: 'sales', tone: 'bg-accent-50 text-accent-600' },
      { title: 'Service catalog', description: 'Manage services, durations & standard rates.', to: '/app/products', icon: 'product', tone: 'bg-soft text-forest' },
      { title: 'Clients', description: 'View client directory & contact records.', to: '/app/customers', icon: 'customer', tone: 'bg-[#EFF6FF] text-[#2563EB]' },
    ],
    highlights: [
      { title: 'Non-Stock Invoicing', detail: 'Bill services cleanly with VAT % or zero-VAT mode', status: 'live' },
      { title: 'Booking Calendar', detail: 'Appointments & staff schedules in Phase 4', status: 'planned' },
      { title: 'Service Job Orders', detail: 'Start/completion tracking & notes in Phase 4', status: 'planned' },
    ],
  },
  pharmacy: {
    code: 'pharmacy',
    label: 'Pharmacy & Medical Store',
    shortLabel: 'Pharmacy',
    description: 'Medicine retail with batch tracking, expiry management & compliance-sensitive records.',
    dashboardTitle: 'Pharmacy Dashboard',
    dashboardSubtitle: 'Prioritize daily bills, medicine stock, and batch/expiry safety workflows.',
    posLabel: 'Pharmacy POS',
    posRoute: '/pos/retail',
    salesLabel: 'Bills & Register',
    productsLabel: 'Medicines',
    categoriesLabel: 'Medicine Categories',
    inventoryGroupLabel: 'Medicine Stock',
    stockLevelsLabel: 'Batch & Stock',
    customersLabel: 'Patients & Customers',
    kpiVariant: 'pharmacy',
    isRegulated: true,
    workspaceNotice:
      'Regulated industry workspace: operational tooling only. Do not claim regulatory compliance without verified official Nepal DDA/IRD requirements.',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Pharmacy POS',
      'Bill medicines and print thermal receipts.',
      'Add medicines, generic names & pack details.',
    ),
    highlights: [
      { title: 'Billing & Receipt Core', detail: 'Tax-mode aware invoicing with thermal print', status: 'live' },
      { title: 'Batch & FEFO Expiry', detail: 'Strict batch tracking & expiry alerts in Phase 6', status: 'planned' },
      { title: 'Prescriptions & Write-offs', detail: 'Restricted records & disposal log in Phase 6', status: 'planned' },
    ],
  },
  other_retail: {
    code: 'other_retail',
    label: 'Other Retail Business',
    shortLabel: 'Retail',
    description: 'Flexible retail POS, catalog, inventory, purchasing & billing workspace.',
    dashboardTitle: 'Business Dashboard',
    dashboardSubtitle: 'Track sales, transactions, inventory, and activity across your branches.',
    posLabel: 'Retail POS',
    posRoute: '/pos/retail',
    salesLabel: 'Sales Register',
    productsLabel: 'Products',
    categoriesLabel: 'Categories',
    inventoryGroupLabel: 'Inventory',
    stockLevelsLabel: 'Stock Levels',
    customersLabel: 'Customers',
    kpiVariant: 'retail',
    quickActions: DEFAULT_RETAIL_ACTIONS(
      'Open Retail POS',
      'Create fast retail sales and print receipts.',
      'Add products, SKUs, barcodes & pricing.',
    ),
    highlights: [
      { title: 'Shared Retail Core', detail: 'Barcode POS, Sales Register & thermal receipts', status: 'live' },
      { title: 'Inventory & Purchasing', detail: 'Stock levels, suppliers & purchase orders', status: 'live' },
      { title: 'Custom Fields & Ledgers', detail: 'Full ledger & transfer UI in Phase 2', status: 'planned' },
    ],
  },
}

export const ALL_BUSINESS_CODES = Object.keys(INDUSTRY_WORKSPACES) as BusinessTypeCode[]

export function getIndustryWorkspace(code?: string | null): IndustryWorkspaceConfig {
  if (code && code in INDUSTRY_WORKSPACES) {
    return INDUSTRY_WORKSPACES[code as BusinessTypeCode]
  }
  return INDUSTRY_WORKSPACES.other_retail
}

export interface IndustryFormPreset {
  stockItemLabel: string
  stockItemTitle: string
  stockPlaceholder: string
  defaultUnit: string
  defaultReorderLevel: string
  productTitle: string
  productSubtitle: string
  productPlaceholder: string
  skuPlaceholder: string
  skuHint: string
  descriptionPlaceholder: string
  availableHint: string
  trackStockHint: string
  variantDescription: string
  variantPlaceholder: string
  showPrepTime: boolean
  showModifiers: boolean
}

const DEFAULT_FORM_PRESET: IndustryFormPreset = {
  stockItemLabel: 'stock item',
  stockItemTitle: 'Stock item',
  stockPlaceholder: 'e.g. Classic Notebook A5',
  defaultUnit: 'pcs',
  defaultReorderLevel: '5',
  productTitle: 'Product',
  productSubtitle: 'Product details, SKU, barcode, pricing, and availability.',
  productPlaceholder: 'e.g. Classic Notebook A5',
  skuPlaceholder: 'NB-A5-001',
  skuHint: 'Internal product or POS code',
  descriptionPlaceholder: 'Short description shown on POS and catalog…',
  availableHint: 'Show on POS',
  trackStockHint: 'Track quantity on hand',
  variantDescription: 'Options that override the base price or SKU.',
  variantPlaceholder: 'e.g. Large / Pack of 6',
  showPrepTime: false,
  showModifiers: false,
}

const INDUSTRY_FORM_PRESETS: Record<BusinessTypeCode, IndustryFormPreset> = {
  restaurant: {
    stockItemLabel: 'ingredient',
    stockItemTitle: 'Ingredient',
    stockPlaceholder: 'e.g. Chicken Breast',
    defaultUnit: 'kg',
    defaultReorderLevel: '3',
    productTitle: 'Menu item',
    productSubtitle: 'Menu details, pricing and availability. Variants and modifier groups are optional.',
    productPlaceholder: 'e.g. Chicken Momo',
    skuPlaceholder: 'MOMO-CHK',
    skuHint: 'Internal kitchen or POS code',
    descriptionPlaceholder: 'Short description shown in the menu and POS…',
    availableHint: 'Show on POS & menu',
    trackStockHint: 'Deduct ingredients',
    variantDescription: 'Sizes or portions that override the base price.',
    variantPlaceholder: 'e.g. Large / Half Plate',
    showPrepTime: true,
    showModifiers: true,
  },
  general_store: {
    ...DEFAULT_FORM_PRESET,
    stockPlaceholder: 'e.g. Wai Wai Noodles 75g',
    productPlaceholder: 'e.g. Himalayan Tea 500g',
    skuPlaceholder: 'TEA-500G',
    defaultUnit: 'pcs',
    defaultReorderLevel: '10',
    variantPlaceholder: 'e.g. 500g / 1kg Pack',
  },
  grocery: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'grocery item',
    stockItemTitle: 'Grocery item',
    stockPlaceholder: 'e.g. Basmati Rice 25kg Bag',
    productPlaceholder: 'e.g. Fresh Apple (Fuji)',
    skuPlaceholder: 'GRC-RICE-25',
    defaultUnit: 'kg',
    defaultReorderLevel: '10',
    variantPlaceholder: 'e.g. 1 kg / 5 kg / Carton',
  },
  fashion: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'apparel item',
    stockItemTitle: 'Apparel item',
    stockPlaceholder: 'e.g. Cotton Kurta (M / Navy)',
    productTitle: 'Apparel style',
    productPlaceholder: 'e.g. Pashmina Shawl Classic',
    skuPlaceholder: 'FSH-SHL-01',
    defaultUnit: 'pcs',
    defaultReorderLevel: '5',
    variantDescription: 'Sizes and colours with their own SKU and price.',
    variantPlaceholder: 'e.g. M / Black',
  },
  footwear: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'shoe stock item',
    stockItemTitle: 'Shoe stock item',
    stockPlaceholder: 'e.g. Runner Pro (EU 41 / Black)',
    productTitle: 'Shoe model',
    productPlaceholder: 'e.g. Classic Leather Loafer',
    skuPlaceholder: 'FTW-LOAF-41',
    defaultUnit: 'pcs',
    defaultReorderLevel: '3',
    variantDescription: 'EU/UK/US sizes and colours with individual SKU & price.',
    variantPlaceholder: 'e.g. EU 41 / Black',
  },
  electronics: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'device / part',
    stockItemTitle: 'Device / part',
    stockPlaceholder: 'e.g. Type-C Fast Charger 20W',
    productTitle: 'Device / accessory',
    productPlaceholder: 'e.g. Smartphone X Pro 128GB',
    skuPlaceholder: 'ELC-SPX-128',
    defaultUnit: 'pcs',
    defaultReorderLevel: '2',
    variantDescription: 'Storage, RAM, or colour options.',
    variantPlaceholder: 'e.g. 8GB / 256GB / Black',
  },
  wholesale: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'bulk item',
    stockItemTitle: 'Bulk item',
    stockPlaceholder: 'e.g. Sunflower Oil 1L (Carton)',
    productTitle: 'Bulk product',
    productPlaceholder: 'e.g. Refined Flour 50kg Sack',
    skuPlaceholder: 'WHL-FLR-50',
    defaultUnit: 'pcs',
    defaultReorderLevel: '20',
    variantPlaceholder: 'e.g. Carton (12 pcs)',
  },
  hardware: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'material',
    stockItemTitle: 'Material',
    stockPlaceholder: 'e.g. Portland Cement 50kg Bag',
    productTitle: 'Material',
    productPlaceholder: 'e.g. TMT Steel Bar 12mm',
    skuPlaceholder: 'HWD-TMT-12',
    defaultUnit: 'pcs',
    defaultReorderLevel: '10',
    variantPlaceholder: 'e.g. 12mm / 4ft × 8ft Sheet',
  },
  cosmetics: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'beauty item',
    stockItemTitle: 'Beauty item',
    stockPlaceholder: 'e.g. Matte Foundation Shade 02',
    productTitle: 'Beauty product',
    productPlaceholder: 'e.g. Hydrating Serum 30ml',
    skuPlaceholder: 'COS-SRM-30',
    defaultUnit: 'pcs',
    defaultReorderLevel: '5',
    variantDescription: 'Shades, volumes, or fragrances with separate SKU & price.',
    variantPlaceholder: 'e.g. Shade 02 / 30ml',
  },
  furniture: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'furniture item',
    stockItemTitle: 'Furniture item',
    stockPlaceholder: 'e.g. Solid Teak Dining Chair',
    productTitle: 'Furniture item',
    productPlaceholder: 'e.g. 6-Seater Teak Dining Table',
    skuPlaceholder: 'FRN-DNT-06',
    defaultUnit: 'pcs',
    defaultReorderLevel: '1',
    variantDescription: 'Wood finish, colour, or size options.',
    variantPlaceholder: 'e.g. Walnut Finish / Queen Size',
  },
  appliances: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'appliance',
    stockItemTitle: 'Appliance',
    stockPlaceholder: 'e.g. 43" 4K Smart LED TV',
    productTitle: 'Appliance',
    productPlaceholder: 'e.g. Inverter Refrigerator 300L',
    skuPlaceholder: 'APP-REF-300',
    defaultUnit: 'pcs',
    defaultReorderLevel: '2',
    variantPlaceholder: 'e.g. 300L / Silver',
  },
  services: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'supply item',
    stockItemTitle: 'Supply item',
    stockPlaceholder: 'e.g. Thermal Paste Tube',
    productTitle: 'Service',
    productSubtitle: 'Service details, standard rate, and availability. Stock tracking is optional.',
    productPlaceholder: 'e.g. Laptop Full Servicing',
    skuPlaceholder: 'SRV-LAP-01',
    skuHint: 'Internal service code',
    descriptionPlaceholder: 'Scope of service shown on invoices…',
    trackStockHint: 'Optional supplies only',
    variantDescription: 'Tiers, durations, or packages.',
    variantPlaceholder: 'e.g. Standard / Express',
  },
  pharmacy: {
    ...DEFAULT_FORM_PRESET,
    stockItemLabel: 'medicine',
    stockItemTitle: 'Medicine',
    stockPlaceholder: 'e.g. Paracetamol 500mg Strip',
    productTitle: 'Medicine',
    productSubtitle: 'Medicine name, SKU, barcode, pricing, and tax details. Track batches in Batch & Expiry.',
    productPlaceholder: 'e.g. Amoxicillin 500mg Capsule',
    skuPlaceholder: 'MED-AMX-500',
    skuHint: 'Internal medicine code',
    defaultUnit: 'pcs',
    defaultReorderLevel: '20',
    variantDescription: 'Pack sizes or strengths.',
    variantPlaceholder: 'e.g. Strip of 10 / Box of 100',
  },
  other_retail: DEFAULT_FORM_PRESET,
}

export function getIndustryFormPreset(code?: string | null): IndustryFormPreset {
  if (code && code in INDUSTRY_FORM_PRESETS) {
    return INDUSTRY_FORM_PRESETS[code as BusinessTypeCode]
  }
  return DEFAULT_FORM_PRESET
}
