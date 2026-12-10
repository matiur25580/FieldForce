import {rateLimit} from "express-rate-limit";
import {Router} from "express";import {classifyWarrantyClaimAge,summarizeWarrantyClaimAging} from "../warranty-claim-aging.js";import {parseMoneyToMinorUnits} from "../warranty-recovery.js";import mongoose,{Schema} from "mongoose";import {z} from "zod";import {authenticate,allowRoles} from "../middleware/auth.js";import {AppError} from "../middleware/errors.js";import {AuditEvent} from "../models/AuditEvent.js";
const router=Router();router.use(rateLimit({windowMs:60_000,limit:180,standardHeaders:true,legacyHeaders:false,message:{error:{code:"RATE_LIMITED",message:"Too many API requests. Retry shortly."}}}));
router.use(authenticate);const oid=z.string().regex(/^[a-f\d]{24}$/i),id=(v:string)=>new mongoose.Types.ObjectId(v),param=(v:string|string[]|undefined)=>Array.isArray(v)?(v[0]??""):(v??""),model=(n:string,s:Schema):any=>(mongoose.models[n] as any)??mongoose.model(n,s);
const Work=model("FF_WorkOrder",new Schema({organizationId:Schema.Types.ObjectId,number:String,title:String,status:String,customerId:Schema.Types.ObjectId,technicianIds:[Schema.Types.ObjectId],execution:Schema.Types.Mixed}));
const Template=model("FF_QualityTemplate",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true},code:{type:String,required:true,uppercase:true},name:{type:String,required:true},version:{type:Number,required:true},active:{type:Boolean,default:true},checks:[{key:String,label:String,required:Boolean}]},{timestamps:true}).index({organizationId:1,code:1,version:1},{unique:true}));
const Inspection=model("FF_QualityInspection",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true},workOrderId:{type:Schema.Types.ObjectId,required:true,immutable:true},workOrderNumber:String,templateId:Schema.Types.ObjectId,templateCode:String,templateVersion:Number,answers:Schema.Types.Mixed,result:{type:String,enum:["pass","fail"]},findings:String,evidenceReference:String,inspectedBy:Schema.Types.ObjectId,inspectedAt:{type:Date,default:Date.now}},{timestamps:true}).index({organizationId:1,workOrderId:1,inspectedAt:-1}));
const Close=model("FF_ServiceCloseout",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true},workOrderId:{type:Schema.Types.ObjectId,required:true,immutable:true},workOrderNumber:String,inspectionId:Schema.Types.ObjectId,customerAcceptanceReference:String,customerAcceptedAt:Date,warrantyStartsAt:Date,warrantyEndsAt:Date,summary:String,status:{type:String,enum:["submitted","approved","rejected"],default:"submitted"},submittedBy:Schema.Types.ObjectId,reviewedBy:Schema.Types.ObjectId,reviewedAt:Date,decisionNote:String},{timestamps:true}).index({organizationId:1,workOrderId:1},{unique:true}));
const audit=(req:any,a:string,t:string,r:any,m:Record<string,unknown>={})=>AuditEvent.create({organizationId:id(req.auth.org),actorUserId:id(req.auth.sub),action:a,resourceType:t,resourceId:String(r),metadata:m});
router.get("/quality/templates",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor","technician"),async(req,res,next)=>{try{res.json({items:await Template.find({organizationId:id(req.auth!.org),active:true}).sort({code:1,version:-1}).lean()});}catch(e){next(e);}});
router.post("/quality/templates",allowRoles("owner","admin","workforce_manager"),async(req,res,next)=>{try{const p=z.object({code:z.string().trim().min(2).max(32).regex(/^[A-Za-z0-9_-]+$/),name:z.string().trim().min(3).max(120),checks:z.array(z.object({key:z.string().min(2).max(32),label:z.string().trim().min(3).max(160),required:z.boolean().default(true)})).min(1).max(30)}).parse(req.body);if(new Set(p.checks.map(x=>x.key)).size!==p.checks.length)throw new AppError(400,"DUPLICATE_CHECK_KEY","Checklist keys must be unique");const code=p.code.toUpperCase(),last=await Template.findOne({organizationId:id(req.auth!.org),code}).sort({version:-1});const item=await Template.create({organizationId:id(req.auth!.org),code,name:p.name,version:(last?.version??0)+1,checks:p.checks});await audit(req,"quality.template_version_created","quality_template",item._id,{code,version:item.version});res.status(201).json({item});}catch(e){next(e);}});
router.get("/quality/inspections",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor","technician"),async(req,res,next)=>{try{const f:any={organizationId:id(req.auth!.org)};if(typeof req.query.workOrderId==="string"&&oid.safeParse(req.query.workOrderId).success)f.workOrderId=id(req.query.workOrderId);res.json({items:await Inspection.find(f).sort({inspectedAt:-1}).limit(200).lean()});}catch(e){next(e);}});
router.post("/work-orders/:id/quality-inspections",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor","technician"),async(req,res,next)=>{try{if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Work order id invalid");const p=z.object({templateId:oid,answers:z.record(z.string(),z.enum(["pass","fail","not_applicable"])),findings:z.string().trim().max(2000).default(""),evidenceReference:z.string().trim().min(8).max(500).optional()}).parse(req.body);const [w,t]=await Promise.all([Work.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org),status:"in_progress"}),Template.findOne({_id:id(p.templateId),organizationId:id(req.auth!.org),active:true})]);if(!w)throw new AppError(404,"ACTIVE_WORK_ORDER_NOT_FOUND","Inspection requires an in-progress work order");if(!t)throw new AppError(404,"ACTIVE_TEMPLATE_NOT_FOUND","Active checklist template not found");if(req.auth!.role==="technician"){const tech=await mongoose.model("Technician").findOne({organizationId:id(req.auth!.org),userId:id(req.auth!.sub),status:"active"}).select("_id");if(!tech||!w.technicianIds?.some((x:any)=>String(x)===String(tech._id)))throw new AppError(403,"WORK_ORDER_NOT_ASSIGNED","Technician may inspect only assigned work");}for(const c of t.checks)if(c.required&&!p.answers[c.key])throw new AppError(400,"REQUIRED_CHECK_MISSING","Required check unanswered: "+c.label);const keys=new Set(t.checks.map((c:any)=>c.key));if(Object.keys(p.answers).some(k=>!keys.has(k)))throw new AppError(400,"UNKNOWN_CHECK_KEY","Answer key is not in selected template");const result=Object.values(p.answers).some(v=>v==="fail")?"fail":"pass";if(result==="fail"&&p.findings.length<8)throw new AppError(400,"FINDINGS_REQUIRED","Failed inspection requires substantive findings");const item=await Inspection.create({organizationId:id(req.auth!.org),workOrderId:w._id,workOrderNumber:w.number,templateId:t._id,templateCode:t.code,templateVersion:t.version,answers:p.answers,result,findings:p.findings,evidenceReference:p.evidenceReference??"",inspectedBy:id(req.auth!.sub)});await audit(req,"quality.inspection_recorded","quality_inspection",item._id,{workOrderNumber:w.number,result,templateCode:t.code,templateVersion:t.version});res.status(201).json({item});}catch(e){next(e);}});
router.get("/service-closeouts",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{res.json({items:await Close.find({organizationId:id(req.auth!.org)}).sort({createdAt:-1}).limit(200).lean()});}catch(e){next(e);}});
router.post("/work-orders/:id/service-closeout",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Work order id invalid");const p=z.object({inspectionId:oid,customerAcceptanceReference:z.string().trim().min(8).max(180),customerAcceptedAt:z.coerce.date(),warrantyStartsAt:z.coerce.date(),warrantyEndsAt:z.coerce.date(),summary:z.string().trim().min(20).max(2000)}).refine(x=>x.warrantyEndsAt>=x.warrantyStartsAt).parse(req.body);const [w,i]=await Promise.all([Work.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org),status:"completed"}),Inspection.findOne({_id:id(p.inspectionId),organizationId:id(req.auth!.org),workOrderId:id(param(req.params.id)),result:"pass"})]);if(!w)throw new AppError(404,"COMPLETED_WORK_ORDER_NOT_FOUND","Closeout requires completed work order");if(!i)throw new AppError(409,"PASSED_INSPECTION_REQUIRED","Passed inspection for this exact work order required");if((w.execution as any)?.approval?.decision!=="approved")throw new AppError(409,"CUSTOMER_ACCEPTANCE_REQUIRED","Existing approved customer acceptance required");const item=await Close.create({organizationId:id(req.auth!.org),workOrderId:w._id,workOrderNumber:w.number,...p,inspectionId:i._id,status:"submitted",submittedBy:id(req.auth!.sub)});await audit(req,"service.closeout_submitted","service_closeout",item._id,{workOrderNumber:w.number});res.status(201).json({item});}catch(e){if(e instanceof mongoose.mongo.MongoServerError&&e.code===11000)return next(new AppError(409,"CLOSEOUT_EXISTS","Closeout already exists for work order"));next(e);}});
router.patch("/service-closeouts/:id/decision",allowRoles("owner","admin","workforce_manager","supervisor"),async(req,res,next)=>{try{if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Closeout id invalid");const p=z.object({decision:z.enum(["approve","reject"]),note:z.string().trim().min(12).max(1200)}).parse(req.body);const x=await Close.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)});if(!x)throw new AppError(404,"CLOSEOUT_NOT_FOUND","Closeout not found");if(x.status!=="submitted")throw new AppError(409,"CLOSEOUT_ALREADY_REVIEWED","Only submitted closeouts can be reviewed");if(String(x.submittedBy)===req.auth!.sub)throw new AppError(403,"INDEPENDENT_REVIEW_REQUIRED","Submitter cannot review own closeout");x.status=p.decision==="approve"?"approved":"rejected";x.reviewedBy=id(req.auth!.sub);x.reviewedAt=new Date();x.decisionNote=p.note;await x.save();await audit(req,"service.closeout_"+p.decision,"service_closeout",x._id,{workOrderNumber:x.workOrderNumber,note:p.note});res.json({item:x});}catch(e){next(e);}});
export {router as qualityCloseoutRouter};
import {canReviewWarrantyClaim,isWithinWarranty,isValidWarrantyEvidence,warrantyClaimTransitions} from "../warranty-claims.js";
const WarrantyClaim=model("FF_WarrantyClaim",new Schema({
 organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true,index:true},
 claimNumber:{type:String,required:true,uppercase:true,trim:true},
 closeoutId:{type:Schema.Types.ObjectId,required:true,immutable:true},
 workOrderId:{type:Schema.Types.ObjectId,required:true,immutable:true},
 workOrderNumber:{type:String,required:true,immutable:true},
 customerId:{type:Schema.Types.ObjectId,required:true,immutable:true},
 title:{type:String,required:true,trim:true,maxlength:160},
 currency:{type:String,required:true,uppercase:true,trim:true,match:/^[A-Z]{3}$/},
 claimedAmountMinor:{type:Number,required:true,min:1},
 lineItems:{type:[{lineId:{type:String,required:true},description:{type:String,required:true,trim:true,maxlength:300},claimedAmountMinor:{type:Number,required:true,min:1}}],default:[]},
 approvedAmountMinor:{type:Number,default:null,min:0},
 lineDecisions:{type:[{lineId:String,approvedAmountMinor:Number,rationale:String}],default:[]},
 description:{type:String,required:true,trim:true,maxlength:3000},
 reportedAt:{type:Date,required:true},
 evidenceReferences:{type:[{type:String,trim:true,maxlength:500}],default:[]},
 status:{type:String,enum:["submitted","more_info_required","approved","partially_approved","rejected"],default:"submitted"},
 responseNote:{type:String,default:"",trim:true,maxlength:2000},
 requestedAt:{type:Date,default:Date.now},
 createdBy:{type:Schema.Types.ObjectId,ref:"User",required:true,immutable:true},
 reviewedBy:{type:Schema.Types.ObjectId,ref:"User",default:null},
 reviewedAt:{type:Date,default:null},
 decisionNote:{type:String,default:"",trim:true,maxlength:2000},
 eventSequence:{type:Number,default:1,min:1}
},{timestamps:true}).index({organizationId:1,claimNumber:1},{unique:true}).index({organizationId:1,status:1,createdAt:-1}).index({organizationId:1,workOrderId:1,createdAt:-1}));
const WarrantyClaimEvent=model("FF_WarrantyClaimEvent",new Schema({
 organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true,index:true},
 claimId:{type:Schema.Types.ObjectId,required:true,immutable:true},
 sequence:{type:Number,required:true,immutable:true},
 action:{type:String,enum:["submitted","more_info_required","approved","partially_approved","rejected","resubmitted"],required:true,immutable:true},
 fromStatus:{type:String,default:null,immutable:true},
 toStatus:{type:String,required:true,immutable:true},
 actorId:{type:Schema.Types.ObjectId,required:true,immutable:true},
 note:{type:String,default:"",trim:true,maxlength:2000,immutable:true},
 occurredAt:{type:Date,required:true,immutable:true}
},{versionKey:false,strict:true}).index({organizationId:1,claimId:1,sequence:1},{unique:true}));
const claimEvidence=z.string().trim().min(8).max(500).regex(/^(vault|s3|gs):\/\/[A-Za-z0-9._/-]+$/);
const appendClaimEvent=async(input:{organizationId:any;claimId:any;sequence:number;action:string;fromStatus:string|null;toStatus:string;actorId:any;note:string})=>WarrantyClaimEvent.create({...input,occurredAt:new Date()});
router.get("/warranty-claims",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{
 const q=z.object({status:z.enum(["submitted","more_info_required","approved","partially_approved","rejected"]).optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).parse(req.query);
 const filter:any={organizationId:id(req.auth!.org)};if(q.status)filter.status=q.status;
 const [items,total]=await Promise.all([WarrantyClaim.find(filter).sort({createdAt:-1}).skip((q.page-1)*q.limit).limit(q.limit).populate("createdBy","name email").populate("reviewedBy","name email").lean(),WarrantyClaim.countDocuments(filter)]);
 res.json({items:items.map((x:any)=>({...x,isClaimant:String(x.createdBy?._id??x.createdBy)===req.auth!.sub})),page:q.page,limit:q.limit,total,pages:Math.ceil(total/q.limit)});
 }catch(e){next(e);}});
router.get("/warranty-claims/:id/events",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Warranty claim id is invalid");
 const claim=await WarrantyClaim.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)}).select("_id");if(!claim)throw new AppError(404,"CLAIM_NOT_FOUND","Warranty claim was not found");
 const items=await WarrantyClaimEvent.find({organizationId:id(req.auth!.org),claimId:claim._id}).sort({sequence:1}).populate("actorId","name email").lean();res.json({items});
 }catch(e){next(e);}});
