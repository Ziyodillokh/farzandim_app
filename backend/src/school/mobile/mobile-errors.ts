// «Parvoz Ustoz» to'siq javoblari (TZ E31): ilova `code` bo'yicha holat ekranini tanlaydi —
// MOBILE_PANEL_ONLY («Ish joyingiz — Maktab paneli»), MOBILE_NO_ASSIGNMENT («vakolat yo'q»), SCHOOL_SUSPENDED,
// TOTP_SETUP_REQUIRED, PASSWORD_CHANGE_REQUIRED.

import { HttpException, HttpStatus } from '@nestjs/common';

export function mobileError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message }, status);
}
