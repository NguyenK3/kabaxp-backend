import { z } from 'zod';
import {
  aiCvContentOutputSchema,
  aiCvDesignBriefSchema,
  aiCvDesignOutputSchema,
} from '../../shared/zod';

export type AiCvDesignBrief = z.infer<typeof aiCvDesignBriefSchema>;
export type AiCvDesignOutput = z.infer<typeof aiCvDesignOutputSchema>;
export type AiCvContentOutput = z.infer<typeof aiCvContentOutputSchema>;