router.post("/service-closeouts/:id/warranty-claims",rateLimit({windowMs:60_000,limit:60,standardHeaders:true,legacyHeaders:false,message:{error:{code:"RATE_LIMITED",message:"Too many requests. Retry shortly."}}}),allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Service closeout id is invalid");
 const p=z.object({title:z.string().trim().min(5).max(160),description:z.string().trim().min(20).max(3000),reportedAt:z.coerce.date(),currency:z.string().trim().regex(/^[A-Za-z]{3}$/),lineItems:z.array(z.object({description:z.string().trim().min(3).max(300),claimedAmount:z.string().trim().min(1).max(20)})).min(1).max(30),evidenceReferences:z.array(claimEvidence).min(1).max(10)}).parse(req.body);
 const normalizedLines=p.lineItems.map(x=>({lineId:new mongoose.Types.ObjectId().toString(),description:x.description,claimedAmountMinor:parseMoneyToMinorUnits(x.claimedAmount)}));
 if(normalizedLines.some(x=>x.claimedAmountMinor===null||x.claimedAmountMinor<1))throw new AppError(400,"INVALID_CLAIM_AMOUNT","Each claim line must have a positive amount with at most two decimal places");
 const claimedAmountMinor=normalizedLines.reduce((sum,x)=>sum+(x.claimedAmountMinor??0),0);if(!Number.isSafeInteger(claimedAmountMinor)||claimedAmountMinor<=0)throw new AppError(400,"INVALID_CLAIM_AMOUNT","Claim total is invalid");
 if(!isValidWarrantyEvidence(p.evidenceReferences))throw new AppError(400,"INVALID_EVIDENCE_REFERENCE","Evidence must use approved vault://, s3:// or gs:// references");
 const closeout=await Close.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org),status:"approved"});if(!closeout)throw new AppError(404,"APPROVED_CLOSEOUT_NOT_FOUND","Warranty claim requires an approved service closeout");
 if(!isWithinWarranty({startsAt:closeout.warrantyStartsAt,endsAt:closeout.warrantyEndsAt,reportedAt:p.reportedAt}))throw new AppError(400,"OUTSIDE_WARRANTY_WINDOW","Reported date must fall within the recorded warranty period");
 const work=await Work.findOne({_id:closeout.workOrderId,organizationId:id(req.auth!.org)}).select("_id number customerId");if(!work)throw new AppError(404,"WORK_ORDER_NOT_FOUND","Linked work order was not found");
 const claimNumber="WC-"+new mongoose.Types.ObjectId().toString().slice(-8).toUpperCase();
 const item=await WarrantyClaim.create({title:p.title,description:p.description,reportedAt:p.reportedAt,evidenceReferences:p.evidenceReferences,currency:p.currency.toUpperCase(),lineItems:normalizedLines,claimedAmountMinor,claimNumber,organizationId:id(req.auth!.org),closeoutId:closeout._id,workOrderId:work._id,workOrderNumber:work.number,customerId:work.customerId,status:"submitted",createdBy:id(req.auth!.sub),eventSequence:1});
 await appendClaimEvent({organizationId:id(req.auth!.org),claimId:item._id,sequence:1,action:"submitted",fromStatus:null,toStatus:"submitted",actorId:id(req.auth!.sub),note:"Warranty claim submitted"});
 await audit(req,"warranty.claim_submitted","warranty_claim",item._id,{claimNumber,workOrderNumber:work.number,closeoutId:closeout._id});
 res.status(201).json({item});
 }catch(e){if(e instanceof mongoose.mongo.MongoServerError&&e.code===11000)return next(new AppError(409,"CLAIM_NUMBER_CONFLICT","Could not allocate a unique claim number; retry"));next(e);}});
