const mongoose = require('mongoose');
const gameSessionSchema = new mongoose.Schema({
  gameId:{type:String,required:true,enum:['bubble-pop','water-ripple','breathing-bubble','color-sorting','memory-match','puzzle-challenge','connecting-dots']},
  gameName:{type:String,required:true,maxlength:80},
  mode:{type:String,enum:['easy','medium','hard'],default:'easy'},
  level:{type:Number,min:1,max:10,default:1},
  durationSeconds:{type:Number,required:true,min:0,max:86400},
  score:{type:Number,default:null,min:0},
  completed:{type:Boolean,default:false},
  playedAt:{type:Date,default:Date.now}
},{_id:true});
const schema=new mongoose.Schema({user:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true,index:true},sessions:{type:[gameSessionSchema],default:[]},progress:{type:mongoose.Schema.Types.Mixed,default:{}}},{timestamps:true});
schema.index({user:1,'sessions.playedAt':-1});
module.exports=mongoose.model('GamePlay',schema);
