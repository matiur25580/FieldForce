import {model,Schema} from "mongoose";
const schema=new Schema({organizationId:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},userId:{type:Schema.Types.ObjectId,ref:"User",required:true,index:true},role:{type:String,enum:["owner","admin","dispatcher","workforce_manager","supervisor","technician","viewer"],required:true},status:{type:String,enum:["active","suspended"],default:"active"}},{timestamps:true});
schema.index({organizationId:1,userId:1},{unique:true});
export const Membership=model("Membership",schema);