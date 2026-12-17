import { z } from 'zod';

import { GATE_NAME_MAX } from '@/data/contracts';
import { msg } from './common';

/** «Parvoz Gate» qurilmasi nomi (qo'shish va nomini o'zgartirish, backend bilan bir xil): 1–60 belgi. */
export const gateNameSchema = z.object({
  name: z.string({ required_error: msg.required }).trim().min(1, msg.required).max(GATE_NAME_MAX, msg.tooLong),
});

export type GateNameInput = z.input<typeof gateNameSchema>;
