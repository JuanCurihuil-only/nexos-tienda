import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, CreditCard, Lock } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { Installments } from "@/components/site/Price";
import { useCart } from "@/lib/cart";
import { createOrder, quoteShipping, type ShippingChoice } from "@/lib/checkout";
import { formatPrice, INSTALLMENTS, publishedDiscountPercent, variantPhoto } from "@/lib/products";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [{ title: "Finalizar compra | Nexos" }, { name: "robots", content: "noindex" }],
  }),
  component: Checkout,
});

type Method = "transferencia" | "mercadopago";

function Field({
  id,
  label,
  children,
  hint,
}: {
  id: string;
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="mt-1">{children}</div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const input =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus:border-primary";

function Checkout() {
  const { items, totalTransfer, totalCard, clear } = useCart();
  const navigate = useNavigate();
  const submit = useServerFn(createOrder);
  const quote = useServerFn(quoteShipping);
  const [method, setMethod] = useState<Method>("transferencia");
  const [entrega, setEntrega] = useState<"envio" | "retiro">("envio");
  const [calle, setCalle] = useState("");
  const [numero, setNumero] = useState("");
  const [pisoDepto, setPisoDepto] = useState("");
  const [ciudad, setCiudad] = useState("Córdoba");
  const [cp, setCp] = useState("");
  const [rates, setRates] = useState<ShippingChoice[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [quoting, setQuoting] = useState(false);
  const [rateId, setRateId] = useState<string | null>(null);
  const quoteTimer = useRef<number | undefined>(undefined);
  const quoteSeq = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  function requestQuote(next: {
    street?: string;
    number?: string;
    city?: string;
    postal?: string;
    floor?: string;
    pay?: Method;
  }) {
    window.clearTimeout(quoteTimer.current);
    const street = (next.street ?? calle).trim();
    const number = (next.number ?? numero).trim();
    const city = (next.city ?? ciudad).trim() || "Córdoba";
    const floor = (next.floor ?? pisoDepto).trim();
    const digits = (next.postal ?? cp).replace(/\D/g, "");
    const pay = next.pay ?? method;
    if (!street || !number || digits.length !== 4) {
      quoteSeq.current += 1;
      setRates([]);
      setNotices([]);
      setRateId(null);
      setQuoting(false);
      return;
    }
    setRateId(null);
    setRates([]);
    setQuoting(true);
    quoteTimer.current = window.setTimeout(() => {
      const seq = ++quoteSeq.current;
      void quote({
        data: {
          method: pay,
          street,
          number,
          city,
          postalCode: digits,
          ...(floor ? { floorApartment: floor } : {}),
          items: items.map((i) => ({
            slug: i.product.slug,
            ...(i.variant ? { variantId: i.variant.id } : {}),
            qty: i.qty,
          })),
        },
      })
        .then((res) => {
          if (seq !== quoteSeq.current) return;
          setRates(res.rates);
          setNotices(res.notices);
          setRateId((current) =>
            res.rates.some((rate) => rate.id === current) ? current : (res.rates[0]?.id ?? null),
          );
        })
        .catch((err: unknown) => {
          if (seq !== quoteSeq.current) return;
          setRates([]);
          setRateId(null);
          setNotices([err instanceof Error ? err.message : "No se pudo cotizar el envío."]);
        })
        .finally(() => {
          if (seq === quoteSeq.current) setQuoting(false);
        });
    }, 400);
  }

  if (done) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center" aria-live="polite">
        <p className="text-lg font-semibold">Procesando tu pedido…</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-3xl font-extrabold">Tu carrito está vacío</h1>
        <Link
          to="/catalogo"
          className="mt-6 inline-flex min-h-12 items-center rounded-lg bg-primary px-6 font-semibold text-primary-foreground"
        >
          Ver productos
        </Link>
      </div>
    );
  }

  const shippingPrice =
    entrega === "envio" ? (rates.find((rate) => rate.id === rateId)?.price ?? 0) : 0;
  const productTotal = method === "transferencia" ? totalTransfer : totalCard;
  const total = productTotal + shippingPrice;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (entrega === "envio" && (quoting || !rateId)) {
      setError(
        quoting
          ? "Esperá la cotización del envío."
          : "Completá la dirección en Córdoba Capital y elegí el envío.",
      );
      return;
    }
    const f = new FormData(e.currentTarget);
    const get = (k: string) => {
      const v = String(f.get(k) ?? "").trim();
      return v || undefined;
    };
    setSending(true);
    try {
      const res = await submit({
        data: {
          method,
          items: items.map((i) => ({
            slug: i.product.slug,
            ...(i.variant ? { variantId: i.variant.id } : {}),
            qty: i.qty,
          })),
          customer: {
            nombre: get("nombre") ?? "",
            apellido: get("apellido") ?? "",
            email: get("email") ?? "",
            telefono: get("telefono") ?? "",
            dni: get("dni"),
            entrega,
            calle: get("calle"),
            numero: get("numero"),
            pisoDepto: get("pisoDepto"),
            ciudad: get("ciudad"),
            provincia: get("provincia"),
            cp: entrega === "envio" ? cp : get("cp"),
            notas: get("notas"),
          },
          ...(entrega === "envio" && rateId ? { shippingRateId: rateId } : {}),
        },
      });
      setDone(true);
      clear();
      if (res.redirectUrl) {
        window.location.href = res.redirectUrl;
      } else {
        await navigate({ to: "/pedido/$id", params: { id: res.id } });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        msg.includes("MP_ACCESS_TOKEN")
          ? "El pago con Mercado Pago todavía no está configurado. Elegí transferencia o escribinos por WhatsApp."
          : msg.startsWith("[") || msg.includes("invalid")
            ? "Revisá los datos del formulario."
            : msg,
      );
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Breadcrumbs items={[{ name: "Finalizar compra" }]} />
      <h1 className="mt-4 text-3xl font-extrabold">Finalizar compra</h1>

      <form onSubmit={onSubmit} className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          {/* Medio de pago */}
          <fieldset className="rounded-2xl border border-border bg-card p-5">
            <legend className="px-1 text-lg font-bold">1. ¿Cómo querés pagar?</legend>
            <div className="mt-3 grid gap-3">
              {(
                [
                  {
                    id: "transferencia",
                    icon: Banknote,
                    title: "Transferencia bancaria o efectivo",
                    text: `${publishedDiscountPercent()}% OFF en los productos`,
                  },
                  {
                    id: "mercadopago",
                    icon: CreditCard,
                    title: "Tarjeta, débito o dinero en cuenta (Mercado Pago)",
                    text: `Hasta ${INSTALLMENTS} cuotas sin interés`,
                  },
                ] as const
              ).map((m) => (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 ${
                    method === m.id ? "border-primary bg-primary/5" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="metodo"
                    value={m.id}
                    checked={method === m.id}
                    onChange={() => {
                      setMethod(m.id);
                      if (entrega === "envio") requestQuote({ pay: m.id });
                    }}
                    className="mt-1 h-5 w-5 accent-[var(--primary)]"
                  />
                  <m.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                  <span>
                    <span className="block font-semibold">{m.title}</span>
                    <span className="block text-sm text-muted-foreground">{m.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Datos */}
          <fieldset className="rounded-2xl border border-border bg-card p-5">
            <legend className="px-1 text-lg font-bold">2. Tus datos</legend>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field id="nombre" label="Nombre">
                <input
                  id="nombre"
                  name="nombre"
                  required
                  minLength={2}
                  autoComplete="given-name"
                  className={input}
                />
              </Field>
              <Field id="apellido" label="Apellido">
                <input
                  id="apellido"
                  name="apellido"
                  required
                  minLength={2}
                  autoComplete="family-name"
                  className={input}
                />
              </Field>
              <Field id="email" label="Email">
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  className={input}
                />
              </Field>
              <Field id="telefono" label="Teléfono / WhatsApp">
                <input
                  id="telefono"
                  name="telefono"
                  type="tel"
                  required
                  minLength={6}
                  autoComplete="tel"
                  className={input}
                />
              </Field>
              <Field id="dni" label="DNI o CUIT (opcional)" hint="Para la factura.">
                <input id="dni" name="dni" inputMode="numeric" className={input} />
              </Field>
            </div>
          </fieldset>

          {/* Entrega */}
          <fieldset className="rounded-2xl border border-border bg-card p-5">
            <legend className="px-1 text-lg font-bold">3. Entrega</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    id: "envio",
                    title: "Envío a domicilio",
                    text: "Solo Córdoba Capital, con Shipty.",
                  },
                  {
                    id: "retiro",
                    title: "Retiro en showroom",
                    text: "Córdoba Capital, con visita coordinada.",
                  },
                ] as const
              ).map((o) => (
                <label
                  key={o.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 ${
                    entrega === o.id ? "border-primary bg-primary/5" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="entrega"
                    value={o.id}
                    checked={entrega === o.id}
                    onChange={() => {
                      setEntrega(o.id);
                      if (o.id === "envio") requestQuote({});
                      else {
                        quoteSeq.current += 1;
                        setRates([]);
                        setNotices([]);
                        setRateId(null);
                        setQuoting(false);
                      }
                    }}
                    className="mt-1 h-5 w-5 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block font-semibold">{o.title}</span>
                    <span className="block text-sm text-muted-foreground">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>

            {entrega === "envio" && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <p className="sm:col-span-2 text-sm text-muted-foreground">
                  Por ahora el envío a domicilio es solo dentro de Córdoba Capital.
                </p>
                <div className="sm:col-span-2">
                  <Field id="calle" label="Calle">
                    <input
                      id="calle"
                      name="calle"
                      required
                      autoComplete="address-line1"
                      value={calle}
                      onChange={(event) => {
                        const value = event.target.value;
                        setCalle(value);
                        requestQuote({ street: value });
                      }}
                      className={input}
                    />
                  </Field>
                </div>
                <Field id="numero" label="Número">
                  <input
                    id="numero"
                    name="numero"
                    required
                    autoComplete="address-line2"
                    value={numero}
                    onChange={(event) => {
                      const value = event.target.value;
                      setNumero(value);
                      requestQuote({ number: value });
                    }}
                    className={input}
                  />
                </Field>
                <Field id="pisoDepto" label="Piso / depto. (opcional)">
                  <input
                    id="pisoDepto"
                    name="pisoDepto"
                    value={pisoDepto}
                    onChange={(event) => {
                      const value = event.target.value;
                      setPisoDepto(value);
                      requestQuote({ floor: value });
                    }}
                    className={input}
                  />
                </Field>
                <Field id="ciudad" label="Localidad">
                  <input
                    id="ciudad"
                    name="ciudad"
                    required
                    autoComplete="address-level2"
                    placeholder="Córdoba"
                    value={ciudad}
                    onChange={(event) => {
                      const value = event.target.value;
                      setCiudad(value);
                      requestQuote({ city: value });
                    }}
                    className={input}
                  />
                </Field>
                <Field id="provincia" label="Provincia">
                  <input
                    id="provincia"
                    name="provincia"
                    required
                    autoComplete="address-level1"
                    defaultValue="Córdoba"
                    className={input}
                  />
                </Field>
                <Field
                  id="cp"
                  label="Código postal"
                  hint="4 números. Cotizamos cuando completás calle, número y CP."
                >
                  <input
                    id="cp"
                    name="cp"
                    required
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={8}
                    value={cp}
                    onChange={(event) => {
                      setCp(event.target.value);
                      requestQuote({ postal: event.target.value });
                    }}
                    className={input}
                  />
                </Field>
                <div className="sm:col-span-2 space-y-2">
                  {quoting && (
                    <p className="text-sm text-muted-foreground">Cotizando envío…</p>
                  )}
                  {rates.map((rate) => (
                    <label
                      key={rate.id}
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border-2 p-3 ${
                        rateId === rate.id ? "border-primary bg-primary/5" : "border-border"
                      }`}
                    >
                      <span className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="envio"
                          value={rate.id}
                          checked={rateId === rate.id}
                          onChange={() => setRateId(rate.id)}
                          className="mt-1 h-5 w-5 accent-[var(--primary)]"
                        />
                        <span>
                          <span className="block font-semibold">{rate.label}</span>
                          {rate.detail && (
                            <span className="block text-sm text-muted-foreground">{rate.detail}</span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold">{formatPrice(rate.price)}</span>
                    </label>
                  ))}
                  {notices.map((notice) => (
                    <p key={notice} className="text-sm text-muted-foreground">
                      {notice}
                    </p>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4">
              <Field id="notas" label="Notas (opcional)">
                <textarea id="notas" name="notas" rows={3} className={`${input} h-auto py-2`} />
              </Field>
            </div>
          </fieldset>
        </div>

        {/* Resumen */}
        <aside className="lg:sticky lg:top-40 lg:self-start">
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-lg font-bold">Resumen</h2>
            <ul className="mt-4 space-y-3">
              {items.map((i) => {
                const photo = variantPhoto(i.product, i.variant);
                return (
                <li key={i.key} className="flex gap-3 text-sm">
                  {photo && (
                    <img
                      src={photo.src}
                      alt=""
                      width={56}
                      height={56}
                      className="h-14 w-14 shrink-0 rounded-lg border border-border bg-white object-contain p-1"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium">{i.product.name}</p>
                    {i.variant && <p className="text-xs text-muted-foreground">{i.variant.name}</p>}
                    <p className="text-muted-foreground">x{i.qty}</p>
                  </div>
                  <p className="shrink-0 font-semibold">
                    {formatPrice(
                      (method === "transferencia"
                        ? i.product.priceTransfer!
                        : i.product.priceCard!) * i.qty,
                    )}
                  </p>
                </li>
                );
              })}
            </ul>
            <div className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
              <div className="flex justify-between">
                <span>Productos</span>
                <span className="font-semibold">{formatPrice(productTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Envío</span>
                <span className="font-semibold">
                  {entrega === "retiro"
                    ? "Retiro sin cargo"
                    : shippingPrice > 0
                      ? formatPrice(shippingPrice)
                      : "A cotizar"}
                </span>
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="font-semibold">Total</span>
              <span className="font-display text-3xl font-extrabold">{formatPrice(total)}</span>
            </div>
            {method === "mercadopago" && (
              <div className="mt-3">
                <Installments priceCard={total} />
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={sending || (entrega === "envio" && (quoting || !rateId))}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" aria-hidden />
              {sending
                ? "Procesando…"
                : method === "mercadopago"
                  ? "Pagar con Mercado Pago"
                  : "Confirmar pedido"}
            </button>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {method === "mercadopago"
                ? "Vas a completar el pago en el sitio seguro de Mercado Pago."
                : "Te mostramos los datos para transferir al confirmar."}
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
