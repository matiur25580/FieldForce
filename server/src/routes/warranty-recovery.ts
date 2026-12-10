import {rateLimit} from "express-rate-limit";
import {Router} from "express";
import mongoose,{Schema} from "mongoose";
import {z} from "zod";
import {authenticate,allowRoles} from "../middleware/auth.js";
import {AppError} from "../middleware/errors.js";
import {AuditEvent} from "../models/AuditEvent.js";
import {canAcceptRecoveryReceipt,classifyAdjudication,parseMoneyToMinorUnits,validateLineDecisions} from "../warranty-recovery.js";
const router=Router();router.use(rateLimit({windowMs:60_000,limit:180,standardHeaders:true,legacyHeaders:false,message:{error:{code:"RATE_LIMITED",message:"Too many API requests. Retry shortly."}}}));
router.use(authenticate);
const oid=z.string().regex(/^[a-f\d]{24}$/i),id=(v:string)=>new mongoose.Types.ObjectId(v),param=(v:string|string[]|undefined)=>Array.isArray(v)?(v[0]??""):(v??"");
const model=(n:string,s:Schema):any=>(mongoose.models[n] as any)??mongoose.model(n,s);
const Claim=mongoose.model("FF_WarrantyClaim") as any;
const ClaimEvent=mongoose.model("FF_WarrantyClaimEvent") as any;
const Receivable=model("FF_WarrantyRecoveryReceivable",new Schema({
 organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true,index:true},claimId:{type:Schema.Types.ObjectId,required:true,immutable:true},claimNumber:{type:String,required:true,immutable:true},workOrderNumber:{type:String,required:true,immutable:true},currency:{type:String,required:true,immutable:true,match:/^[A-Z]{3}$/},
 approvedAmountMinor:{type:Number,required:true,min:1},receivedAmountMinor:{type:Number,required:true,min:0,default:0},status:{type:String,enum:["open","partially_recovered","recovered"],default:"open"},version:{type:Number,required:true,default:1,min:1},approvedAt:{type:Date,required:true,immutable:true},approvedBy:{type:Schema.Types.ObjectId,required:true,immutable:true}
},{timestamps:true,versionKey:false}).index({organizationId:1,claimId:1},{unique:true}).index({organizationId:1,status:1,createdAt:-1}));
const Receipt=model("FF_WarrantyRecoveryReceipt",new Schema({
 organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true,index:true},receivableId:{type:Schema.Types.ObjectId,required:true,immutable:true},claimId:{type:Schema.Types.ObjectId,required:true,immutable:true},externalReference:{type:String,required:true,trim:true,immutable:true},amountMinor:{type:Number,required:true,min:1,immutable:true},currency:{type:String,required:true,immutable:true},receivedAt:{type:Date,required:true,immutable:true},note:{type:String,required:true,trim:true,immutable:true},recordedBy:{type:Schema.Types.ObjectId,required:true,immutable:true}
},{timestamps:{createdAt:true,updatedAt:false},versionKey:false}).index({organizationId:1,externalReference:1},{unique:true}).index({organizationId:1,receivableId:1,receivedAt:1}));
const ReceiptEvent=model("FF_WarrantyRecoveryReceiptEvent",new Schema({
 organizationId:{type:Schema.Types.ObjectId,required:true,immutable:true,index:true},receiptId:{type:Schema.Types.ObjectId,required:true,immutable:true},receivableId:{type:Schema.Types.ObjectId,required:true,immutable:true},claimId:{type:Schema.Types.ObjectId,required:true,immutable:true},action:{type:String,required:true,immutable:true},actorId:{type:Schema.Types.ObjectId,required:true,immutable:true},amountMinor:{type:Number,required:true,immutable:true},currency:{type:String,required:true,immutable:true},externalReference:{type:String,required:true,immutable:true},occurredAt:{type:Date,required:true,immutable:true}
},{timestamps:false,versionKey:false}).index({organizationId:1,receiptId:1},{unique:true}));
const audit=(req:any,action:string,type:string,resource:any,metadata:Record<string,unknown>={},session?:mongoose.ClientSession)=>AuditEvent.create([{organizationId:id(req.auth.org),actorUserId:id(req.auth.sub),action,resourceType:type,resourceId:String(resource),metadata}],session?{session}:{});
const decisionRoles=["owner","admin","workforce_manager","supervisor"] as const;
router.post("/warranty-claims/:id/adjudication",allowRoles(...decisionRoles),async(req,res,next)=>{let session:mongoose.ClientSession|undefined;try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Warranty claim id is invalid");
 const p=z.object({decision:z.enum(["approved","partially_approved","rejected","more_info_required"]),note:z.string().trim().min(12).max(1200),expectedVersion:z.number().int().min(1),lineDecisions:z.array(z.object({lineId:z.string().min(1).max(64),approvedAmount:z.string().trim().min(1).max(20),rationale:z.string().trim().min(5).max(500)})).min(1).max(30)}).parse(req.body);
 const claim:any=await Claim.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)}).lean();if(!claim)throw new AppError(404,"CLAIM_NOT_FOUND","Warranty claim was not found");
 if(String(claim.createdBy)===req.auth!.sub)throw new AppError(403,"INDEPENDENT_REVIEW_REQUIRED","Claim submitter cannot review the claim");
 if(claim.status!=="submitted"||claim.eventSequence!==p.expectedVersion)throw new AppError(409,"CONCURRENT_UPDATE","Claim state changed; refresh before adjudicating");
 if(!Array.isArray(claim.lineItems)||!claim.lineItems.length||!Number.isSafeInteger(claim.claimedAmountMinor))throw new AppError(409,"CLAIM_AMOUNT_DATA_REQUIRED","Claim must have valid line amount data before adjudication");
 const decisions=p.lineDecisions.map(x=>({lineId:x.lineId,approvedAmountMinor:parseMoneyToMinorUnits(x.approvedAmount),rationale:x.rationale}));
 if(decisions.some(x=>x.approvedAmountMinor===null))throw new AppError(400,"INVALID_APPROVED_AMOUNT","Approved line amounts must have at most two decimal places");
 const checked=validateLineDecisions({lines:claim.lineItems.map((x:any)=>({lineId:x.lineId,claimedAmountMinor:x.claimedAmountMinor})),decisions:decisions as Array<{lineId:string;claimedAmountMinor:number;approvedAmountMinor:number;rationale:string}>});
 if(!checked.ok)throw new AppError(400,"INVALID_LINE_DECISIONS",checked.reason);
 if(claim.lineItems.reduce((sum:number,x:any)=>sum+x.claimedAmountMinor,0)!==claim.claimedAmountMinor)throw new AppError(409,"CLAIM_TOTAL_MISMATCH","Stored line totals do not match the claim total");
 const amount=checked.totalApprovedMinor;
 if(p.decision==="more_info_required"&&amount!==0)throw new AppError(400,"INFORMATION_REQUEST_AMOUNT_MUST_BE_ZERO","Information requests cannot approve amounts");
 if(p.decision==="rejected"&&amount!==0)throw new AppError(400,"REJECTION_AMOUNT_MUST_BE_ZERO","Rejected claims cannot approve amounts");
 if(p.decision==="approved"&&classifyAdjudication(claim.claimedAmountMinor,amount)!=="approved")throw new AppError(400,"FULL_APPROVAL_AMOUNT_REQUIRED","Fully approved claims must approve the complete claimed amount");
 if(p.decision==="partially_approved"&&classifyAdjudication(claim.claimedAmountMinor,amount)!=="partially_approved")throw new AppError(400,"PARTIAL_APPROVAL_AMOUNT_REQUIRED","Partial approval must be greater than zero and below the claimed amount");
 const nextStatus=p.decision;
 session=await mongoose.startSession();
 await session.withTransaction(async()=>{
  const updated=await Claim.findOneAndUpdate({_id:claim._id,organizationId:id(req.auth!.org),status:"submitted",eventSequence:p.expectedVersion},{$set:{status:nextStatus,approvedAmountMinor:amount,lineDecisions:decisions.map(x=>({lineId:x.lineId,approvedAmountMinor:x.approvedAmountMinor,rationale:x.rationale})),reviewedBy:id(req.auth!.sub),reviewedAt:new Date(),decisionNote:p.note},$inc:{eventSequence:1}},{new:true,runValidators:true,session});
  if(!updated)throw new AppError(409,"CONCURRENT_UPDATE","Claim changed; refresh and retry");
  await ClaimEvent.create([{organizationId:id(req.auth!.org),claimId:claim._id,sequence:updated.eventSequence,action:nextStatus,fromStatus:"submitted",toStatus:nextStatus,actorId:id(req.auth!.sub),note:p.note,occurredAt:new Date()}],{session});
  if(amount>0)await Receivable.create([{organizationId:id(req.auth!.org),claimId:claim._id,claimNumber:claim.claimNumber,workOrderNumber:claim.workOrderNumber,currency:claim.currency,approvedAmountMinor:amount,receivedAmountMinor:0,status:"open",version:1,approvedAt:new Date(),approvedBy:id(req.auth!.sub)}],{session});
  await audit(req,"warranty.claim_"+nextStatus,"warranty_claim",claim._id,{claimNumber:claim.claimNumber,currency:claim.currency,claimedAmountMinor:claim.claimedAmountMinor,approvedAmountMinor:amount,note:p.note},session);
 });
 const item=await Claim.findOne({_id:claim._id,organizationId:id(req.auth!.org)}).lean();
 res.json({item});
 }catch(e){if(e instanceof mongoose.mongo.MongoServerError&&e.code===11000)return next(new AppError(409,"RECOVERY_RECEIVABLE_EXISTS","A recovery receivable or reference already exists"));next(e);}finally{await session?.endSession();}
});
router.get("/warranty-recovery/receivables",allowRoles("owner","admin","workforce_manager","supervisor"),async(req,res,next)=>{try{
 const q=z.object({status:z.enum(["open","partially_recovered","recovered"]).optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).parse(req.query);
 const filter:any={organizationId:id(req.auth!.org)};if(q.status)filter.status=q.status;
 const [items,total]=await Promise.all([Receivable.find(filter).sort({createdAt:-1}).skip((q.page-1)*q.limit).limit(q.limit).lean(),Receivable.countDocuments(filter)]);
 res.json({items,page:q.page,limit:q.limit,total,pages:Math.ceil(total/q.limit)});
 }catch(e){next(e);}});
router.get("/warranty-recovery/reconciliation",allowRoles("owner","admin","workforce_manager","supervisor"),async(req,res,next)=>{try{
 const rows:any[]=await Receivable.aggregate([{$match:{organizationId:id(req.auth!.org)}},{$group:{_id:"$currency",receivables:{$sum:1},approvedMinor:{$sum:"$approvedAmountMinor"},receivedMinor:{$sum:"$receivedAmountMinor"},outstandingMinor:{$sum:{$subtract:["$approvedAmountMinor","$receivedAmountMinor"]}}}},{$sort:{_id:1}}]);
 res.json({currencies:rows.map(x=>({currency:x._id,receivables:x.receivables,approvedMinor:x.approvedMinor,receivedMinor:x.receivedMinor,outstandingMinor:x.outstandingMinor}))});
 }catch(e){next(e);}});
router.get("/warranty-recovery/receivables/:id/receipts",allowRoles("owner","admin","workforce_manager","supervisor"),async(req,res,next)=>{try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Receivable id is invalid");
 const r=await Receivable.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)}).select("_id");if(!r)throw new AppError(404,"RECEIVABLE_NOT_FOUND","Recovery receivable was not found");
 const items=await Receipt.find({organizationId:id(req.auth!.org),receivableId:r._id}).sort({receivedAt:1}).limit(200).lean();res.json({items});
 }catch(e){next(e);}});
