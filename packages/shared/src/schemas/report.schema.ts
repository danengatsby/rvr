import { z } from 'zod';
import { REPORT_EXPORT_FORMATS } from '../constants/index.js';

export const reportExportRequestSchema = z.object({
  format: z.enum(REPORT_EXPORT_FORMATS),
});

export type ReportExportRequestSchema = z.infer<typeof reportExportRequestSchema>;
