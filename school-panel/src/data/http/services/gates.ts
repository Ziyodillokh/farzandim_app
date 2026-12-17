import type { GateDeviceView, GatePairing } from '@/data/contracts';
import type { gatesService } from '@/data/mock/services/gates';
import type { GateNameInput } from '@/data/schemas/gates';
import { http } from '../client';

const BASE = '/school/gate/devices';
const id = (v: string) => encodeURIComponent(v);

/** «Parvoz Gate» kirish nuqtasi qurilmalari — backend `school/gate` (`gates.manage`). */
export const gatesHttp: typeof gatesService = {
  list: async () => (await http<{ items: GateDeviceView[] }>('GET', BASE)).items,
  create: (input: GateNameInput) => http<GatePairing>('POST', BASE, { body: input }),
  newPairCode: (deviceId: string) => http<GatePairing>('POST', `${BASE}/${id(deviceId)}/pair-code`),
  rename: async (deviceId: string, input: GateNameInput) => (await http<{ device: GateDeviceView }>('PATCH', `${BASE}/${id(deviceId)}`, { body: input })).device,
  remove: async (deviceId: string) => {
    await http<{ ok: true }>('DELETE', `${BASE}/${id(deviceId)}`);
  },
};
