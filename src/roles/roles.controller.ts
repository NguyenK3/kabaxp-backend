import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  AssignRoleDto,
  ConnectEdgeDto,
  CreateRoleDto,
  EvaluateDto,
  GrantPermissionDto,
  ListUserRolesParams,
  RevokeRoleParams,
  RoleIdParams,
  UpdateRoleDto,
} from '../shared/zod';
import * as roleSchema from './schema/role.schema';
import { JwtAccessGuard } from '../auth/guards/jwt.guard';
import { PolicyGuard } from '../rbac/policy.guard';

@UseGuards(JwtAccessGuard, PolicyGuard)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  async create(
    @Body(new ZodValidationPipe(CreateRoleDto)) body: roleSchema.TCreateRoleDto,
  ) {
    return await this.rolesService.createRole(body.name);
  }

  @Get()
  async list(
    @Query(new ZodValidationPipe(roleSchema.ListQuery))
    q: roleSchema.TListQuery,
  ) {
    return await this.rolesService.listRoles(q);
  }

  @Get(':id')
  async detail(
    @Param(new ZodValidationPipe(RoleIdParams)) p: roleSchema.TRoleIdParams,
  ) {
    return await this.rolesService.getRoleDetail(p.id);
  }

  @Patch(':id')
  async update(
    @Param(new ZodValidationPipe(RoleIdParams)) p: roleSchema.TRoleIdParams,
    @Body(new ZodValidationPipe(UpdateRoleDto)) b: roleSchema.TUpdateRoleDto,
  ) {
    return await this.rolesService.updateRole(p.id, b);
  }

  @Delete(':id')
  async remove(
    @Param(new ZodValidationPipe(RoleIdParams)) p: roleSchema.TRoleIdParams,
  ) {
    return this.rolesService.deleteRole(p.id);
  }

  // ---- hierarchy ----
  @Post('edges')
  async connect(
    @Body(new ZodValidationPipe(ConnectEdgeDto)) b: roleSchema.TConnectEdgeDto,
  ) {
    return this.rolesService.addEdge(b.parentRoleId, b.childRoleId);
  }

  @Delete('edges')
  async disconnect(
    @Body(new ZodValidationPipe(ConnectEdgeDto)) b: roleSchema.TConnectEdgeDto,
  ) {
    return this.rolesService.removeEdge(b.parentRoleId, b.childRoleId);
  }

  // ---- assignments ----
  @Post('assign')
  async assign(
    @Body(new ZodValidationPipe(AssignRoleDto)) b: roleSchema.TAssignRoleDto,
  ) {
    return this.rolesService.assignRole(b.userId, b.roleId, b.context);
  }

  @Delete('assign')
  async revoke(
    @Body(new ZodValidationPipe(RevokeRoleParams))
    b: roleSchema.TRevokeRoleParams,
  ) {
    return this.rolesService.revokeRole(b.userId, b.roleId);
  }

  @Get('users/:userId')
  async userRoles(
    @Param(new ZodValidationPipe(ListUserRolesParams))
    p: roleSchema.TListUserRolesParams,
  ) {
    return this.rolesService.listUserRoles(p.userId);
  }

  // ---- permissions ----
  @Post('permissions/grant')
  async grant(
    @Body(new ZodValidationPipe(GrantPermissionDto))
    b: roleSchema.TGrantPermissionDto,
  ) {
    return this.rolesService.grantPermission(b);
  }

  @Delete('permissions/revoke')
  async revokePermission(
    @Body(new ZodValidationPipe(roleSchema.RevokePermissionDto))
    b: roleSchema.TRevokePermissionDto,
  ) {
    return this.rolesService.revokePermission(b);
  }

  @Post('evaluate')
  async evaluate(
    @Body(new ZodValidationPipe(EvaluateDto)) b: roleSchema.TEvaluateDto,
  ) {
    return this.rolesService.evaluate(b.userId, b.objectType, b.objectId);
  }
}
