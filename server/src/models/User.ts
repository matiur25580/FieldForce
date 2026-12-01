import {model,Schema} from "mongoose";
const schema=new Schema({name:{type:String,required:true,trim:true,maxlength:100},email:{type:String,required:true,lowercase:true,trim:true,index:true},passwordHash:{type:String,required:true,select:false},status:{type:String,enum:["active","disabled"],default:"active",index:true},lastLoginAt:{type:Date}},{timestamps:true});
schema.index({email:1},{unique:true});
export const User=model("User",schema);