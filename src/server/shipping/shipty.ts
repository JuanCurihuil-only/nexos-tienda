import { env } from "../env";
import type { ShippingProvider, ShippingQuoteRequest, ShippingRate } from "./types";

const BASE = "https://app.shipty.site/api/v1";

type ShiptyRateOk = {
  available: true;
  price: number;
  currency?: string;
  name: string;
  min_delivery_date?: string;
  max_delivery_date?: string;
  service_code?: string;
  test?: boolean;
};

type ShiptyRateNo = {
  available: false;
  reason?: string;
  message?: string;
};

type ShiptyError = {
  error?: { code?: string; message?: string };
};

function apiKey() {
  return env("SHIPTY_KEY") ?? null;
}

function formatWindow(min?: string, max?: string) {
  if (!min && !max) return undefined;
  try {
    const fmt = new Intl.DateTimeFormat("es-AR", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    if (min && max) {
      return `${fmt.format(new Date(min))} – ${fmt.format(new Date(max))}`;
    }
    return fmt.format(new Date(min ?? max!));
  } catch {
    return undefined;
  }
}

async function readJson(res: Response) {
  try {
    return (await res.json()) as ShiptyRateOk | ShiptyRateNo | ShiptyError;
  } catch {
    throw new Error(`cotización ${res.status}`);
  }
}

export const shipty: ShippingProvider = {
  id: "shipty",
  label: "Shipty",
  isConfigured: () => apiKey() != null,
  async quote(request: ShippingQuoteRequest): Promise<ShippingRate[]> {
    const key = apiKey();
    if (!key) return [];

    const items = request.parcels.flatMap((parcel) =>
      Array.from({ length: parcel.quantity }, () => ({
        quantity: 1,
        weight_kg: Math.round(parcel.weightKg * 100) / 100,
        length_cm: Math.ceil(parcel.lengthCm),
        width_cm: Math.ceil(parcel.widthCm),
        height_cm: Math.ceil(parcel.heightCm),
      })),
    );

    let res: Response;
    try {
      res = await fetch(`${BASE}/rates`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          destination: {
            street: request.destination.street,
            number: request.destination.number,
            city: request.destination.city,
            postal_code: request.destination.postalCode,
          },
          items,
        }),
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new Error("cotización timeout");
    }

    const body = await readJson(res);

    if (!res.ok) {
      const code = "error" in body ? body.error?.code : undefined;
      if (res.status === 401 || res.status === 403) {
        throw new Error(`cotización ${res.status}`);
      }
      if (code === "out_of_coverage" || code === "address_not_found" || code === "freight_required") {
        return [];
      }
      throw new Error(`cotización ${res.status}`);
    }

    if (!("available" in body) || !body.available) {
      return [];
    }

    const service = body.service_code?.trim() || "shipty_24h";
    const detail = formatWindow(body.min_delivery_date, body.max_delivery_date);
    const rate: ShippingRate = {
      id: `shipty:${service}`,
      provider: "shipty",
      service,
      label: body.name?.trim() || "Shipty — envío a domicilio",
      price: Math.round(Number(body.price)),
      ...(detail ? { detail } : {}),
    };
    if (rate.price <= 0) return [];
    return [rate];
  },
};
