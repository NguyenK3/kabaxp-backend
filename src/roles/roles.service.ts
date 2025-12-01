import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma, AccessLevel } from '../../../generated/prisma/client';

@Injectable()
export class RolesService {
  constructor(private readonly prismaService: PrismaService) {}

  // ---- Roles CRUD ----
  async createRole(name: string) {
    try {
      return await this.prismaService.role.create({ data: { name } });
    } catch (e) {
      if ((e as Prisma.PrismaClientKnownRequestError).code === 'P2002')
        throw new ConflictException('Role name must be unique');
      throw e;
    }
  }

  async updateRole(id: number, data: { name?: string }) {
    await this.ensureRole(id);
    try {
      return await this.prismaService.role.update({ where: { id }, data });
    } catch (e) {
      if ((e as Prisma.PrismaClientKnownRequestError).code === 'P2002')
        throw new ConflictException('Role name must be unique');
      throw e;
    }
  }

  async deleteRole(id: number) {
    // manual cascade in a transaction for safety
    return await this.prismaService.$transaction(async (tx) => {
      await tx.roleHierarchy.deleteMany({
        where: { OR: [{ parentRoleId: id }, { childRoleId: id }] },
      });
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.userRole.deleteMany({ where: { roleId: id } });
      return tx.role.delete({ where: { id } });
    });
  }

