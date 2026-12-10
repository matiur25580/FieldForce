import {afterAll,beforeAll,beforeEach,describe,expect,it} from "vitest";
import mongoose,{Types} from "mongoose";
import request from "supertest";
import {app} from "./app.js";
import {AuditEvent} from "./models/AuditEvent.js";
import {Membership} from "./models/Membership.js";
import {Organization} from "./models/Organization.js";
import {Technician} from "./models/Technician.js";
import {Territory} from "./models/Territory.js";
import {User} from "./models/User.js";
import {signAccessToken,type Role} from "./lib/tokens.js";

const mongoUri=process.env.MONGODB_TEST_URI??"mongodb://127.0.0.1:27017/fieldforce_tenant_isolation_test";
const ids={
  userA:new Types.ObjectId(),
  orgA:new Types.ObjectId(),
  membershipA:new Types.ObjectId(),
  orgB:new Types.ObjectId(),
  userB:new Types.ObjectId(),
  membershipB:new Types.ObjectId(),
  technicianA:new Types.ObjectId(),
  technicianB:new Types.ObjectId(),
  territoryB:new Types.ObjectId()
};
const passwordHash="synthetic-test-password-hash";

async function seedTenants(){
  await Promise.all([
    Organization.create({_id:ids.orgA,name:"Tenant A",slug:"tenant-a",status:"active"}),
    Organization.create({_id:ids.orgB,name:"Tenant B",slug:"tenant-b",status:"active"}),
    User.create({_id:ids.userA,name:"Tenant A User",email:"a@example.test",passwordHash,status:"active"}),
    User.create({_id:ids.userB,name:"Tenant B User",email:"b@example.test",passwordHash,status:"active"})
  ]);
  await Promise.all([
    Membership.create({_id:ids.membershipA,organizationId:ids.orgA,userId:ids.userA,role:"owner",status:"active"}),
    Membership.create({_id:ids.membershipB,organizationId:ids.orgB,userId:ids.userB,role:"owner",status:"active"})
  ]);
  await Promise.all([
    Technician.create({_id:ids.technicianA,organizationId:ids.orgA,employeeCode:"SHARED-01",firstName:"Amina",lastName:"Tenant"}),
    Technician.create({_id:ids.technicianB,organizationId:ids.orgB,employeeCode:"SHARED-01",firstName:"Bilal",lastName:"Tenant"}),
    Territory.create({_id:ids.territoryB,organizationId:ids.orgB,code:"B-NORTH",name:"Tenant B North"})
  ]);
}

function tokenForTenantA(role:Role="owner"){
  return signAccessToken({sub:String(ids.userA),org:String(ids.orgA),membership:String(ids.membershipA),role});
}

beforeAll(async()=>{
  await mongoose.connect(mongoUri,{serverSelectionTimeoutMS:5000});
  await mongoose.connection.dropDatabase();
  await Promise.all([
    Organization.createIndexes(),User.createIndexes(),Membership.createIndexes(),
    Technician.createIndexes(),Territory.createIndexes(),AuditEvent.createIndexes()
  ]);
});

beforeEach(async()=>{
  await Promise.all([
    AuditEvent.deleteMany({}),Technician.deleteMany({}),Territory.deleteMany({}),
    Membership.deleteMany({}),User.deleteMany({}),Organization.deleteMany({})
  ]);
  await seedTenants();
});

afterAll(async()=>{await mongoose.disconnect();});

