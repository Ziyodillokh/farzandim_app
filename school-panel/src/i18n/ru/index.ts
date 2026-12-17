import type { DeepString } from '../types';
import type { Dict } from '../uz';

import { access } from './access';
import { assessments } from './assessments';
import { attendance } from './attendance';
import { audit } from './audit';
import { auth } from './auth';
import { care } from './care';
import { classes } from './classes';
import { common } from './common';
import { dashboard } from './dashboard';
import { demo } from './demo';
import { development } from './development';
import { enums } from './enums';
import { errors } from './errors';
import { gates } from './gates';
import { learning } from './learning';
import { inbox } from './inbox';
import { cards } from './cards';
import { linkRequests } from './linkRequests';
import { messages } from './messages';
import { nav } from './nav';
import { notifications } from './notifications';
import { parents } from './parents';
import { profile } from './profile';
import { reminders } from './reminders';
import { reports } from './reports';
import { schoolMode } from './schoolMode';
import { settings } from './settings';
import { shell } from './shell';
import { staff } from './staff';
import { staffTime } from './staffTime';
import { teaching } from './teaching';
import { students } from './students';
import { timetable } from './timetable';

export const ru: DeepString<Dict> = {
  common,
  nav,
  auth,
  enums,
  errors,
  shell,
  demo,
  dashboard,
  students,
  classes,
  parents,
  staff,
  staffTime,
  teaching,
  attendance,
  schoolMode,
  messages,
  reminders,
  care,
  learning,
  reports,
  audit,
  settings,
  profile,
  assessments,
  development,
  notifications,
  timetable,
  access,
  linkRequests,
  inbox,
  cards,
  gates,
};


