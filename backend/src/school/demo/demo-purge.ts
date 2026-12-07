// «Namuna maktabi» tiklashida o'chiriladigan jadvallar (TZ P23): sxemadagi `schoolId` maydoni bor HAR BIR model —
// kelajakda qo'shiladigan jadvallar ham avtomatik qamraladi. Saqlanadiganlar (xodimlar, ularning sessiyalari, smena)
// chiqarib tashlanadi. Tartib: Restrict / NoAction bog'lanishda bola ota-onadan oldin (Cascade va SetNull tartib
// talab qilmaydi).

import { Prisma } from '@prisma/client';

export interface PurgeField {
  name: string;
  kind: string;
  type?: string;
  relationFromFields?: readonly string[];
  relationOnDelete?: string;
}

export interface PurgeModel {
  name: string;
  fields: readonly PurgeField[];
}

/** Tiklashda saqlanadi: tekshiruvchi tizimdan chiqib ketmasin (sessiyalar), xodim va smena qatorlari yangilanadi. */
export const DEMO_PRESERVED_MODELS = ['SchoolStaff', 'SchoolStaffSession', 'SchoolShift'] as const;

const ORDER_FREE = new Set(['Cascade', 'SetNull']);

/** O'chirish tartibi (model nomlari). Restrict halqasi bo'lsa — xato: jim noto'g'ri tartib o'rniga testda ko'rinadi. */
export function demoPurgeOrder(
  models: readonly PurgeModel[] = Prisma.dmmf.datamodel.models as readonly PurgeModel[],
  preserved: readonly string[] = DEMO_PRESERVED_MODELS,
): string[] {
  const keep = new Set(preserved);
  const targets = models.filter((m) => !keep.has(m.name) && m.fields.some((f) => f.kind === 'scalar' && f.name === 'schoolId'));
  const names = new Set(targets.map((m) => m.name));
  // parents.get(A) — A dan KEYIN o'chirilishi kerak bo'lgan (A Restrict bilan bog'langan) modellar.
  const parents = new Map(targets.map((m) => [m.name, restrictParents(m, names)]));

  const order: string[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  // Ota-ona bolalaridan keyin: avval «menga bog'langan bolalar», keyin o'zim — teskari tartibdagi DFS.
  const children = new Map<string, string[]>(targets.map((m) => [m.name, []]));
  for (const [child, ps] of parents) for (const p of ps) children.get(p)!.push(child);

  const visit = (name: string): void => {
    if (state.get(name) === 'done') return;
    if (state.get(name) === 'visiting') throw new Error(`demo purge: Restrict cycle at ${name}`);
    state.set(name, 'visiting');
    for (const child of children.get(name)!) visit(child);
    state.set(name, 'done');
    order.push(name);
  };
  for (const m of targets) visit(m.name);
  return order;
}

function restrictParents(model: PurgeModel, names: ReadonlySet<string>): string[] {
  return model.fields
    .filter((f) => f.kind === 'object' && (f.relationFromFields?.length ?? 0) > 0)
    .filter((f) => f.type !== model.name && names.has(f.type!) && !ORDER_FREE.has(f.relationOnDelete ?? ''))
    .map((f) => f.type!);
}

/** Prisma delegat nomi: `SchoolClass` → `schoolClass`. */
export const delegateName = (model: string) => model.charAt(0).toLowerCase() + model.slice(1);
