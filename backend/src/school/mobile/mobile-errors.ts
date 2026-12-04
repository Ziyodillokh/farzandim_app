// «Parvoz Ustoz» to'siq javoblari (TZ E31): ilova `code` bo'yicha holat ekranini tanlaydi —
// MOBILE_PANEL_ONLY («Ish joyingiz — Maktab paneli»), MOBILE_NO_ASSIGNMENT («vakolat yo'q»), SCHOOL_SUSPENDED,
// APP_DISABLED (maktabda ilova vaqtincha o'chirilgan), TOTP_SETUP_REQUIRED, PASSWORD_CHANGE_REQUIRED.

import { HttpException, HttpStatus } from '@nestjs/common';

export function mobileError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

/** TZ U09: maktab bo'yicha o'chirish kaliti yoqilgan — sessiya saqlanadi, kalit o'chirilgach ilova yana ishlaydi. */
export function appDisabled(): HttpException {
  return mobileError(HttpStatus.FORBIDDEN, 'APP_DISABLED', 'The app is disabled for this school');
}
