import { describe, expect, it } from 'vitest';
import {
  defaultPeriodIndex,
  isLoginPage,
  readAssignmentGrid,
  readCategoryChart,
  readClassListings,
  readCurrentGrade,
  readFocusData,
  readJsonResponse,
  readNavLinks,
} from '../../src/studentvue/scrape';

describe('Grade Book page', () => {
  it('reads GBFocusData', () => {
    expect(readFocusData('<script>PXP.GBFocusData = {"Schools":[]};</script>')).toEqual({ Schools: [] });
  });

  it('reads class headers', () => {
    const html = `
      <div class="row gb-class-header" data-guid="41001">
        <button class="course-title">1: AP Biology</button>
        <div class="teacher-room">Room: 214</div><span class="teacher">Maya Chen</span>
        <a href="mailto:mchen@school.example">email</a>
      </div>
      <div class="gb-class-header"><span data-focus='{"classID":41002}'></span><button class="course-title">Spanish</button></div>`;
    expect(readClassListings(html)).toEqual([
      { classID: 41001, name: 'AP Biology', period: '1', room: '214', teacher: 'Maya Chen', email: 'mchen@school.example' },
      { classID: 41002, name: 'Spanish', period: undefined, room: undefined, teacher: undefined, email: undefined },
    ]);
  });

  it('picks the period to open first', () => {
    const now = new Date(2026, 9, 1).getTime();
    expect(defaultPeriodIndex([{}, { defaultFocus: true }, {}], now)).toBe(1);
    expect(defaultPeriodIndex([{ StartDate: '8/1/2026', EndDate: '10/15/2026' }, { StartDate: '10/16/2026', EndDate: '1/1/2027' }], now)).toBe(0);
    expect(defaultPeriodIndex([{ GroupName: 'Regular' }, { GroupName: 'Progress' }], now)).toBe(0);
    expect(defaultPeriodIndex([{}, {}, {}], now)).toBe(2);
  });

  it('collects links to the rest of the portal, minus the pages Prism replaces', () => {
    const html = `<a href="PXP2_Attendance.aspx?AGU=0" data-desc="Attendance">x</a>
      <a href="PXP2_Gradebook.aspx">Grade Book</a><a href="PXP2_Logout.aspx">Log Out</a>
      <a href="javascript:void(0)">Menu</a><a href="PXP2_Documents.aspx">Documents</a><a href="PXP2_Documents.aspx">Dup</a>`;
    expect(readNavLinks(html, 'https://sis.example/svue/')).toEqual([
      { name: 'Attendance', href: 'https://sis.example/svue/PXP2_Attendance.aspx?AGU=0' },
      { name: 'Documents', href: 'https://sis.example/svue/PXP2_Documents.aspx' },
    ]);
  });
});

describe('class details', () => {
  const html = `
    <div id="current-grade"><span class="mark">B+</span> <span class="score">89.6%</span></div>
    <div class="chart" data-data-source='[{"Category":"Tests","PctOfGrade":"50.000","Points":"170"},{"Category":"TOTAL"}]'></div>
    <script>init({ dataSource: [{"nope":1}] });</script>
    <script>$('#AssignmentsGrid').dxDataGrid({ dataSource: [{"gradeBookId":5,"GBAssignment":"Lab"}] });</script>`;

  it('reads the header grade', () => {
    expect(readCurrentGrade(html)).toEqual({ mark: 'B+', pct: 89.6 });
    expect(readCurrentGrade('<div id="current-grade"><span class="mark">N/A</span><span class="score">N/A</span>')).toEqual({
      mark: undefined,
      pct: undefined,
    });
  });

  it('reads the category chart, skipping the total row', () => {
    expect(readCategoryChart(html)).toEqual([{ name: 'Tests', weight: 50, grade: undefined, points: 170, possible: undefined }]);
  });

  it("prefers the assignments grid's data source", () => {
    expect(readAssignmentGrid(html)).toEqual([{ gradeBookId: 5, GBAssignment: 'Lab' }]);
    expect(readAssignmentGrid('')).toEqual([]);
  });
});

describe('session', () => {
  it('reads the summary from XMLDoRequest, with or without CDATA', () => {
    expect(readJsonResponse('<x><JSON_RESPONSE><![CDATA[{"students":[]}]]></JSON_RESPONSE></x>')).toEqual({ students: [] });
    expect(readJsonResponse('<JSON_RESPONSE>{"personGU":"p"}</JSON_RESPONSE>')).toEqual({ personGU: 'p' });
  });

  it('recognises the login page', () => {
    expect(isLoginPage('<input name="ctl00$MainContent$username">')).toBe(true);
    expect(isLoginPage('<h1>Grade Book</h1>')).toBe(false);
  });
});
