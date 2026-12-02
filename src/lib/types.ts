// Shared domain types (no runtime imports — safe for client, server and worker).

export type QuestionTypeT = "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SUBJECTIVE";
export type DifficultyT = "EASY" | "MEDIUM" | "HARD";
export type ResponseStatusT = "NOT_VISITED" | "NOT_ANSWERED" | "ANSWERED";
export type RecommendationT = "PENDING_HR_REVIEW" | "QUALIFIED" | "NOT_QUALIFIED" | "CONDITIONALLY_SELECTED";

export interface QuestionOption {
  id: string;
  text: string;
}

export interface RubricCriterion {
  criterion: string;
  maxMarks: number;
  description?: string;
}

/** Frozen copy of a question stored on AttemptQuestion.snapshot (server-side only). */
export interface QuestionSnapshot {
  questionId: string;
  version: number;
  type: QuestionTypeT;
  stem: string;
  options: QuestionOption[];
  correctOptionIds: string[];
  marks: number;
  negativeMarks: number;
  minWords?: number | null;
  maxWords?: number | null;
  expectedAnswer?: string | null;
  rubric?: RubricCriterion[] | null;
  difficulty: DifficultyT;
  topic: string;
  sectionId: string;
  sectionTitle: string;
}

/** What the candidate's browser receives — never includes keys, rubric or expected answer. */
export interface CandidateQuestionView {
  id: string; // AttemptQuestion id
  position: number;
  sectionId: string;
  sectionTitle: string;
  type: QuestionTypeT;
  stem: string;
  options: QuestionOption[];
  marks: number;
  negativeMarks: number;
  minWords?: number | null;
  maxWords?: number | null;
  answerOptionIds: string[];
  answerText: string;
  status: ResponseStatusT;
  markedForReview: boolean;
  saveSeq: number;
}

export interface SectionScore {
  sectionId: string;
  title: string;
  obtained: number;
  max: number;
  percentage: number;
  weightage: number;
  minPercentage: number | null;
  passed: boolean;
}

export interface DriveCustomField {
  key: string;
  label: string;
  required: boolean;
}
