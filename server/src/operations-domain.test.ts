import {describe,expect,it} from "vitest";
import {workOrderTransitions} from "./routes/operations.js";
describe("FieldForce work order lifecycle",()=>{
 it("allows only documented forward transitions",()=>{
  expect(workOrderTransitions.draft).toEqual(["scheduled","cancelled"]);
  expect(workOrderTransitions.scheduled).toContain("dispatched");
  expect(workOrderTransitions.dispatched).toContain("in_progress");
  expect(workOrderTransitions.in_progress).toContain("completed");
  expect(workOrderTransitions.blocked).toContain("in_progress");
 });
 it("prevents reopening completed or cancelled work orders",()=>{
  expect(workOrderTransitions.completed).toEqual([]);
  expect(workOrderTransitions.cancelled).toEqual([]);
 });
 it("does not permit skipping dispatch before work starts",()=>{
  expect(workOrderTransitions.draft).not.toContain("in_progress");
  expect(workOrderTransitions.scheduled).not.toContain("in_progress");
 });
});
