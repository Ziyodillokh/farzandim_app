// Maktabning o'z fanlari (`/school/custom-subjects`) kirish sxemasi. Xabarlar — panel i18n kalitlari (`errors.form.*`).

import { z } from 'zod';
import { cleanSubjectName } from '../common/school-subjects';
import { msg } from '../common/school-zod';

/** Fan nomi chegaralari (panel bilan bir xil). */
export const MIN_CUSTOM_SUBJECT = 2;
export const MAX_CUSTOM_SUBJECT = 40;
/** Bitta maktabdagi o'z fanlari soni chegarasi. */
export const MAX_CUSTOM_SUBJECTS = 100;

export const customSubjectMsg = {
  limit: 'errors.form.customSubjectLimit',
} as const;

export const customSubjectCreateSchema = z.object({
  /** Chetdagi bo'shliqlarsiz, ichki bo'shliqlar bitta («Arab   tili» -> «Arab tili»). */
  name: z
    .string({ error: msg.required })
    .transform(cleanSubjectName)
    .pipe(z.string().min(1, msg.required).min(MIN_CUSTOM_SUBJECT, msg.tooShort).max(MAX_CUSTOM_SUBJECT, msg.tooLong)),
});

export type CustomSubjectCreateInput = z.output<typeof customSubjectCreateSchema>;
