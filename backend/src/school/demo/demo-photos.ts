// «Namuna maktabi» ish rasmlari (TZ P23): muddati o'tgan uy ishlariga topshirilgan ishlar daftar sahifasi rasmi bilan
// keladi — tekshiruvchi «Tekshirish» ekranida rasmni ko'radi, kattalashtiradi. Rasmlar kodda chiziladi
// (`notebook/`), MinIO'ga tiklashdan OLDIN (tranzaksiyadan tashqarida) yuklanadi; telefon ularni mavjud imzolangan
// proksi (`homework-signature.ts`) orqali oladi. MinIO ishlamasa — ogohlantirish, ishlar rasmsiz, tiklash davom etadi.

import { demoId } from './demo-ids';
import { demoHomeworkId, DemoSchoolPlan } from './demo-school.data';
import { FRACTIONS_PAGES, NotebookPage, PRESENT_PERFECT_PAGES, renderNotebookPage } from './notebook/notebook-pages';

export interface DemoPhotoStore {
  upload(key: string, body: Buffer, contentType: string): Promise<void>;
}

export interface DemoPhoto {
  id: string;
  submissionId: string;
  key: string;
  contentType: string;
  size: number;
  position: number;
}

/** Uy ishi kaliti (`demo-school.data.ts` HOMEWORK) → shu ishga topshirilgan daftar sahifalari. */
const PAGES_BY_HOMEWORK: Readonly<Record<string, readonly NotebookPage[]>> = {
  'math-6b': FRACTIONS_PAGES,
  'eng-9a': PRESENT_PERFECT_PAGES,
};

const CONTENT_TYPE = 'image/png';
/** Bitta yuklash shundan uzoq cho'zilsa — MinIO ishlamayapti deb hisoblanadi (tungi tiklash osilib qolmasin). */
export const DEMO_UPLOAD_TIMEOUT_MS = 20_000;

/**
 * MinIO kaliti. Bir topshiriqning barcha ishlari bir xil sahifalarni ko'rsatadi; o'qituvchi topshiriqni o'chirsa — faqat
 * o'sha topshiriq rasmlari o'chadi va keyingi tunda qayta yuklanadi. Kalit barqaror — har tun ustiga yoziladi, yig'ilmaydi.
 */
export const demoPhotoKey = (schoolId: string, assignmentId: string, page: number) =>
  `homework/${schoolId}/${assignmentId}/demo/page-${page}.png`;

/** Sahifa deterministik — bir marta chiziladi (chizish ~1 s; jarayon davomida 3 ta PNG, ~400 KB). */
const rendered = new Map<NotebookPage, Buffer>();
function pagePng(page: NotebookPage): Buffer {
  const cached = rendered.get(page);
  if (cached) return cached;
  const png = renderNotebookPage(page);
  rendered.set(page, png);
  return png;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Sahifalarni chizadi va yuklaydi; muvaffaqiyatli yuklangan topshiriqlar ishlariga rasm qatorlarini qaytaradi. Birinchi
 * xatoda to'xtaydi (MinIO yo'q bo'lsa har topshiriq uchun alohida kutmaslik).
 */
export async function prepareDemoPhotos(
  plan: DemoSchoolPlan,
  store: DemoPhotoStore | undefined,
  warn: (message: string) => void,
  timeoutMs = DEMO_UPLOAD_TIMEOUT_MS,
): Promise<DemoPhoto[]> {
  if (!store) {
    warn('demo school: no photo storage — submissions stay without photos');
    return [];
  }
  const uploaded = new Map<string, { key: string; size: number }[]>();
  for (const [homeworkKey, pages] of Object.entries(PAGES_BY_HOMEWORK)) {
    const assignmentId = demoHomeworkId(homeworkKey);
    if (!plan.submissions.some((s) => s.assignmentId === assignmentId)) continue;
    try {
      const stored: { key: string; size: number }[] = [];
      for (const [i, page] of pages.entries()) {
        const body = pagePng(page);
        const key = demoPhotoKey(plan.school.id, assignmentId, i + 1);
        await withTimeout(store.upload(key, body, CONTENT_TYPE), timeoutMs);
        stored.push({ key, size: body.length });
      }
      uploaded.set(assignmentId, stored);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      warn(`demo school: notebook photos not uploaded (${homeworkKey}): ${reason} — remaining submissions stay without photos`);
      break;
    }
  }
  return plan.submissions.flatMap((s) =>
    (uploaded.get(s.assignmentId) ?? []).map((p, position) => ({
      id: demoId(`photo:${s.id}:${position}`),
      submissionId: s.id,
      key: p.key,
      contentType: CONTENT_TYPE,
      size: p.size,
      position,
    })),
  );
}
