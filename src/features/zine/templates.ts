import {
  ASPECT_SPECS,
  SCHEMA_VERSION,
} from "../../types/zine";
import type {
  AspectRatio,
  TemplateSpec,
  Zine,
  ZineLayer,
  ZinePage,
} from "../../types/zine";
import { generateId, resolvePublicAssetUrl } from "./photoAssets";

const TEMPLATE_URLS: Record<AspectRatio, string> = {
  "4:3": "/assets/templates/landscape_4x3.json",
  "1:1": "/assets/templates/square_1x1.json",
  "3:4": "/assets/templates/portrait_3x4.json",
};

const templateCache = new Map<AspectRatio, TemplateSpec>();

export async function loadTemplateForAspect(
  aspectRatio: AspectRatio
): Promise<TemplateSpec> {
  const cached = templateCache.get(aspectRatio);
  if (cached) return cached;

  const url = resolvePublicAssetUrl(TEMPLATE_URLS[aspectRatio]);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载模板配置失败 (${aspectRatio}): ${res.status}`);
  }
  const spec = (await res.json()) as TemplateSpec;
  templateCache.set(aspectRatio, spec);
  return spec;
}

export async function instantiateZineFromTemplate(params: {
  aspectRatio: AspectRatio;
  name: string;
  defaultBgColor?: string;
}): Promise<{ zine: Zine; pages: ZinePage[] }> {
  const tpl = await loadTemplateForAspect(params.aspectRatio);
  const now = Date.now();
  const zineId = generateId("zine");
  const pages: ZinePage[] = tpl.pages.map((pSpec, index) => {
    const pageId = generateId("page");
    const layers: ZineLayer[] = pSpec.layers.map((layerSpec) => ({
      ...(structuredClone(layerSpec) as Omit<ZineLayer, "id">),
      id: generateId("lyr"),
    })) as ZineLayer[];

    const bgColor = params.defaultBgColor || pSpec.background.color;

    return {
      id: pageId,
      zineId,
      index,
      role: pSpec.role,
      label: pSpec.label,
      background: {
        ...pSpec.background,
        color: bgColor,
        defaultColor: bgColor,
      },
      layers,
      status: "blank",
      updatedAt: now,
    };
  });

  const zine: Zine = {
    id: zineId,
    name: params.name,
    aspectRatio: params.aspectRatio,
    templateId: tpl.id,
    templateVersion: tpl.version || ASPECT_SPECS[params.aspectRatio].ratio,
    pageIds: pages.map((p) => p.id),
    photoPool: [],
    createdAt: now,
    updatedAt: now,
    schemaVersion: SCHEMA_VERSION,
  };

  return { zine, pages };
}

export function getNextDefaultZineName(existingZines: Zine[]): string {
  const existingNames = new Set(existingZines.map((z) => z.name.trim().toLowerCase()));
  for (let i = 1; i <= 999; i++) {
    const candidate = `Untitled Zine ${String(i).padStart(2, "0")}`;
    if (!existingNames.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `Untitled Zine ${Date.now()}`;
}