  async listRoles(q: {
    page: number;
    pageSize: number;
    q?: string;
    sortBy: 'name' | 'createdAt' | 'foundedYear';
    sortOrder: 'asc' | 'desc';
  }) {
    const where = q.q
      ? { name: { contains: q.q, mode: 'insensitive' as const } }
      : {};
    const [total, items] = await this.prismaService.$transaction([
      this.prismaService.role.count({ where }),
      this.prismaService.role.findMany({
        where,
        orderBy:
          q.sortBy === 'name' ? { name: q.sortOrder } : { id: q.sortOrder },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          _count: {
            select: {
              UserRole: true,
              RolePermission: true,
              asParent: true,
              asChild: true,
            },
          },
        },
      }),
    ]);
    return { total, items };
  }

  async getRoleDetail(id: number) {
    const role = await this.prismaService.role.findUnique({
      where: { id },
      include: {
        asParent: true,
        asChild: true,
        RolePermission: true,
        UserRole: true,
      },
    });
    if (!role) throw new NotFoundException('Role not found');
    const ancestors = await this.getAncestors([id]);
    const descendants = await this.getDescendants([id]);
    return {
      role,
      ancestors: [...ancestors].filter((x) => x !== id),
      descendants: [...descendants].filter((x) => x !== id),
    };
  }

  // ---- Hierarchy management ----
  async addEdge(parentRoleId: number, childRoleId: number) {
    await this.ensureRole(parentRoleId);
    await this.ensureRole(childRoleId);
    if (parentRoleId === childRoleId)
      throw new BadRequestException('Self edge not allowed');
    // cycle check: parent must NOT be a descendant of child
    const descendantsOfChild = await this.getDescendants([childRoleId]);
    if (descendantsOfChild.has(parentRoleId))
      throw new BadRequestException('Edge creates a cycle');
    return this.prismaService.roleHierarchy.upsert({
      where: { parentRoleId_childRoleId: { parentRoleId, childRoleId } },
      update: {},
      create: { parentRoleId, childRoleId },
    });
  }

  async removeEdge(parentRoleId: number, childRoleId: number) {
    await this.prismaService.roleHierarchy.delete({
      where: { parentRoleId_childRoleId: { parentRoleId, childRoleId } },
    });
    return { ok: true };
  }

  // ---- User role assignments ----
  async assignRole(
    userId: number,
    roleId: number,
    context?: Prisma.InputJsonValue,
  ) {
    await this.ensureRole(roleId);
    try {
      return await this.prismaService.userRole.create({
        data: { userId, roleId, context },
      });
    } catch (e) {
      if ((e as Prisma.PrismaClientKnownRequestError).code === 'P2002')
        return { ok: true }; // idempotent on composite PK
      throw e;
    }
  }
  async revokeRole(userId: number, roleId: number) {
    await this.prismaService.userRole.delete({
      where: { userId_roleId: { userId, roleId } },
    });
    return { ok: true };
  }
  async listUserRoles(userId: number) {
    const direct = await this.prismaService.userRole.findMany({
      where: { userId },
      include: { role: true },
    });
    const effectiveIds = await this.getAncestors(direct.map((d) => d.roleId));
    const effective = await this.prismaService.role.findMany({
      where: { id: { in: [...effectiveIds] } },
    });
    return { direct, effective };
  }

  // ---- Permissions ----
  async grantPermission(b: {
    roleId: number;
    permissionId: number;
    objectType: string;
    objectId: number;
    accessLevel?: AccessLevel | null;
  }) {
    return this.prismaService.rolePermission.upsert({
      where: {
        roleId_permissionId_objectType_objectId: {
          roleId: b.roleId,
          permissionId: b.permissionId,
          objectType: b.objectType,
          objectId: b.objectId,
        },
      },
      update: { accessLevel: b.accessLevel ?? null },
      create: { ...b },
    });
  }

  async revokePermission(b: {
    roleId: number;
    permissionId: number;
    objectType: string;
    objectId: number;
  }) {
    await this.prismaService.rolePermission.delete({
      where: { roleId_permissionId_objectType_objectId: { ...b } },
    });
    return { ok: true };
  }

  // ---- Permission evaluation (optional but handy) ----
  async evaluate(userId: number, objectType: string, objectId: number) {
    // Collect effective roles
    const directRoles = await this.prismaService.userRole.findMany({
      where: { userId },
    });
    const roleIds = [
      ...(await this.getAncestors(directRoles.map((r) => r.roleId))),
    ];
    if (!roleIds.length) return { level: 'NONE' as const, roles: [] };

    // Aggregate role permissions for the given object (or wildcard objectId = 0 convention)
    const perms = await this.prismaService.rolePermission.findMany({
      where: { roleId: { in: roleIds }, objectType, objectId },
    });
    const rank = (lvl?: AccessLevel | null) =>
      lvl === 'DELETE' ? 3 : lvl === 'WRITE' ? 2 : lvl === 'READ' ? 1 : 0;
    const best = perms.reduce((m, p) => Math.max(m, rank(p.accessLevel)), 0);
    const level =
      best === 3
        ? 'DELETE'
        : best === 2
          ? 'WRITE'
          : best === 1
            ? 'READ'
            : 'NONE';
    return { level, roles: roleIds };
  }

  // ---- Graph helpers ----
  private async ensureRole(id: number) {
    if (!(await this.prismaService.role.findUnique({ where: { id } })))
      throw new NotFoundException('Role not found');
  }

  private async getDescendants(seed: number[] | Set<number>) {
    const seen = new Set<number>(Array.isArray(seed) ? seed : seed);
    let frontier = Array.from(seen);
    while (frontier.length) {
      const edges = await this.prismaService.roleHierarchy.findMany({
        where: { parentRoleId: { in: frontier } },
      });
      const next = edges
        .map((e) => e.childRoleId)
        .filter((id) => !seen.has(id));
      next.forEach((id) => seen.add(id));
      frontier = next;
    }
    return seen;
  }

  private async getAncestors(seed: number[] | Set<number>) {
    const seen = new Set<number>(Array.isArray(seed) ? seed : seed);
    let frontier = Array.from(seen);
    while (frontier.length) {
      const edges = await this.prismaService.roleHierarchy.findMany({
        where: { childRoleId: { in: frontier } },
      });
      const next = edges
        .map((e) => e.parentRoleId)
        .filter((id) => !seen.has(id));
      next.forEach((id) => seen.add(id));
      frontier = next;
    }
    return seen;
  }
}
