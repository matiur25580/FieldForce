import {describe,expect,it} from "vitest";
import {classifyStockLevel,maintenanceTransitions,nextStockBalance} from "./routes/inventory-maintenance.js";

describe("FieldForce M7 inventory invariants",()=>{
 it("never permits a negative stock balance or zero movement",()=>{
  expect(nextStockBalance(10,-4)).toBe(6);
  expect(nextStockBalance(10,10)).toBe(20);
  expect(nextStockBalance(10,-11)).toBeNull();
  expect(nextStockBalance(0,-1)).toBeNull();
  expect(nextStockBalance(10,0)).toBeNull();
  expect(nextStockBalance(Number.NaN,2)).toBeNull();
 });
 it("classifies healthy, reorder and depleted inventory",()=>{
  expect(classifyStockLevel(12,5)).toBe("healthy");
  expect(classifyStockLevel(5,5)).toBe("reorder");
  expect(classifyStockLevel(0,0)).toBe("out_of_stock");
 });
});
describe("FieldForce M8 maintenance lifecycle",()=>{
 it("requires scheduled work to start before completion",()=>{
  expect(maintenanceTransitions.scheduled).toEqual(["in_progress","cancelled"]);
  expect(maintenanceTransitions.in_progress).toContain("completed");
  expect(maintenanceTransitions.completed).toEqual([]);
  expect(maintenanceTransitions.cancelled).toEqual([]);
 });
});
