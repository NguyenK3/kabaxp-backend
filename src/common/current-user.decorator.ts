import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

/**
 * Lấy userId từ req.user.id hoặc header `x-user-id` (dev/local).
 * Tùy hệ thống auth, bạn có thể thay thế logic này.
 */
export const CurrentUserId = createParamDecorator((data: unknown, ctx: ExecutionContext): number => {
  const req = ctx.switchToHttp().getRequest();
  const idFromAuth = req?.user?.id ?? req?.userId;
  const idFromHeader = req?.headers?.['x-user-id'];
  const userId = Number(idFromAuth ?? idFromHeader);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new UnauthorizedException('Missing or invalid user id');
  }
  return userId;
});