describe("database-backed tenant isolation (two real tenants)",()=>{
  it("returns only Tenant A records when the caller forges Tenant B in the list query",async()=>{
    const response=await request(app)
      .get(`/api/v1/workforce/technicians?organizationId=${ids.orgB}`)
      .set("Authorization",`Bearer ${tokenForTenantA()}`);

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0]._id).toBe(String(ids.technicianA));
    expect(response.body.items[0].organizationId).toBe(String(ids.orgA));
  });

  it("cannot update Tenant B's technician by guessing its real MongoDB ID",async()=>{
    const response=await request(app)
      .patch(`/api/v1/workforce/technicians/${ids.technicianB}`)
      .set("Authorization",`Bearer ${tokenForTenantA()}`)
      .send({firstName:"Compromised"});

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({error:{code:"TECHNICIAN_NOT_FOUND"}});
    const unchanged=await Technician.findById(ids.technicianB).lean();
    expect(unchanged?.firstName).toBe("Bilal");
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA})).toBe(0);
  });

  it("persists a create under Tenant A even when the request body forges Tenant B",async()=>{
    const response=await request(app)
      .post("/api/v1/workforce/technicians")
      .set("Authorization",`Bearer ${tokenForTenantA()}`)
      .send({organizationId:String(ids.orgB),employeeCode:"A-NEW",firstName:"Sara",lastName:"Amin"});

    expect(response.status).toBe(201);
    const created=await Technician.findOne({employeeCode:"A-NEW"}).lean();
    expect(created).not.toBeNull();
    expect(String(created?.organizationId)).toBe(String(ids.orgA));
    expect(await Technician.countDocuments({organizationId:ids.orgB,employeeCode:"A-NEW"})).toBe(0);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"workforce.technician_created"})).toBe(1);
  });

  it("rejects assigning a Tenant B territory to a Tenant A technician",async()=>{
    const response=await request(app)
      .post("/api/v1/workforce/technicians")
      .set("Authorization",`Bearer ${tokenForTenantA()}`)
      .send({employeeCode:"A-CROSS-TERRITORY",firstName:"Nadia",lastName:"Khan",territoryId:String(ids.territoryB)});

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({error:{code:"INVALID_TERRITORY"}});
    expect(await Technician.countDocuments({employeeCode:"A-CROSS-TERRITORY"})).toBe(0);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA})).toBe(0);
  });



  it("isolates Operations work-order reads and rejects cross-tenant status changes",async()=>{
    const WorkOrder=mongoose.model("FF_WorkOrder") as mongoose.Model<any>;
    const workA=new Types.ObjectId(),workB=new Types.ObjectId();
    await WorkOrder.create([
      {_id:workA,organizationId:ids.orgA,number:"WO-A-OPS",customerId:new Types.ObjectId(),siteId:new Types.ObjectId(),title:"Tenant A work",status:"draft",createdBy:ids.userA},
      {_id:workB,organizationId:ids.orgB,number:"WO-B-OPS",customerId:new Types.ObjectId(),siteId:new Types.ObjectId(),title:"Tenant B work",status:"draft",createdBy:ids.userB}
    ]);
    const list=await request(app).get("/api/v1/operations/work-orders").set("Authorization",`Bearer ${tokenForTenantA()}`);
    expect(list.status).toBe(200);
    expect(list.body.items.map((x:any)=>x.number)).toEqual(["WO-A-OPS"]);
    const attempt=await request(app).patch(`/api/v1/operations/work-orders/${workB}/status`).set("Authorization",`Bearer ${tokenForTenantA()}`).send({status:"scheduled"});
    expect(attempt.status).toBe(404);
    const persistedWorkOrder:any=await WorkOrder.findById(workB).lean();
    expect(persistedWorkOrder?.status).toBe("draft");
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"work_order.status_changed"})).toBe(0);
  });

  it("isolates Inventory parts and prevents cross-tenant stock adjustments and movements",async()=>{
    const Part=mongoose.model("FF_InventoryPart") as mongoose.Model<any>;
    const Movement=mongoose.model("FF_StockMovement") as mongoose.Model<any>;
    const partA=new Types.ObjectId(),partB=new Types.ObjectId();
    await Part.create([
      {_id:partA,organizationId:ids.orgA,sku:"A-FILTER",name:"Tenant A filter",onHand:12,reorderPoint:2},
      {_id:partB,organizationId:ids.orgB,sku:"B-FILTER",name:"Tenant B filter",onHand:27,reorderPoint:3}
    ]);
    const list=await request(app).get("/api/v1/operations/inventory/parts").set("Authorization",`Bearer ${tokenForTenantA()}`);
    expect(list.status).toBe(200);
    expect(list.body.items.map((x:any)=>x.sku)).toEqual(["A-FILTER"]);
    const attempt=await request(app).post(`/api/v1/operations/inventory/parts/${partB}/adjustments`).set("Authorization",`Bearer ${tokenForTenantA()}`).send({quantityDelta:-5,reason:"Cross tenant tampering"});
    expect(attempt.status).toBe(404);
    const persistedPart:any=await Part.findById(partB).lean();
    expect(persistedPart?.onHand).toBe(27);
    expect(await Movement.countDocuments({organizationId:ids.orgA})).toBe(0);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"inventory.stock_adjusted"})).toBe(0);
  });

  it("isolates Quality inspections and rejects inspection creation for another tenant's work order",async()=>{
    const WorkOrder=mongoose.model("FF_WorkOrder") as mongoose.Model<any>;
    const Template=mongoose.model("FF_QualityTemplate") as mongoose.Model<any>;
    const Inspection=mongoose.model("FF_QualityInspection") as mongoose.Model<any>;
    const workA=new Types.ObjectId(),workB=new Types.ObjectId(),templateA=new Types.ObjectId();
    await WorkOrder.create([
      {_id:workA,organizationId:ids.orgA,number:"WO-A-QA",customerId:new Types.ObjectId(),siteId:new Types.ObjectId(),title:"Tenant A active work",status:"in_progress",createdBy:ids.userA},
      {_id:workB,organizationId:ids.orgB,number:"WO-B-QA",customerId:new Types.ObjectId(),siteId:new Types.ObjectId(),title:"Tenant B active work",status:"in_progress",createdBy:ids.userB}
    ]);
    await Template.create({_id:templateA,organizationId:ids.orgA,code:"SAFETY",name:"Safety checklist",version:1,active:true,checks:[{key:"guard",label:"Safety guard present",required:true}]});
    await Inspection.create({organizationId:ids.orgA,workOrderId:workA,workOrderNumber:"WO-A-QA",templateId:templateA,templateCode:"SAFETY",templateVersion:1,answers:{guard:"pass"},result:"pass",inspectedBy:ids.userA});
    const list=await request(app).get("/api/v1/operations/quality/inspections").set("Authorization",`Bearer ${tokenForTenantA()}`);
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(String(list.body.items[0].workOrderId)).toBe(String(workA));
    const attempt=await request(app).post(`/api/v1/operations/work-orders/${workB}/quality-inspections`).set("Authorization",`Bearer ${tokenForTenantA()}`).send({templateId:String(templateA),answers:{guard:"pass"}});
    expect(attempt.status).toBe(404);
    expect(await Inspection.countDocuments({organizationId:ids.orgB})).toBe(0);
    expect(await Inspection.countDocuments({organizationId:ids.orgA})).toBe(1);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"quality.inspection_recorded"})).toBe(0);
  });

  it("isolates Warranty claims and prevents adjudication of a foreign tenant claim",async()=>{
    const Claim=mongoose.model("FF_WarrantyClaim") as mongoose.Model<any>;
    const ClaimEvent=mongoose.model("FF_WarrantyClaimEvent") as mongoose.Model<any>;
    const claimA=new Types.ObjectId(),claimB=new Types.ObjectId();
    const sharedClaimFields={closeoutId:new Types.ObjectId(),workOrderId:new Types.ObjectId(),customerId:new Types.ObjectId(),workOrderNumber:"WO-WARRANTY",title:"Compressor failure",currency:"USD",claimedAmountMinor:10000,lineItems:[{lineId:"line-1",description:"Compressor replacement",claimedAmountMinor:10000}],description:"Compressor failed during the approved warranty period",reportedAt:new Date(),status:"submitted",eventSequence:1};
    await Claim.create([
      {...sharedClaimFields,_id:claimA,organizationId:ids.orgA,claimNumber:"WC-A-100",createdBy:ids.userB},
      {...sharedClaimFields,_id:claimB,organizationId:ids.orgB,claimNumber:"WC-B-100",createdBy:ids.userB}
    ]);
    await ClaimEvent.create({organizationId:ids.orgA,claimId:claimA,sequence:1,action:"submitted",fromStatus:null,toStatus:"submitted",actorId:ids.userA,note:"Submitted",occurredAt:new Date()});
    const list=await request(app).get("/api/v1/operations/warranty-claims").set("Authorization",`Bearer ${tokenForTenantA()}`);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(String(list.body.items[0]._id)).toBe(String(claimA));
    const attempt=await request(app).post(`/api/v1/operations/warranty-claims/${claimB}/adjudication`).set("Authorization",`Bearer ${tokenForTenantA()}`).send({decision:"approved",note:"Approved after independent review",expectedVersion:1,lineDecisions:[{lineId:"line-1",approvedAmount:"100.00",rationale:"Evidence supports full replacement"}]});
    expect(attempt.status).toBe(404);
    const persistedClaim:any=await Claim.findById(claimB).lean();
    expect(persistedClaim?.status).toBe("submitted");
    expect(await ClaimEvent.countDocuments({organizationId:ids.orgA,claimId:claimB})).toBe(0);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"warranty.claim_approved"})).toBe(0);
  });

  it("commits inventory balance, immutable movement and audit records together",async()=>{
    const Part=mongoose.model("FF_InventoryPart") as mongoose.Model<any>;
    const Movement=mongoose.model("FF_StockMovement") as mongoose.Model<any>;
    const auth={Authorization:`Bearer ${tokenForTenantA()}`};
    const created=await request(app).post("/api/v1/operations/inventory/parts").set(auth).send({
      sku:"TXN-FILTER",name:"Transactional filter",openingQuantity:10,reorderPoint:2
    });
    expect(created.status).toBe(201);
    const partId=String(created.body.item._id);
    expect(await Part.countDocuments({_id:partId,organizationId:ids.orgA,onHand:10})).toBe(1);
    expect(await Movement.countDocuments({organizationId:ids.orgA,partId,kind:"receipt",quantityDelta:10,balanceAfter:10})).toBe(1);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"inventory.part_created",resourceId:partId})).toBe(1);

    const invalid=await request(app).post(`/api/v1/operations/inventory/parts/${partId}/adjustments`).set(auth).send({quantityDelta:-11,reason:"Invalid stock decrease"});
    expect(invalid.status).toBe(409);
    expect(await Part.countDocuments({_id:partId,organizationId:ids.orgA,onHand:10})).toBe(1);
    expect(await Movement.countDocuments({organizationId:ids.orgA,partId})).toBe(1);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"inventory.stock_adjusted",resourceId:partId})).toBe(0);

    const adjusted=await request(app).post(`/api/v1/operations/inventory/parts/${partId}/adjustments`).set(auth).send({quantityDelta:-3,reason:"Consumed during field repair"});
    expect(adjusted.status).toBe(201);
    expect(await Part.countDocuments({_id:partId,organizationId:ids.orgA,onHand:7})).toBe(1);
    expect(await Movement.countDocuments({organizationId:ids.orgA,partId,kind:"adjustment",quantityDelta:-3,balanceAfter:7})).toBe(1);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"inventory.stock_adjusted",resourceId:partId})).toBe(1);
  });

  it("commits equipment maintenance, asset schedule and audit lifecycle together",async()=>{
    const Equipment=mongoose.model("FF_Equipment") as mongoose.Model<any>;
    const Maintenance=mongoose.model("FF_EquipmentMaintenance") as mongoose.Model<any>;
    const auth={Authorization:`Bearer ${tokenForTenantA()}`};
    const equipment=await Equipment.create({organizationId:ids.orgA,assetCode:"EQ-TXN-01",name:"Field compressor",status:"available"});
    const dueAt=new Date("2027-02-15T10:00:00.000Z");
    const scheduled=await request(app).post(`/api/v1/operations/equipment/${equipment._id}/maintenance`).set(auth).send({
      kind:"corrective",title:"Compressor inspection",description:"Inspect pressure control assembly",priority:"high",dueAt:dueAt.toISOString()
    });
    expect(scheduled.status).toBe(201);
    const maintenanceId=String(scheduled.body.item._id);
    expect(await Maintenance.countDocuments({_id:maintenanceId,organizationId:ids.orgA,status:"scheduled"})).toBe(1);
    let asset:any=await Equipment.findById(equipment._id).lean();
    expect(asset.status).toBe("maintenance");
    expect(new Date(asset.nextMaintenanceAt).toISOString()).toBe(dueAt.toISOString());
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"equipment.maintenance_scheduled",resourceId:maintenanceId})).toBe(1);

    const started=await request(app).patch(`/api/v1/operations/equipment/maintenance/${maintenanceId}/status`).set(auth).send({status:"in_progress"});
    expect(started.status).toBe(200);
    const incomplete=await request(app).patch(`/api/v1/operations/equipment/maintenance/${maintenanceId}/status`).set(auth).send({status:"completed"});
    expect(incomplete.status).toBe(400);
    expect(await Maintenance.countDocuments({_id:maintenanceId,status:"in_progress"})).toBe(1);
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"equipment.maintenance_status_changed",resourceId:maintenanceId})).toBe(1);

    const completed=await request(app).patch(`/api/v1/operations/equipment/maintenance/${maintenanceId}/status`).set(auth).send({status:"completed",completionNote:"Pressure control inspected and calibrated"});
    expect(completed.status).toBe(200);
    expect(await Maintenance.countDocuments({_id:maintenanceId,status:"completed"})).toBe(1);
    asset=await Equipment.findById(equipment._id).lean();
    expect(asset.status).toBe("available");
    expect(asset.nextMaintenanceAt).toBeNull();
    expect(asset.lastMaintenanceAt).not.toBeNull();
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"equipment.maintenance_status_changed",resourceId:maintenanceId})).toBe(2);
  });

  it("does not expose or mutate another tenant equipment maintenance record",async()=>{
    const Equipment=mongoose.model("FF_Equipment") as mongoose.Model<any>;
    const Maintenance=mongoose.model("FF_EquipmentMaintenance") as mongoose.Model<any>;
    const equipment=await Equipment.create({organizationId:ids.orgB,assetCode:"EQ-B-PRIVATE",name:"Tenant B generator",status:"available"});
    const response=await request(app).post(`/api/v1/operations/equipment/${equipment._id}/maintenance`).set("Authorization",`Bearer ${tokenForTenantA()}`).send({
      kind:"corrective",title:"Foreign asset repair",dueAt:new Date("2027-03-01T00:00:00.000Z").toISOString()
    });
    expect(response.status).toBe(404);
    expect(await Maintenance.countDocuments({organizationId:ids.orgB,equipmentId:equipment._id})).toBe(0);
    const unchanged:any=await Equipment.findById(equipment._id).lean();
    expect(unchanged.status).toBe("available");
    expect(await AuditEvent.countDocuments({organizationId:ids.orgA,action:"equipment.maintenance_scheduled"})).toBe(0);
  });

  it("allows the same employee code in separate tenants while preserving tenant-local uniqueness",async()=>{
    const duplicateWithinTenant=await Technician.create({
      organizationId:ids.orgA,employeeCode:"A-UNIQUE",firstName:"First",lastName:"Record"
    });
    expect(duplicateWithinTenant.organizationId.toString()).toBe(String(ids.orgA));
    await Technician.create({organizationId:ids.orgB,employeeCode:"A-UNIQUE",firstName:"Other",lastName:"Tenant"});
    await expect(Technician.create({
      organizationId:ids.orgA,employeeCode:"A-UNIQUE",firstName:"Duplicate",lastName:"Tenant"
    })).rejects.toMatchObject({code:11000});
  });
});
