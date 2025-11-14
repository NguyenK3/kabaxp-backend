import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

export const CurrentUserId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): number => {
    const req = ctx.switchToHttp().getRequest();
    const uid = Number(req?.user?.id);
    if (!Number.isInteger(uid) || uid <= 0)
      throw new UnauthorizedException('Invalid user from token');
    return uid;
  },
);
