/**
 * The shapes StudentVUE actually sends, as far as Prism relies on them.
 *
 * None of this is documented by Edupoint, and districts run different builds,
 * so every field is optional and loosely typed. Normalisation (normalize.ts)
 * is the only place these types are allowed to leak into.
 */

/** A scalar as it appears in StudentVUE JSON: numbers often arrive as strings. */
export type Loose = string | number | boolean | null | undefined;

/** `PXP.GBFocusData`, embedded in PXP2_Gradebook.aspx. */
export interface FocusData {
  Schools?: FocusSchool[];
}

export interface FocusSchool {
  SchoolID?: Loose;
  SchoolId?: Loose;
  SchoolName?: string;
  GradingPeriods?: FocusPeriod[];
}

export interface FocusPeriod {
  GU?: string;
  Gu?: string;
  Name?: string;
  GroupName?: string;
  StartDate?: string;
  EndDate?: string;
  beginDate?: string;
  endDate?: string;
  OrgYearGU?: string;
  OrgYearGu?: string;
  MarkPeriods?: { GU?: string; Gu?: string }[];
  defaultFocus?: boolean;
}

/** One entry of `GradebookFocusClassInfo` → `Classes`. */
export interface FocusClass {
  ID: number | string;
  Name?: string;
  TeacherName?: string;
  ClassDetailControl?: string;
}

/** Class header details scraped from the Grade Book page. */
export interface ClassListing {
  classID: number;
  name?: string | undefined;
  period?: string | undefined;
  room?: string | undefined;
  teacher?: string | undefined;
  email?: string | undefined;
}

/** A row of the assignments grid in the class-details control. */
export interface GridRow {
  gradeBookId?: Loose;
  GBAssignment?: unknown;
  GBAssignmentType?: unknown;
  GBScore?: unknown;
  GBPoints?: unknown;
  GBNotes?: unknown;
  Date?: Loose;
  DueDate?: Loose;
}

/** `genericdata.classdata` → `GetClassData`: the richest per-class payload. */
export interface ClassData {
  classId?: Loose;
  className?: string;
  isAssignmentWeightingOn?: boolean;
  percentageRoundingOn?: boolean;
  percentageRoundingPlaces?: Loose;
  measureTypes?: { id?: Loose; name?: string; weight?: Loose }[];
  measureTypeGrades?: {
    measureTypeId?: Loose;
    measureTypeWeight?: Loose;
    points?: Loose;
    pointsPossible?: Loose;
    calculatedMark?: string;
  }[];
  assignments?: ClassDataAssignment[];
  classGrades?: {
    manualMark?: string;
    calculatedMark?: string;
    points?: Loose;
    pointsPossible?: Loose;
    totalWeightedPercentage?: Loose;
  }[];
  students?: { manualMark?: string; calculatedMark?: string; percentage?: Loose }[];
  reportCardScoreTypes?: { score?: string; minimumValue?: Loose }[];
}

export interface ClassDataAssignment {
  gradeBookId?: Loose;
  assignmentName?: string;
  Measure?: string;
  category?: string;
  measureTypeId?: Loose;
  score?: Loose;
  maxValue?: Loose;
  pointsPossible?: Loose;
  dueDate?: Loose;
  publicNote?: string;
  excused?: boolean;
  isForGrading?: boolean;
  isGradeBookMissingMark?: boolean;
  dropScoreText?: string | null;
  hideInPortal?: boolean;
}

/** A category from the grade-breakdown chart's `data-data-source` attribute. */
export interface ChartCategory {
  name: string;
  weight?: number | undefined;
  grade?: number | undefined;
  points?: number | undefined;
  possible?: number | undefined;
}

/** The grade shown in the class-details header. */
export interface CurrentGrade {
  mark?: string | undefined;
  pct?: number | undefined;
}

/** `PXP_Get_StudentSummary`, returned inside `<JSON_RESPONSE>`. */
export interface StudentSummary {
  personGU?: string;
  students?: {
    name?: string;
    studentGU?: string;
    agu?: Loose;
    schoolName?: string;
    grade?: Loose;
    gradeLevel?: Loose;
    Grade?: Loose;
    photo?: string;
  }[];
}

/** Everything gathered for one class before normalisation. */
export interface RawCourse {
  focusClass: FocusClass;
  listing?: ClassListing | undefined;
  grid: GridRow[];
  current: CurrentGrade;
  chart: ChartCategory[];
  classData?: ClassData | undefined;
  error?: string | undefined;
}

/** The ASP.NET `{ d: { Data, Error, FOCUS_KEY } }` envelope. */
export interface ServiceEnvelope<T> {
  d?: {
    Data?: T | null;
    Error?: string | { Message?: string } | null;
    FOCUS_KEY?: string;
  };
}
