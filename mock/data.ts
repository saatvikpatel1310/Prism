/**
 * The demo gradebook served by the mock portal. Every name, class and score
 * here is invented. Dates are relative to "now" so the demo never goes stale:
 * a positive day is in the past, a negative day is in the future.
 */

/** `unposted`: only appears after /__demo/post, to demo "new since your last visit". */
export type Flag = 'missing' | 'excused' | 'nfg' | 'dropped' | 'hidden' | 'unposted';

/** [name, category, days ago, points possible, score or null (ungraded), flag?, note?] */
export type AssignmentSpec = [string, string, number, number, number | null, Flag?, string?];

export interface ClassSpec {
  id: number;
  period: string;
  name: string;
  teacher: string;
  room: string;
  email: string;
  /** Category weights in percent; empty for a total-points class. */
  weights: Record<string, number>;
  /** Letter cutoffs the district publishes for this class, if any. */
  scale?: [string, number][];
  assignments: AssignmentSpec[];
}

export interface StudentSpec {
  name: string;
  studentGU: string;
  school: string;
  grade: string;
  /** Ids of the classes this student takes. */
  classes: number[];
}

/** Two siblings, so tests can prove one never sees the other's grades. Sign in as "jamie" for the second. */
export const STUDENTS: Record<'alex' | 'jamie', StudentSpec> = {
  alex: {
    name: 'Rivera, Alex J',
    studentGU: '6C1F0E2A-DEMO-4A8B-9C3D-000000000001',
    school: 'Northwood High School',
    grade: '10',
    classes: [41001, 41002, 41003, 41004, 41005, 41006, 41007],
  },
  jamie: {
    name: 'Rivera, Jamie L',
    studentGU: '6C1F0E2A-DEMO-4A8B-9C3D-000000000002',
    school: 'Northwood High School',
    grade: '9',
    classes: [41003, 41005, 41007],
  },
};

export const STUDENT = STUDENTS.alex;

export const DISTRICT = 'Northwood Unified School District (demo)';

const PLUS_MINUS: [string, number][] = [
  ['A+', 97], ['A', 93], ['A-', 90], ['B+', 87], ['B', 83], ['B-', 80],
  ['C+', 77], ['C', 73], ['C-', 70], ['D+', 67], ['D', 63], ['D-', 60], ['F', 0],
];

