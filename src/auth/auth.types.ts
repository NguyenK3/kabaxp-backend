export interface PublicUser {
  id: number;
  email: string;
  firstName?: string;
  lastName?: string;
  emailVerifiedAt?: Date;
  lastLoginAt?: Date;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}