router.post("/warranty-recovery/receivables/:id/receipts",allowRoles(...decisionRoles),async(req,res,next)=>{let session:mongoose.ClientSession|undefined;try{
 if(!oid.safeParse(param(req.params.id)).success)throw new AppError(400,"INVALID_ID","Receivable id is invalid");
 const p=z.object({amount:z.string().trim().min(1).max(20),externalReference:z.string().trim().min(3).max(120),receivedAt:z.coerce.date(),note:z.string().trim().min(8).max(1000),expectedVersion:z.number().int().min(1)}).parse(req.body);
 const amountMinor=parseMoneyToMinorUnits(p.amount);if(amountMinor===null||amountMinor<=0)throw new AppError(400,"INVALID_RECEIPT_AMOUNT","Receipt amount must be positive with at most two decimal places");
 const current:any=await Receivable.findOne({_id:id(param(req.params.id)),organizationId:id(req.auth!.org)}).lean();if(!current)throw new AppError(404,"RECEIVABLE_NOT_FOUND","Recovery receivable was not found");
 if(current.version!==p.expectedVersion)throw new AppError(409,"CONCURRENT_UPDATE","Receivable changed; refresh before recording a receipt");
 if(!canAcceptRecoveryReceipt({approvedAmountMinor:current.approvedAmountMinor,receivedAmountMinor:current.receivedAmountMinor,receiptAmountMinor:amountMinor}))throw new AppError(400,"RECEIPT_EXCEEDS_OUTSTANDING","Receipt exceeds the remaining approved recovery amount");
 session=await mongoose.startSession();
 let receiptId:string="";
 await session.withTransaction(async()=>{
  const nextReceived=current.receivedAmountMinor+amountMinor;
  const updated=await Receivable.findOneAndUpdate({_id:current._id,organizationId:id(req.auth!.org),version:p.expectedVersion,receivedAmountMinor:current.receivedAmountMinor,approvedAmountMinor:{$gte:nextReceived}},{$set:{receivedAmountMinor:nextReceived,status:nextReceived===current.approvedAmountMinor?"recovered":"partially_recovered"},$inc:{version:1}},{new:true,runValidators:true,session});
  if(!updated)throw new AppError(409,"CONCURRENT_UPDATE","Receivable changed or the remaining balance is insufficient");
  const [receipt]=await Receipt.create([{organizationId:id(req.auth!.org),receivableId:current._id,claimId:current.claimId,externalReference:p.externalReference,amountMinor,currency:current.currency,receivedAt:p.receivedAt,note:p.note,recordedBy:id(req.auth!.sub)}],{session});
  receiptId=String(receipt._id);
  await ReceiptEvent.create([{organizationId:id(req.auth!.org),receiptId:receipt._id,receivableId:current._id,claimId:current.claimId,action:"receipt_recorded",actorId:id(req.auth!.sub),amountMinor,currency:current.currency,externalReference:p.externalReference,occurredAt:new Date()}],{session});
  await audit(req,"warranty.recovery_receipt_recorded","warranty_recovery_receipt",receipt._id,{externalReference:p.externalReference,amountMinor,currency:current.currency,claimId:current.claimId},session);
 });
 const item=await Receipt.findOne({_id:id(receiptId),organizationId:id(req.auth!.org)}).lean();res.status(201).json({item});
 }catch(e){if(e instanceof mongoose.mongo.MongoServerError&&e.code===11000)return next(new AppError(409,"DUPLICATE_EXTERNAL_REFERENCE","External receipt reference has already been recorded for this organization"));next(e);}finally{await session?.endSession();}
});
export {router as warrantyRecoveryRouter};