export const CLASSES: ClassSpec[] = [
  {
    id: 41001,
    period: '1',
    name: 'AP Biology',
    teacher: 'Maya Chen',
    room: '214',
    email: 'mchen@northwood.example',
    weights: { Tests: 50, Labs: 30, Homework: 20 },
    scale: PLUS_MINUS,
    assignments: [
      ['Unit 1 Test: Chemistry of Life', 'Tests', 58, 100, 88],
      ['Unit 2 Test: Cell Structure', 'Tests', 37, 100, 84],
      ['Unit 3 Test: Cellular Energetics', 'Tests', 9, 100, 91],
      ['Enzyme Activity Lab', 'Labs', 51, 40, 37],
      ['Osmosis & Diffusion Lab', 'Labs', 30, 40, 35],
      ['Photosynthesis Lab', 'Labs', 4, 40, 38, undefined, 'Great data analysis.'],
      ['HW 1.1 Water & pH', 'Homework', 60, 10, 10],
      ['HW 2.3 Membranes', 'Homework', 40, 10, 9],
      ['HW 3.1 ATP', 'Homework', 16, 10, 8],
      ['HW 3.4 Respiration', 'Homework', 6, 10, 10],
      ['HW 4.1 Cell Signaling', 'Homework', 2, 10, null, 'missing'],
      ['HW 3.6 Fermentation', 'Homework', 1, 10, 10, 'unposted'],
      ['Unit 4 Test: Cell Communication', 'Tests', -6, 100, null],
      ['Cell Cycle Lab', 'Labs', -10, 40, null],
    ],
  },
  {
    id: 41002,
    period: '2',
    name: 'Honors English 10',
    teacher: 'Daniel Okafor',
    room: '108',
    email: 'dokafor@northwood.example',
    weights: { Essays: 40, 'Reading Quizzes': 25, Participation: 15, 'Final Project': 20 },
    assignments: [
      ['Personal Narrative', 'Essays', 55, 100, 94],
      ['Rhetorical Analysis', 'Essays', 24, 100, 91],
      ['Quiz: Of Mice and Men ch. 1-3', 'Reading Quizzes', 47, 20, 19],
      ['Quiz: Of Mice and Men ch. 4-6', 'Reading Quizzes', 40, 20, 20],
      ['Quiz: Macbeth Acts I-II', 'Reading Quizzes', 12, 20, 17],
      ['Socratic Seminar 1', 'Participation', 33, 25, 25],
      ['Socratic Seminar 2', 'Participation', 5, 25, 23],
      ['Vocabulary Bonus', 'Reading Quizzes', 20, 0, 2],
      ['Quiz: Macbeth Acts III-V', 'Reading Quizzes', -3, 20, null],
      ['Argumentative Essay', 'Essays', -12, 100, null],
    ],
  },
  {
    id: 41003,
    period: '3',
    name: 'Precalculus',
    teacher: 'Priya Natarajan',
    room: '231',
    email: 'pnatarajan@northwood.example',
    weights: {},
    assignments: [
      ['Functions Quiz', 'Quizzes', 56, 30, 27],
      ['Chapter 1 Test', 'Tests', 49, 100, 86],
      ['Polynomials Quiz', 'Quizzes', 35, 30, 24],
      ['Chapter 2 Test', 'Tests', 22, 100, 81],
      ['Problem Set 3', 'Homework', 17, 20, 20],
      ['Problem Set 4', 'Homework', 10, 20, null, 'missing'],
      ['Exponents Quiz', 'Quizzes', 8, 30, 28],
      ['Logarithms Quiz', 'Quizzes', 1, 30, 29, 'unposted'],
      ['Desmos Activity', 'Homework', 7, 10, null, 'excused'],
      ['Chapter 3 Test', 'Tests', -4, 100, null],
    ],
  },
  {
    id: 41004,
    period: '4',
    name: 'AP World History: Modern',
    teacher: 'Robert Alvarez',
    room: '119',
    email: 'ralvarez@northwood.example',
    weights: { Exams: 60, Classwork: 40 },
    scale: PLUS_MINUS,
    assignments: [
      ['Unit 1 Exam', 'Exams', 52, 100, 76],
      ['Unit 2 Exam', 'Exams', 27, 100, 79],
      ['DBQ Practice', 'Classwork', 44, 25, 18],
      ['SAQ Set 1', 'Classwork', 38, 15, 12],
      ['SAQ Set 2', 'Classwork', 18, 15, 11],
      ['Silk Roads Map', 'Classwork', 14, 20, 20],
      ['Primary Source Reading', 'Classwork', 11, 10, 10, 'nfg'],
      ['Teacher-only quiz', 'Classwork', 15, 20, 16, 'hidden'],
      ['LEQ Draft', 'Classwork', 3, 25, null, 'missing'],
      ['Unit 3 Exam', 'Exams', -8, 100, null],
    ],
  },
  {
    id: 41005,
    period: '5',
    name: 'Spanish III',
    teacher: 'Lucía Romero',
    room: '305',
    email: 'lromero@northwood.example',
    weights: { 'Exámenes': 45, 'Tareas': 25, 'Hablar': 30 },
    assignments: [
      ['Examen 1', 'Exámenes', 45, 50, 48],
      ['Examen 2', 'Exámenes', 16, 50, 46],
      ['Tarea: el subjuntivo', 'Tareas', 33, 10, 10],
      ['Tarea: los mandatos', 'Tareas', 13, 10, 9],
      ['Presentación oral', 'Hablar', 25, 30, 29],
      ['Conversación', 'Hablar', 8, 30, 28],
      ['Tarea extra', 'Tareas', 21, 10, 4, 'dropped'],
    ],
  },
  {
    id: 41006,
    period: '6',
    name: 'Honors Chemistry',
    teacher: 'Samuel Brooks',
    room: '220',
    email: 'sbrooks@northwood.example',
    weights: {},
    assignments: [
      ['Measurement Lab', 'Labs', 57, 25, 24],
      ['Atomic Structure Quiz', 'Quizzes', 46, 40, 35],
      ['Unit 1 Test', 'Tests', 39, 100, 87],
      ['Periodic Trends Lab', 'Labs', 29, 25, 22],
      ['Bonding Quiz', 'Quizzes', 19, 40, 37],
      ['Unit 2 Test', 'Tests', 10, 100, 89],
      ['Stoichiometry Lab', 'Labs', 1, 25, 23],
      ['Unit 3 Test', 'Tests', -14, 100, null],
    ],
  },
  {
    id: 41007,
    period: '7',
    name: 'Advisory',
    teacher: 'Jordan Lee',
    room: '101',
    email: 'jlee@northwood.example',
    weights: {},
    assignments: [],
  },
];

/** Two grading periods; the semester is current. Offsets are days from today (positive = past). */
export const PERIODS = [
  { gu: 'DEMO-Q1', name: 'Quarter 1', from: 62, to: 21 },
  { gu: 'DEMO-S1', name: 'Semester 1', from: 62, to: -40 },
];
