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
      .set("Authorization",`Bearer ${tokenForTenantA("workforce_manager")}`)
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
