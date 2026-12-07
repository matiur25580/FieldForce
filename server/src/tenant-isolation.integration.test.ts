import {beforeEach,describe,expect,it,vi} from "vitest";
import request from "supertest";

const mocks=vi.hoisted(()=>({
  userFindById:vi.fn(),
  organizationFindById:vi.fn(),
  membershipFindById:vi.fn(),
  technicianFind:vi.fn(),
  technicianCountDocuments:vi.fn(),
  technicianCreate:vi.fn(),
  technicianFindOneAndUpdate:vi.fn(),
  territoryExists:vi.fn(),
  auditCreate:vi.fn()
}));

vi.mock("./models/User.js",()=>({User:{findById:mocks.userFindById}}));
vi.mock("./models/Organization.js",()=>({Organization:{findById:mocks.organizationFindById}}));
vi.mock("./models/Membership.js",()=>({Membership:{findById:mocks.membershipFindById}}));
vi.mock("./models/Technician.js",()=>({Technician:{
  find:mocks.technicianFind,
  countDocuments:mocks.technicianCountDocuments,
  create:mocks.technicianCreate,
  findOneAndUpdate:mocks.technicianFindOneAndUpdate
}}));
vi.mock("./models/Territory.js",()=>({Territory:{exists:mocks.territoryExists}}));
vi.mock("./models/AuditEvent.js",()=>({AuditEvent:{create:mocks.auditCreate}}));

import {app} from "./app.js";
import {signAccessToken,type Role} from "./lib/tokens.js";

const USER_A="aaaaaaaaaaaaaaaaaaaaaaaa";
const ORG_A="111111111111111111111111";
const ORG_B="222222222222222222222222";
const MEMBERSHIP_A="bbbbbbbbbbbbbbbbbbbbbbbb";
const TECHNICIAN_B="cccccccccccccccccccccccc";

function authenticateAs(role:Role,options:{userStatus?:string;organizationStatus?:string;membershipStatus?:string;org?:string}={}){
  const org=options.org??ORG_A;
  mocks.userFindById.mockReturnValue({select:vi.fn().mockResolvedValue({_id:USER_A,status:options.userStatus??"active"})});
  mocks.organizationFindById.mockReturnValue({select:vi.fn().mockResolvedValue({_id:org,status:options.organizationStatus??"active"})});
  mocks.membershipFindById.mockReturnValue({select:vi.fn().mockResolvedValue({
    _id:MEMBERSHIP_A,userId:USER_A,organizationId:org,role,status:options.membershipStatus??"active"
  })});
  return signAccessToken({sub:USER_A,org,membership:MEMBERSHIP_A,role});
}

function listQuery(result:unknown[]=[]){
  const query:any={sort:vi.fn(),skip:vi.fn(),limit:vi.fn(),populate:vi.fn()};
  query.sort.mockReturnValue(query);
  query.skip.mockReturnValue(query);
  query.limit.mockReturnValue(query);
  query.populate.mockResolvedValue(result);
  return query;
}

beforeEach(()=>{
  vi.resetAllMocks();
  mocks.technicianCountDocuments.mockResolvedValue(0);
  mocks.territoryExists.mockResolvedValue(null);
  mocks.auditCreate.mockResolvedValue({});
});

describe("authenticated tenant and role boundaries (HTTP)",()=>{
  it("derives list scope from the verified token and ignores a forged organizationId query",async()=>{
    const token=authenticateAs("owner");
    mocks.technicianFind.mockReturnValue(listQuery([]));

    const response=await request(app)
      .get(`/api/v1/workforce/technicians?organizationId=${ORG_B}`)
      .set("Authorization",`Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(mocks.technicianFind).toHaveBeenCalledWith({organizationId:ORG_A});
    expect(mocks.technicianCountDocuments).toHaveBeenCalledWith({organizationId:ORG_A});
    expect(mocks.technicianFind).not.toHaveBeenCalledWith(expect.objectContaining({organizationId:ORG_B}));
  });

  it("does not update a resource belonging to another tenant",async()=>{
    const token=authenticateAs("owner");
    const updateQuery={populate:vi.fn().mockResolvedValue(null)};
    mocks.technicianFindOneAndUpdate.mockReturnValue(updateQuery);

    const response=await request(app)
      .patch(`/api/v1/workforce/technicians/${TECHNICIAN_B}`)
      .set("Authorization",`Bearer ${token}`)
      .send({firstName:"Unauthorized change"});

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({error:{code:"TECHNICIAN_NOT_FOUND"}});
    expect(mocks.technicianFindOneAndUpdate).toHaveBeenCalledWith(
      {_id:TECHNICIAN_B,organizationId:ORG_A},
      {$set:{firstName:"Unauthorized change"}},
      {new:true,runValidators:true}
    );
    expect(mocks.auditCreate).not.toHaveBeenCalled();
  });

  it("ignores a forged organizationId in a create body and persists under the token tenant",async()=>{
    const token=authenticateAs("workforce_manager");
    mocks.technicianCreate.mockResolvedValue({_id:TECHNICIAN_B});

    const response=await request(app)
      .post("/api/v1/workforce/technicians")
      .set("Authorization",`Bearer ${token}`)
      .send({
        organizationId:ORG_B,
        employeeCode:"FF-100",
        firstName:"Amina",
        lastName:"Rahman"
      });

    expect(response.status).toBe(201);
    expect(mocks.technicianCreate).toHaveBeenCalledWith(expect.objectContaining({
      organizationId:ORG_A,
      employeeCode:"FF-100",
      firstName:"Amina",
      lastName:"Rahman"
    }));
    expect(mocks.technicianCreate).not.toHaveBeenCalledWith(expect.objectContaining({organizationId:ORG_B}));
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({organizationId:ORG_A}));
  });

  it.each([
    ["owner",201],
    ["admin",201],
    ["workforce_manager",201],
    ["dispatcher",403],
    ["supervisor",403],
    ["technician",403],
    ["viewer",403]
  ] as const)("enforces the technician-create role policy for %s",async(role,expectedStatus)=>{
    const token=authenticateAs(role);
    mocks.technicianCreate.mockResolvedValue({_id:TECHNICIAN_B});

    const response=await request(app)
      .post("/api/v1/workforce/technicians")
      .set("Authorization",`Bearer ${token}`)
      .send({employeeCode:"FF-101",firstName:"Test",lastName:"User"});

    expect(response.status).toBe(expectedStatus);
    if(expectedStatus===403){
      expect(response.body).toMatchObject({error:{code:"FORBIDDEN"}});
      expect(mocks.technicianCreate).not.toHaveBeenCalled();
    }else{
      expect(mocks.technicianCreate).toHaveBeenCalledWith(expect.objectContaining({organizationId:ORG_A}));
    }
  });

  it("rejects a validly signed token when its membership has been suspended",async()=>{
    const token=authenticateAs("owner",{membershipStatus:"suspended"});

    const response=await request(app)
      .get("/api/v1/workforce/technicians")
      .set("Authorization",`Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({error:{code:"ACCESS_REVOKED"}});
    expect(mocks.technicianFind).not.toHaveBeenCalled();
  });

  it("rejects a validly signed token when its user is disabled",async()=>{
    const token=authenticateAs("owner",{userStatus:"disabled"});

    const response=await request(app)
      .get("/api/v1/workforce/technicians")
      .set("Authorization",`Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({error:{code:"ACCESS_REVOKED"}});
    expect(mocks.technicianFind).not.toHaveBeenCalled();
  });
});