router.patch("/warranty-claims/:id/respond",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Warranty claim id is invalid");
 const p=z.object({responseNote:z.string().trim().min(20).max(2000),evidenceReferences:z.array(claimEvidence).min(1).max(10)}).parse(req.body);
 if(!isValidWarrantyEvidence(p.evidenceReferences))throw new AppError(400,"INVALID_EVIDENCE_REFERENCE","Evidence must use approved storage references");
 const current=await WarrantyClaim.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)});if(!current)throw new AppError(404,"CLAIM_NOT_FOUND","Warranty claim was not found");
 if(current.status!=="more_info_required"||String(current.createdBy)!==req.auth!.sub)throw new AppError(409,"CLAIM_RESPONSE_NOT_ALLOWED","Only the original claimant may respond to a request for more information");
 const updated=await WarrantyClaim.findOneAndUpdate({_id:current._id,organizationId:id(req.auth!.org),status:"more_info_required",eventSequence:current.eventSequence},{$set:{status:"submitted",responseNote:p.responseNote,evidenceReferences:p.evidenceReferences},$inc:{eventSequence:1}},{new:true,runValidators:true});
 if(!updated)throw new AppError(409,"CONCURRENT_UPDATE","Claim changed; refresh and retry");
 await appendClaimEvent({organizationId:id(req.auth!.org),claimId:current._id,sequence:updated.eventSequence,action:"resubmitted",fromStatus:"more_info_required",toStatus:"submitted",actorId:id(req.auth!.sub),note:p.responseNote});
 await audit(req,"warranty.claim_resubmitted","warranty_claim",updated._id,{claimNumber:updated.claimNumber});
 res.json({item:updated});
 }catch(e){next(e);}});
