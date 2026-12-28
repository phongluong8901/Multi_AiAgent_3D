/**
 * Modular Type Definitions for Master Math 12-Year & International Olympiad Curriculum.
 * Every lesson strictly requires TeX formulas and a step-by-step interactive 3D proof.
 * Strictly zero emojis.
 */

export type MathGrade = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export type MathLevelTier = 'primary' | 'middle' | 'high';
export type MathBranch = 'algebra' | 'geometry';
export type MathDifficulty = 'basic' | 'advanced' | 'olympiad';
export type MathCameraPreset = '3d' | 'front' | 'top';
export type MathTopicId =
  | 'all'
  | 'school_basics'
  | 'relations'
  | 'investigation'
  | 'triangle'
  | 'circle'
  | 'rectangle'
  | 'square'
  | 'circle_angles'
  | 'space_3d'
  | 'identities'
  | 'equations'
  | 'calculus'
  | 'probability'
  | 'trigonometry'
  | 'exp_log'
  | 'number_theory'
  | 'inequalities'
  | 'olympiad_imo';

export type MathSandboxKind =
  | 'blocks_3d'
  | 'fraction_3d'
  | 'motion_3d'
  | 'polygon_3d'
  | 'identity_3d'
  | 'pythagoras_3d'
  | 'circle_3d'
  | 'function_3d'
  | 'inequality_3d'
  | 'number_theory_3d'
  | 'vector_3d'
  | 'solid_3d';

export interface MathParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface MathSymbolNote {
  symbolTeX: string;
  meaning: string;
  colorTag?: 'blue' | 'green' | 'amber' | 'violet' | 'rose';
}

export interface MathProofStep {
  stepTitle: string;
  explanation: string;
  mathTeX?: string;
  sandboxPreset?: Record<string, number>;
}

export interface MathProofSpec {
  methodName: string;
  steps: MathProofStep[];
  qedTeX: string;
}

export interface MathFormulaEntry {
  solution?: import('./theoremProofs').ProofSet;
  derivation?: string[];
  name: string;
  tex: string;
  note?: string;
  proofTeX?: string;
  sandboxPreset?: Record<string, number>;
  level?: MathDifficulty;
}

export interface MathWorkedExample {
  title: string;
  problem: string;
  substitutionTeX: string;
  resultText: string;
  presetParams: Record<string, number>;
}

export interface MathLessonItem {
  /** Giữ tham số gốc cho các ví dụ và bước chứng minh có sẵn. */
  exampleModel?: MathLessonItem;
  id: string;
  grade: MathGrade;
  branch: MathBranch;
  difficulty: MathDifficulty;
  branchSubLabel: string;
  title: string;
  formulaTeX: string;
  subFormulaTeX?: string;
  symbols: MathSymbolNote[];
  proof: MathProofSpec;
  examples: MathWorkedExample[];
  sandboxKind: MathSandboxKind;
  sandboxVariant: string;
  defaultCamera?: MathCameraPreset;
  topics?: MathTopicId[];
  formulaSheet?: MathFormulaEntry[];
  pitfalls?: string[];
  sandboxHint: string;
  params: MathParamDef[];
}

export interface MathGradeBlueprint {
  grade: MathGrade;
  tier: MathLevelTier;
  levelLabel: 'Tiểu học' | 'THCS' | 'THPT';
  algebraRoadmap: string[];
  geometryRoadmap: string[];
  olympiadHighlights: string[];
}
