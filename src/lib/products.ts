/* ------------------------------------------------------------------ */
/*  Configuración comercial                                            */
/* ------------------------------------------------------------------ */

export const SITE_URL = "https://nexoscba.com";
export const SITE_NAME = "Nexos";
export const WHATSAPP_NUMBER = "5493543625908";
export const WHATSAPP_DISPLAY = "354 362-5908";
export const INSTAGRAM_URL = "https://instagram.com/nexoscba";
export const TIKTOK_URL = "https://www.tiktok.com/@nexoscba";
export const SOCIAL_LINKS = [
  { name: "Instagram", url: INSTAGRAM_URL },
  { name: "TikTok", url: TIKTOK_URL },
  { name: "Facebook", url: "https://www.facebook.com/Nexoscba" },
];

/** Descuento de fábrica en efectivo o transferencia, si el panel no guardó otro. */
export const DEFAULT_TRANSFER_PERCENT = 28;
export const TRANSFER_DISCOUNT = DEFAULT_TRANSFER_PERCENT / 100;
/** Cuotas sin interés con tarjeta (el costo lo absorbe Nexos). */
export const INSTALLMENTS = 6;
export const WARRANTY_MONTHS = 6;

/** Subtítulo de fábrica del banner (se puede cambiar desde el panel). */
export const DEFAULT_HERO_SUBTITLE =
  "Kits Total e Ingco, auriculares, smartwatch, gaming y más. Envíos a todo el país.";

/* ------------------------------------------------------------------ */
/*  Tipos                                                              */
/* ------------------------------------------------------------------ */

export type ProductImage = { src: string; w: number; h: number };
export type Variant = {
  id: number;
  name: string;
  stock: number;
  available: boolean;
  /** Foto de este modelo, entre las fotos del producto. */
  image?: string | null;
};

export type Product = {
  slug: string;
  name: string;
  brand: string | null;
  category: string;
  /** Precio en cuotas con tarjeta. null = sin precio publicado. */
  priceCard: number | null;
  /** Precio con transferencia o efectivo. */
  priceTransfer: number | null;
  stock: number;
  available: boolean;
  images: ProductImage[];
  variants: Variant[];
  short: string;
  /** Package weight in kilograms. Null when it has not been measured. */
  weightKg?: number | null;
  /** Package height in centimeters. */
  heightCm?: number | null;
  /** Package width in centimeters. */
  widthCm?: number | null;
  /** Package depth in centimeters. */
  lengthCm?: number | null;
};