router.patch("/warranty-claims/:id/decision",allowRoles("owner","admin","workforce_manager","supervisor"),async(req,res,next)=>{try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Warranty claim id is invalid");
 const p=z.object({decision:z.enum(["more_info_required","approved","rejected"]),note:z.string().trim().min(12).max(1200)}).parse(req.body);if(p.decision==="approved")throw new AppError(409,"ADJUDICATION_ENDPOINT_REQUIRED","Use the M13 adjudication endpoint so approved amounts and recovery receivables are recorded");
 const item=await WarrantyClaim.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)});if(!item)throw new AppError(404,"CLAIM_NOT_FOUND","Warranty claim was not found");
 if(!canReviewWarrantyClaim({status:item.status,createdBy:String(item.createdBy),actorId:req.auth!.sub}))throw new AppError(403,"INDEPENDENT_REVIEW_REQUIRED","Only an independent reviewer may decide a submitted claim");
 if(!(warrantyClaimTransitions[item.status]??[]).includes(p.decision))throw new AppError(409,"INVALID_CLAIM_TRANSITION","Warranty claim transition is not permitted");
 const updated=await WarrantyClaim.findOneAndUpdate({_id:item._id,organizationId:id(req.auth!.org),status:item.status,eventSequence:item.eventSequence},{$set:{status:p.decision,reviewedBy:id(req.auth!.sub),reviewedAt:new Date(),decisionNote:p.note},$inc:{eventSequence:1}},{new:true,runValidators:true});
 if(!updated)throw new AppError(409,"CONCURRENT_UPDATE","Claim changed; refresh and retry");
 await appendClaimEvent({organizationId:id(req.auth!.org),claimId:item._id,sequence:updated.eventSequence,action:p.decision,fromStatus:item.status,toStatus:p.decision,actorId:id(req.auth!.sub),note:p.note});
 await audit(req,"warranty.claim_"+p.decision,"warranty_claim",item._id,{claimNumber:item.claimNumber,note:p.note});
 res.json({item:updated});
 }catch(e){next(e);}});

