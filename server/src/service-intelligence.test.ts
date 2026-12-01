import {describe,expect,it} from "vitest";
import {classifySla,scoreTechnicianPerformance} from "./service-intelligence.js";
describe("SLA classification",()=>{
 it("distinguishes breached, within target and terminal work orders",()=>{
  const now=new Date("2026-12-01T12:00:00Z");
  expect(classifySla({dueAt:new Date("2026-12-01T11:00:00Z"),status:"in_progress",now})).toMatchObject({state:"breached",minutesLate:60});
  expect(classifySla({dueAt:new Date("2026-12-01T13:00:00Z"),status:"scheduled",now}).state).toBe("within_sla");
  expect(classifySla({dueAt:new Date("2026-12-01T11:00:00Z"),status:"completed",now}).state).toBe("not_applicable");
 });
});
describe("technician performance",()=>{
 it("scores completion, timeliness and SLA breaches transparently",()=>{
  expect(scoreTechnicianPerformance({assigned:10,completed:8,onTime:6,breached:2,loggedMinutes:480})).toMatchObject({score:76,band:"stable",completionRate:80,onTimeRate:75,breachRate:20,loggedHours:8});
 });
 it("does not assign a score without assigned work",()=>{
  expect(scoreTechnicianPerformance({assigned:0,completed:0,onTime:0,breached:0,loggedMinutes:0}).score).toBeNull();
 });
});
