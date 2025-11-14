export const ACCESS_TOKEN_EXPIRES = Number(process.env.JWT_ACCESS_TTL || 900); // 15m default
export const REFRESH_TOKEN_EXPIRES = Number(
  process.env.JWT_REFRESH_TTL || 2592000,
); // 30d default