router.get("/warranty-claims/aging",allowRoles("owner","admin","dispatcher","workforce_manager","supervisor"),async(req,res,next)=>{try{
 const q=z.object({status:z.enum(["submitted","more_info_required","approved","rejected"]).optional(),from:z.coerce.date().optional(),to:z.coerce.date().optional()}).refine(x=>!x.from||!x.to||x.to>=x.from,{message:"to must be on or after from"}).refine(x=>!x.from||!x.to||x.to.getTime()-x.from.getTime()<=366*86_400_000,{message:"date window cannot exceed 366 days"}).parse(req.query);
 const filter:any={organizationId:id(req.auth!.org)};if(q.status)filter.status=q.status;
 if(q.from||q.to)filter.createdAt={...(q.from?{$gte:q.from}:{}),...(q.to?{$lte:q.to}:{})};
 const claims=await WarrantyClaim.find(filter).select("claimNumber title status createdAt reportedAt").sort({createdAt:1}).limit(1001).lean();
 if(claims.length>1000)throw new AppError(422,"AGING_RESULT_LIMIT","More than 1,000 claims match; narrow the status or date filter");
 const now=new Date();
 const items=claims.map((claim:any)=>({...claim,aging:classifyWarrantyClaimAge({createdAt:claim.createdAt,status:claim.status,now})}));
 res.json({summary:summarizeWarrantyClaimAging(claims as unknown as Array<{createdAt:Date;status:string}>,now),items,generatedAt:now,window:{from:q.from??null,to:q.to??null}});
 }catch(e){next(e);}});
