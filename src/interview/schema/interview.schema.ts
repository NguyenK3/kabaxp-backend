import { z } from 'zod';
import {
  ConsentDto,
  CreateInterviewDto,
  ListQuery,
  NoteDto,
  ProposeSlotsDto,
  ScheduleInterviewDto,
  SubmitFeedbackDto,
} from '../../shared/zod';

export type TCreateInterview = z.infer<typeof CreateInterviewDto>;
export type TScheduleInterview = z.infer<typeof ScheduleInterviewDto>;
export type TSubmitFeedback = z.infer<typeof SubmitFeedbackDto>;
export type TNote = z.infer<typeof NoteDto>;
export type TConsent = z.infer<typeof ConsentDto>;
export type TListQuery = z.infer<typeof ListQuery>;
export type TProposeSlots = z.infer<typeof ProposeSlotsDto>;
