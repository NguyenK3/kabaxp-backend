import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { InterviewService } from './interview.service';
import {
  ConsentDto,
  CreateInterviewDto,
  ListQuery,
  NoteDto,
  ProposeSlotsDto,
  ScheduleInterviewDto,
  SubmitFeedbackDto,
} from '../shared/zod';
import { TProposeSlots } from './schema/interview.schema';

@Controller('interview')
export class InterviewController {
  constructor(private readonly interviewService: InterviewService) {}

  @Post()
  async create(@Body() raw: unknown) {
    const body = CreateInterviewDto.parse(raw);
    return this.interviewService.create(body);
  }

  @Post(':id/schedule')
  async schedule(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Number(idRaw);
    const body = ScheduleInterviewDto.parse(raw);
    return this.interviewService.schedule(id, body);
  }

  @Post(':id/feedback')
  async submitFeedback(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Number(idRaw);
    const body = SubmitFeedbackDto.parse(raw);
    return this.interviewService.submitFeedback(id, body);
  }

  @Get(':id/feedback')
  async listFeedback(@Param('id') idRaw: string) {
    const id = Number(idRaw);
    return this.interviewService.listFeedback(id);
  }

  @Post(':id/notes')
  async addNote(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Number(idRaw);
    const body = NoteDto.parse(raw);
    return this.interviewService.addNote(id, body);
  }

  @Post(':id/consent')
  async consent(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Number(idRaw);
    const body = ConsentDto.parse(raw);
    return this.interviewService.updateConsent(id, body.recording);
  }

  @Get()
  async list(@Query() raw: unknown) {
    const q = ListQuery.parse(raw);
    return this.interviewService.list(q);
  }

  @Post(':id/slots/propose')
  async proposeSlots(@Param('id') idRaw: string, @Body() raw: unknown) {
    const id = Number(idRaw);
    const body: TProposeSlots = ProposeSlotsDto.parse(raw);
    return this.interviewService.proposeSlots(id, body);
  }
}