/** A positive package measure, or null when it is missing or zero. */
export function packageMeasure(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

export type Category = {
  slug: string;
  name: string;
  parent?: string | undefined;
  /** <title> SEO (máx. ~60 caracteres) */
  seoTitle: string;
  /** meta description (máx. ~155 caracteres) */
  seoDescription: string;
  /** Texto introductorio visible en la página de la categoría */
  intro: string;
};

/**
 * Producto tal como se guarda.
 * priceTransfer ausente o null usa el descuento general de transferencia.
 */
export type RawProduct = Omit<Product, "priceTransfer"> & {
  priceTransfer?: number | null;
};

export type HeroSettings = {
  title?: string | undefined;
  subtitle?: string | undefined;
  /** Imagen propia subida desde el panel (si no hay, se usa la de fábrica). */
  image?: { lg: string; sm: string } | undefined;
};

export type StoreSettings = {
  hero?: HeroSettings | undefined;
  /** Porcentaje de descuento en efectivo/transferencia para productos sin precio propio. */
  transferDiscount?: number | undefined;
  /** Si es false, el checkout no cotiza ni ofrece envío Shipty. Default: true. */
  shiptyEnabled?: boolean | undefined;
};

export type CatalogData = {
  products: RawProduct[];
  categories: Category[];
  settings: StoreSettings;
};

/* ------------------------------------------------------------------ */
/*  Catálogo vivo                                                      */
/*  Los datos se administran desde el panel (/admin) y se cargan al    */
/*  entrar a la tienda. Estas variables se actualizan con setCatalog.  */
/* ------------------------------------------------------------------ */

export let products: Product[] = [];
export let categories: Category[] = [];
export let topCategories: Category[] = [];
export let brands: string[] = [];
export let settings: StoreSettings = {};
export let catalogLoaded = false;

let transferPercent = DEFAULT_TRANSFER_PERCENT;

/** Porcentaje de descuento entre 0 y 90, con hasta 2 decimales. */
export function normalizeDiscountPercent(percent: number) {
  const clamped = Math.min(90, Math.max(0, percent));
  return Math.round(clamped * 100) / 100;
}

/** Aplica el descuento general guardado en el panel (o el de fábrica si no hay). */
export function applyTransferPercent(percent: number | null | undefined) {
  if (percent == null || !Number.isFinite(percent)) {
    transferPercent = DEFAULT_TRANSFER_PERCENT;
    return;
  }
  transferPercent = normalizeDiscountPercent(percent);
}

/** Precio de efectivo para un porcentaje concreto, redondeado al millar más cercano. */
export function transferPriceAt(priceCard: number | null, percent: number) {
  if (priceCard == null) return null;
  const rate = normalizeDiscountPercent(percent) / 100;
  return Math.round((priceCard * (1 - rate)) / 1000) * 1000;
}

/** Precio sugerido de efectivo: el de cuotas menos el descuento general. */
export function transferPrice(priceCard: number | null) {
  return transferPriceAt(priceCard, transferPercent);
}

/** Precio de efectivo del producto, o el sugerido si todavía no tiene uno propio. */
export function cashPrice(product: { priceCard: number | null; priceTransfer?: number | null }) {
  if (product.priceTransfer != null) return product.priceTransfer;
  return transferPrice(product.priceCard);
}

export function productDiscountPercent(priceCard: number, priceTransfer: number) {
  if (priceCard <= 0 || priceTransfer >= priceCard) return 0;
  return Math.round((1 - priceTransfer / priceCard) * 100);
}

export function setCatalog(data: CatalogData) {
  applyTransferPercent(data.settings.transferDiscount);
  products = data.products.map((p) => ({ ...p, priceTransfer: cashPrice(p) }));
  categories = data.categories;
  topCategories = categories.filter((c) => !c.parent);
  brands = Array.from(
    new Set(products.map((p) => p.brand).filter((b): b is string => Boolean(b))),
  ).sort((a, b) => a.localeCompare(b));
  settings = data.settings ?? {};
  catalogLoaded = true;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

export function getCategory(slug: string) {
  return categories.find((c) => c.slug === slug);
}

export function subcategories(parentSlug: string) {
  return categories.filter((c) => c.parent === parentSlug);
}

/** Productos de una categoría. Si es categoría madre, incluye sus subcategorías. */
export function productsByCategory(slug: string) {
  const subs = subcategories(slug).map((c) => c.slug);
  const set = new Set([slug, ...subs]);
  return products.filter((p) => set.has(p.category));
}

export function categoryTrail(slug: string): Category[] {
  const c = getCategory(slug);
  if (!c) return [];
  const parent = c.parent ? getCategory(c.parent) : undefined;
  return parent ? [parent, c] : [c];
}

/** Marca con la que se muestra cada rama: Electrónica = NEX-GO, el resto = Nexos. */
export type StoreBrand = "nexos" | "nexgo";

export function categoryBrand(categorySlug: string): StoreBrand {
  const c = getCategory(categorySlug);
  const root = c?.parent ?? c?.slug;
  return root === "electronica" ? "nexgo" : "nexos";
}

/** Imagen que se ve al compartir el link (1200x630). */
export function shareImage(brand: StoreBrand) {
  return absoluteUrl(brand === "nexgo" ? "/og-electronica.jpg" : "/og-herramientas.jpg");
}

/** Marca que corresponde a una URL (para el encabezado). */
export function brandForPath(pathname: string): StoreBrand {
  const cat = pathname.match(/^\/categoria\/([^/]+)/);
  if (cat) return categoryBrand(cat[1]!);
  const prod = pathname.match(/^\/productos\/([^/]+)/);
  if (prod) {
    const p = products.find((x) => x.slug === prod[1]);
    if (p) return categoryBrand(p.category);
  }
  return "nexos";
}

export function getProduct(slug: string) {
  return products.find((p) => p.slug === slug);
}

const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

export function formatPrice(n: number) {
  return ars.format(Math.round(n));
}

/** Valor de cada cuota: precio de tarjeta dividido la cantidad de cuotas. */
export function installmentValue(priceCard: number) {
  return Math.round(priceCard / INSTALLMENTS);
}

/** Descuento general exacto (puede tener decimales, por ejemplo 28,67). */
export function discountPercent() {
  return transferPercent;
}

/** Porcentaje que ve el cliente. 28,67 se publica como 29, igual que en las fichas. */
export function publishedDiscountPercent() {
  return Math.round(transferPercent);
}

/** Título de fábrica del banner, siempre con el descuento vigente. */
export function defaultHeroTitle() {
  return `Herramientas a batería y tecnología, con ${publishedDiscountPercent()}% OFF pagando con transferencia`;
}

/** Cambia cualquier porcentaje escrito en un texto por el descuento vigente. */
export function withCurrentDiscount(text: string) {
  const label = `${publishedDiscountPercent()}%`;
  return text.replace(/\d+(?:[.,]\d+)?\s*%/g, label);
}

export function unitsInStock(p: { stock: number; variants: Variant[] }) {
  if (p.variants.length > 0) {
    return p.variants.reduce(
      (sum, variant) => sum + (variant.available && variant.stock > 0 ? variant.stock : 0),
      0,
    );
  }
  return p.stock > 0 ? p.stock : 0;
}

/**
 * Con modelos, el stock es la suma de los que están a la venta.
 * Sin modelos, hace falta el interruptor "A la venta" y unidades en el producto.
 */
export function hasSellableStock(p: { available: boolean; stock: number; variants: Variant[] }) {
  if (p.variants.length > 0) return unitsInStock(p) > 0;
  return p.available && p.stock > 0;
}

/** Foto del modelo, o la principal del producto si ese modelo no tiene una propia. */
export function variantPhoto(
  product: { images: ProductImage[] },
  variant?: { image?: string | null } | null,
) {
  if (variant?.image) {
    const match = product.images.find((image) => image.src === variant.image);
    if (match) return match;
  }
  return product.images[0];
}

export function isPurchasable(p: Product) {
  return hasSellableStock(p) && p.priceCard != null && p.priceTransfer != null;
}

/** Kit de herramientas: el precio público solo se muestra si hay stock. */
export function isKit(p: { name: string; category: string }) {
  return p.category === "kits-herramientas-a-bateria" || /^kit\b/i.test(p.name.trim());
}

export function showPublicPrice(p: Product) {
  if (p.priceCard == null || p.priceTransfer == null) return false;
  if (isKit(p) && !isPurchasable(p)) return false;
  return true;
}

export function whatsappLink(text?: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function absoluteUrl(path: string) {
  return `${SITE_URL}${path}`;
}
