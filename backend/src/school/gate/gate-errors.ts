// «Parvoz Gate» xatolari — javob `{ statusCode, code, message }`; qurilma agenti `code` bo'yicha harakat qiladi.

import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { MAX_GATE_DEVICES } from './gate-codes';

/** Maktabda qurilmalar soni chegarada. */
export const gateLimit = () =>
  new ConflictException({ code: 'GATE_LIMIT', message: 'Gate device limit reached', limit: MAX_GATE_DEVICES });

/** Ulash kodi noto'g'ri, muddati o'tgan yoki ishlatilgan — agent yangi kod so'raydi. */
export const gateCodeInvalid = () =>
  new BadRequestException({ code: 'GATE_CODE_INVALID', message: 'Pair code is invalid or expired' });

/** Kalit noto'g'ri yoki qurilma paneldan o'chirilgan — agent to'xtaydi va qayta ulashni kutadi. */
export const gateTokenInvalid = () =>
  new UnauthorizedException({ code: 'GATE_TOKEN_INVALID', message: 'Device token is invalid' });

/** Maktab vaqtincha to'xtatilgan — kalit saqlanadi, agent keyinroq qayta urinadi. */
export const gateSchoolSuspended = () =>
  new ForbiddenException({ code: 'SCHOOL_SUSPENDED', message: 'School is suspended' });
