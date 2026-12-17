import { settings } from "@/lib/products";
import { env } from "../env";
import { buildShipment, normalizePostalCode, type QuoteLine } from "./parcels";
import { shipty } from "./shipty";
import type { ShippingDestination, ShippingProvider, ShippingRate } from "./types";

/** Solo Shipty por ahora (Córdoba Capital). Correo/Andreani quedan en el repo pero inactivos. */
const providers: ShippingProvider[] = [shipty];

const COVERAGE_HINT =
  "Por ahora solo enviamos dentro de Córdoba Capital con Shipty. Si tu dirección está fuera de cobertura, escribinos por WhatsApp.";

const DISABLED_HINT =
  "El envío a domicilio está desactivado por el momento. Podés retirar en showroom o escribinos por WhatsApp.";

export type QuoteDestinationInput = {
  street: string;
  number: string;
  city: string;
  postalCode: string;
  floorApartment?: string;
};

function publicError(provider: ShippingProvider, error: unknown) {
  const detail = error instanceof Error ? error.message : "";
  console.error(`[shipping] ${provider.id}`, error);
  if (/token 401|token 403|cotización 401|cotización 403/.test(detail)) {
    return `${provider.label} rechazó las credenciales.`;
  }
  if (detail && !detail.startsWith("token") && !detail.startsWith("cotización")) return detail;
  return `${provider.label} no pudo cotizar este envío.`;
}

function normalizeDestination(input: QuoteDestinationInput): ShippingDestination {
  const street = input.street.trim();
  const number = input.number.trim();
  const city = input.city.trim() || "Córdoba";
  const postalCode = normalizePostalCode(input.postalCode);
  const floorApartment = input.floorApartment?.trim();
  if (!street) throw new Error("Completá la calle.");
  if (!number) throw new Error("Completá el número.");
  if (!postalCode) throw new Error("El código postal tiene que tener 4 números.");
  return {
    street,
    number,
    city,
    postalCode,
    ...(floorApartment ? { floorApartment } : {}),
  };
}

export async function quoteShipment(input: {
  items: QuoteLine[];
  method: "transferencia" | "mercadopago";
  destination: QuoteDestinationInput;
}): Promise<{ rates: ShippingRate[]; notices: string[] }> {
  const destination = normalizeDestination(input.destination);
  const origin = normalizePostalCode(env("SHIPPING_ORIGIN_POSTAL_CODE") ?? "") ?? undefined;

  if (settings.shiptyEnabled === false) {
    throw new Error(DISABLED_HINT);
  }

  const { parcels } = buildShipment(input.items, input.method);
  const active = providers.filter((provider) => provider.isConfigured());
  if (active.length === 0) {
    throw new Error("El envío todavía no está configurado. Escribinos por WhatsApp.");
  }

  const settled = await Promise.all(
    active.map(async (provider) => {
      try {
        const rates = await provider.quote({
          ...(origin ? { originPostalCode: origin } : {}),
          destination,
          parcels,
        });
        return { rates, notice: undefined as string | undefined };
      } catch (error) {
        return { rates: [] as ShippingRate[], notice: publicError(provider, error) };
      }
    }),
  );

  const rates = settled
    .flatMap((result) => result.rates)
    .sort((a, b) => a.price - b.price || a.label.localeCompare(b.label, "es"));
  const notices = settled.flatMap((result) => (result.notice ? [result.notice] : []));
  if (rates.length === 0) {
    throw new Error(notices[0] ?? COVERAGE_HINT);
  }
  return { rates, notices };
}

export async function pricedRate(
  input: {
    items: QuoteLine[];
    method: "transferencia" | "mercadopago";
    destination: QuoteDestinationInput;
  },
  rateId: string,
) {
  const { rates } = await quoteShipment(input);
  const rate = rates.find((entry) => entry.id === rateId);
  if (!rate) throw new Error("La cotización cambió. Volvé a elegir el envío.");
  return rate;
}
