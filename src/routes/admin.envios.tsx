import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Truck } from "lucide-react";
import { useState } from "react";
import { Card, PageTitle, useToast } from "@/components/admin/ui";
import { adminSetShiptyEnabled } from "@/lib/admin";
import { getCatalog, invalidateCatalog } from "@/lib/catalog";

export const Route = createFileRoute("/admin/envios")({
  loader: () => getCatalog(),
  component: Envios,
});

function Envios() {
  const { settings } = Route.useLoaderData();
  const router = useRouter();
  const toast = useToast();
  const save = useServerFn(adminSetShiptyEnabled);
  const [enabled, setEnabled] = useState(settings.shiptyEnabled !== false);
  const [busy, setBusy] = useState(false);

  async function toggle(next: boolean) {
    setBusy(true);
    const previous = enabled;
    setEnabled(next);
    try {
      await save({ data: { enabled: next } });
      invalidateCatalog();
      toast.ok(next ? "Envíos Shipty activados" : "Envíos Shipty desactivados");
      router.invalidate();
    } catch (e) {
      setEnabled(previous);
      toast.error(e);
    }
    setBusy(false);
  }

  return (
    <div>
      {toast.node}
      <PageTitle
        title="Envíos"
        subtitle="Activá o pausá el envío a domicilio con Shipty (Córdoba Capital)."
      />
      <Card className="max-w-xl">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Truck className="h-6 w-6" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Envío a domicilio con Shipty</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Si está apagado, en el checkout no se cotiza envío: el cliente solo puede retirar en
              showroom o contactarte.
            </p>
            <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-4">
              <span className="font-semibold">{enabled ? "Activado" : "Desactivado"}</span>
              <input
                type="checkbox"
                role="switch"
                aria-checked={enabled}
                checked={enabled}
                disabled={busy}
                onChange={(event) => void toggle(event.target.checked)}
                className="h-6 w-11 cursor-pointer accent-[var(--primary)]"
              />
            </label>
          </div>
        </div>
      </Card>
    </div>
  );
}
