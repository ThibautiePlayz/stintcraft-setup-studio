export interface PreviewCheckSummary {
  errors: number;
  warnings: number;
  passed: number;
  hasIssues: boolean;
  blocking: boolean;
}
