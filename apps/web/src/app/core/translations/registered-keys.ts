import { marker } from '@jsverse/transloco-keys-manager/marker';

export const REGISTERED_TRANSLATION_KEYS = [
  // Keys resolved through helpers or dynamically at runtime (Zod issue-code
  // translation, store error mapping), so the keys manager may not detect them
  // statically.
  marker('ERRORS.DISPLAY_NAME_MAXLENGTH'),
  marker('ERRORS.DISPLAY_NAME_REQUIRED'),
  marker('ERRORS.INTEGER'),
  marker('ERRORS.INVALID_VALUE'),
  marker('ERRORS.LOGIN_FAILED'),
  marker('ERRORS.MAX'),
  marker('ERRORS.MAX_LENGTH'),
  marker('ERRORS.MIN'),
  marker('ERRORS.MIN_LENGTH'),
  marker('ERRORS.REGISTRATION_FAILED'),
  marker('ERRORS.REQUIRED'),
  marker('ERRORS.SERVICE_UNAVAILABLE'),
  marker('ERRORS.UPDATE_FAILED'),
  marker('PROFILE.ROLE_OWNER'),
  marker('PROFILE.ROLE_MEMBER'),
];
