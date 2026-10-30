import { addCatalogImageAction, removeCatalogImageAction } from "@/lib/catalog/actions";
import { MAX_IMAGES } from "@/lib/catalog/schema";
import { toPersianDigits } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { ConfirmDeleteButton } from "./confirm-delete";
import { AddImageForm } from "./add-image-form";

type Img = { id: string; upload: { path: string; thumbPath: string | null; alt: string } };

/** Image list + upload form for a service, package or product (admin). */
export function CatalogImages({ ownerKind, ownerId, images }: { ownerKind: "service" | "package" | "product"; ownerId: string; images: Img[] }) {
  return (
    <Card className="space-y-4" data-testid="catalog-images">
      <h2 className="font-bold">
        تصاویر ({toPersianDigits(String(images.length))} از {toPersianDigits(String(MAX_IMAGES))})
      </h2>
      {images.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {images.map((img) => (
            <li key={img.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- our own /media thumbnail */}
              <img src={`/media/${img.upload.thumbPath ?? img.upload.path}`} alt={img.upload.alt} width={96} height={96} className="h-24 w-24 rounded-lg border border-border object-cover" />
              <div className="absolute -top-2 -start-2">
                <ConfirmDeleteButton id={img.id} label={img.upload.alt} action={removeCatalogImageAction} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {images.length < MAX_IMAGES && <AddImageForm ownerKind={ownerKind} ownerId={ownerId} action={addCatalogImageAction} />}
    </Card>
  );
}
