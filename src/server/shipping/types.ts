/** One physical box. Quantity is how many identical boxes go in the shipment. */
export type ShippingParcel = {
  weightKg: number;
  heightCm: number;
  widthCm: number;
  lengthCm: number;
  /** Merchandise value of a single box, in ARS. */
  declaredValue: number;
  quantity: number;
};

export type ShippingDestination = {
  street: string;
  number: string;
  city: string;
  postalCode: string;
  floorApartment?: string;
};

export type ShippingQuoteRequest = {
  /** Used by Correo/Andreani; Shipty ignores it (origin is in their panel). */
  originPostalCode?: string;
  destination: ShippingDestination;
  parcels: ShippingParcel[];
};

/** A priced service the customer can pick. `id` is stable (`provider:service`). */
export type ShippingRate = {
  id: string;
  provider: string;
  service: string;
  label: string;
  price: number;
  detail?: string;
};

export type ShippingProvider = {
  id: string;
  label: string;
  isConfigured(): boolean;
  quote(request: ShippingQuoteRequest): Promise<ShippingRate[]>;
};
