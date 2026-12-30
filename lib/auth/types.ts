export type UserRole = "seeker" | "recruiter";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string | null;
  company: string | null;
  emailVerifiedAt: string | null;
  emailVerificationRequired: boolean;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  aiConsentGranted: boolean;
};

export type AuthErrorCode =
  | "INVALID_INPUT"
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "INVALID_CURRENT_PASSWORD"
  | "INVALID_TOKEN"
  | "EMAIL_SERVICE_UNAVAILABLE"
  | "INVITE_REQUIRED"
  | "INVALID_INVITE"
  | "MFA_REQUIRED"
  | "MFA_INVALID"
  | "MFA_LOCKED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "DATABASE_UNAVAILABLE"
  | "AUTH_FAILED";

export type AuthSuccessResponse = {
  ok: true;
  user: AuthUser;
  emailVerificationSent?: boolean;
};

export type AuthErrorResponse = {
  ok: false;
  error: {
    code: AuthErrorCode | string;
    message: string;
  };
};

export type AuthResponse = AuthSuccessResponse | AuthErrorResponse;
