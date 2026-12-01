import {model,Schema} from "mongoose";
const schema=new Schema({name:{type:String,required:true,trim:true,maxlength:120},slug:{type:String,required:true,unique:true,lowercase:true,trim:true},status:{type:String,enum:["active","suspended"],default:"active",index:true}},{timestamps:true});
export const Organization=model("Organization",schema);